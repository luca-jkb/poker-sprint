import { create } from 'zustand'
import type { Action } from '../engine/betting'
import type { BotType } from '../engine/bots'
import type { Verdict } from '../engine/coach'
import { coachAsync, getRanking } from '../engine/compute'
import type { HandRanking } from '../engine/ranking'
import { hashSeed } from '../engine/rng'
import { type TableState, act, botAct, newTable, nextHand, seatBots, typeEstimates } from '../engine/table'
import type { Context } from '../engine/tags'
import { newSeed } from '../learn/session'

export interface SimSettings {
  mode: Context
  /** Bot-Mix; die Sitze werden ausgelost. */
  mix: BotType[]
  coach: boolean
}

export type SimPhase = 'setup' | 'loading' | 'play' | 'review'

export const verdictKey = (hand: number, step: number): string => `${hand}:${step}`

/**
 * Simulator-Session, nur im Arbeitsspeicher. HUD, Hände und Coach-Urteile gelten für die laufende Session;
 * ein Reload startet frisch.
 */
interface SimStore {
  phase: SimPhase
  table: TableState | null
  ranking: HandRanking | null
  /** Coach-Modus: Ampel und Begründung direkt nach jeder Entscheidung. */
  coach: boolean
  /** Bot-Typen am Tisch aufdecken. */
  reveal: boolean
  /** Coach-Urteil je Entscheidung von Hero, Schlüssel "Hand:Schritt". */
  verdicts: Record<string, Verdict>
  /** Zähler, damit späte Coach-Antworten einer alten Session verworfen werden. */
  session: number
  start: (settings: SimSettings) => Promise<void>
  heroAct: (action: Action) => void
  botStep: () => void
  next: () => void
  setCoach: (on: boolean) => void
  setReveal: (on: boolean) => void
  setPhase: (phase: 'play' | 'review') => void
  reset: () => void
}

export const useSim = create<SimStore>((set, get) => ({
  phase: 'setup',
  table: null,
  ranking: null,
  coach: true,
  reveal: false,
  verdicts: {},
  session: 0,
  start: async ({ mode, mix, coach }) => {
    const session = get().session + 1
    set({ phase: 'loading', session, table: null, verdicts: {}, coach, reveal: false })
    const ranking = await getRanking()
    if (get().session !== session) return
    const seed = newSeed()
    set({ phase: 'play', ranking, table: newTable({ mode, bots: seatBots(mix, seed), seed }) })
  },
  heroAct: (action) => {
    const { table: t, ranking, session } = get()
    if (!t || !ranking) return
    const key = verdictKey(t.handNo, t.steps.length)
    const input = {
      steps: t.steps,
      state: t.hand,
      action,
      types: typeEstimates(t),
      ranking,
      mode: t.config.mode,
      seed: hashSeed(t.config.seed, 'coach', t.handNo, t.steps.length),
    }
    set({ table: act(t, action) })
    void coachAsync(input).then((verdict) => {
      if (get().session === session) set((s) => ({ verdicts: { ...s.verdicts, [key]: verdict } }))
    })
  },
  botStep: () => {
    const { table: t, ranking } = get()
    if (t && ranking) set({ table: botAct(t, ranking) })
  },
  next: () => {
    const t = get().table
    if (t) set({ table: nextHand(t) })
  },
  setCoach: (coach) => set({ coach }),
  setReveal: (reveal) => set({ reveal }),
  setPhase: (phase) => set({ phase }),
  reset: () => set((s) => ({ phase: 'setup', table: null, verdicts: {}, session: s.session + 1 })),
}))
