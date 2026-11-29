import type { Card, Combo } from './cards'
import type { CoachInput, Verdict } from './coach'
import type { EquityOptions, EquityResult } from './equity'
import type { HandRanking } from './ranking'
import { type Task, type TaskResult, runTask } from './tasks'

/**
 * Asynchrone Rechen-Schnittstelle. Im Browser läuft alles im Web Worker (die UI blockiert nie),
 * ohne Worker (Tests, Node) wird direkt gerechnet.
 */
let worker: Worker | null = null
let nextId = 1
const pending = new Map<number, { resolve: (r: TaskResult) => void; reject: (e: Error) => void }>()

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<{ id: number; result?: TaskResult; error?: string }>) => {
      const p = pending.get(e.data.id)
      if (!p) return
      pending.delete(e.data.id)
      if (e.data.error !== undefined) p.reject(new Error(e.data.error))
      else p.resolve(e.data.result!)
    }
  }
  return worker
}

function run<T extends TaskResult>(task: Task): Promise<T> {
  const w = getWorker()
  if (!w) {
    return new Promise((resolve, reject) => {
      try {
        resolve(runTask(task) as T)
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)))
      }
    })
  }
  return new Promise<T>((resolve, reject) => {
    const id = nextId++
    pending.set(id, { resolve: resolve as (r: TaskResult) => void, reject })
    w.postMessage({ id, task })
  })
}

/** Equity Hand vs. Range (exakt, sobald das Board liegt; sonst Monte Carlo ≥ 20.000). */
export function equityAsync(
  hero: Combo,
  villain: readonly Combo[],
  board: readonly Card[],
  opts: EquityOptions = {},
): Promise<EquityResult> {
  return run<EquityResult>({
    kind: 'equity',
    hero,
    villain: villain as Combo[],
    board: board as Card[],
    weights: opts.weights as number[] | undefined,
    iterations: opts.iterations,
    seed: opts.seed,
  })
}

/** Equity Range gegen Range auf einem Board (Monte Carlo), für den Range-Vorteil. */
export function rangeEquityAsync(
  a: readonly Combo[],
  b: readonly Combo[],
  board: readonly Card[],
  opts: { iterations?: number; seed?: number } = {},
): Promise<EquityResult> {
  return run<EquityResult>({ kind: 'rangeEquity', a: a as Combo[], b: b as Combo[], board: board as Card[], ...opts })
}

const RANKING_ITERATIONS = 20_000
const RANKING_SEED = 12
let rankingPromise: Promise<HandRanking> | null = null

/** Starthand-Ranking ("Top-x %"): wird pro Sitzung einmal berechnet und im Speicher gehalten. */
export function getRanking(): Promise<HandRanking> {
  rankingPromise ??= run<HandRanking>({ kind: 'ranking', iterations: RANKING_ITERATIONS, seed: RANKING_SEED })
  return rankingPromise
}

/** Coach-Bewertung einer Entscheidung im Simulator (Range-Modell und Equity laufen im Worker). */
export function coachAsync(input: CoachInput): Promise<Verdict> {
  return run<Verdict>({ kind: 'coach', input })
}
