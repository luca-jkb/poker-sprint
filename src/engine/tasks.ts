import type { Card, Combo } from './cards'
import { type CoachInput, type Verdict, evaluateDecision } from './coach'
import { type EquityResult, handVsRange, rangeVsRange } from './equity'
import { type HandRanking, computeRanking } from './ranking'

/** Rechenaufträge, die im Web Worker (Browser) oder direkt (Tests) laufen. */
export type Task =
  | {
      kind: 'equity'
      hero: Combo
      villain: Combo[]
      board: Card[]
      weights?: number[]
      iterations?: number
      seed?: number
    }
  | { kind: 'rangeEquity'; a: Combo[]; b: Combo[]; board: Card[]; iterations?: number; seed?: number }
  | { kind: 'ranking'; iterations: number; seed: number }
  | { kind: 'coach'; input: CoachInput }

export type TaskResult = EquityResult | HandRanking | Verdict

export function runTask(task: Task): TaskResult {
  if (task.kind === 'equity') {
    return handVsRange(task.hero, task.villain, task.board, {
      weights: task.weights,
      iterations: task.iterations,
      seed: task.seed,
    })
  }
  if (task.kind === 'rangeEquity') return rangeVsRange(task.a, task.b, task.board, { iterations: task.iterations, seed: task.seed })
  if (task.kind === 'coach') return evaluateDecision(task.input)
  return computeRanking(task.iterations, task.seed)
}
