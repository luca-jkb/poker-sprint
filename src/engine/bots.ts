import type { HudStat } from './hud'

/**
 * Spielertypen nach MIT L1 (aggressiv/passiv × tight/loose) mit definierten Ziel-Frequenzen.
 * Die Folie zeigt ein 2×2 aus TAG, LAG, Tight-Passive und Calling Machine; der „Complete Fish“
 * ist dort das Extrem der Calling-Machine-Ecke. Hier ist er ein eigener, noch looserer Typ.
 */
export type BotType = 'TAG' | 'LAG' | 'TP' | 'CM' | 'FISH'

export interface BotProfile {
  type: BotType
  name: string
  style: string
  /**
   * Ziel-Frequenzen in Prozent: so oft zahlt der Typ freiwillig ein bzw. raist als Erster.
   * Gemessen an der Spielweise in botplay.ts (ein Test hält beides zusammen); je nach Tisch schwanken die Werte um wenige Punkte.
   */
  vpip: number
  rfi: number
  description: string
}

export const BOT_TYPES: readonly BotType[] = ['TAG', 'LAG', 'TP', 'CM', 'FISH']

export const BOT_PROFILES: Record<BotType, BotProfile> = {
  TAG: { type: 'TAG', name: 'TAG', style: 'tight-aggressiv', vpip: 20, rfi: 21, description: 'Spielt wenige Hände nach Chart, die aber mit Initiative. Solides ABC-Poker.' },
  LAG: { type: 'LAG', name: 'LAG', style: 'loose-aggressiv', vpip: 32, rfi: 29, description: 'Spielt viele Hände und setzt ständig unter Druck. Blufft häufig.' },
  TP: { type: 'TP', name: 'Tight-Passive', style: 'tight-passiv', vpip: 12, rfi: 5, description: 'Wartet auf starke Hände, raist selten und gibt auf Druck schnell auf.' },
  CM: { type: 'CM', name: 'Calling Machine', style: 'loose-passiv', vpip: 45, rfi: 6, description: 'Callt mit fast allem und foldet selten. Raist nur mit sehr starken Händen.' },
  FISH: { type: 'FISH', name: 'Fish', style: 'sehr loose, planlos', vpip: 62, rfi: 13, description: 'Spielt mehr als jede zweite Hand, limpt, callt und bettet ohne erkennbaren Plan.' },
}

export interface ObservedStats {
  vpip: HudStat
  rfi: HudStat
}

/**
 * Wie wahrscheinlich ist jeder Spielertyp bei den beobachteten Stats?
 * Bayes mit Binomial-Modell aus den Ziel-Frequenzen: Es gibt keine festen Schwellenwerte, und kleine
 * Samples liefern automatisch unsichere Ergebnisse. Ohne `prior` gilt gleiches Vorwissen für alle Typen;
 * am Tisch ist das Vorwissen der gewählte Bot-Mix.
 */
export function typePosterior(obs: ObservedStats, prior?: Readonly<Record<BotType, number>>): Record<BotType, number> {
  const logLik = (k: number, n: number, pct: number): number => {
    const p = pct / 100
    return k * Math.log(p) + (n - k) * Math.log(1 - p)
  }
  const logs = BOT_TYPES.map((t) => {
    const b = BOT_PROFILES[t]
    return logLik(obs.vpip.count, obs.vpip.opportunities, b.vpip) + logLik(obs.rfi.count, obs.rfi.opportunities, b.rfi)
  })
  const max = Math.max(...logs)
  const weights = logs.map((l, i) => Math.exp(l - max) * (prior ? prior[BOT_TYPES[i]] : 1))
  const sum = weights.reduce((a, b) => a + b, 0)
  const out = {} as Record<BotType, number>
  BOT_TYPES.forEach((t, i) => (out[t] = weights[i] / sum))
  return out
}

/** Wahrscheinlichster Typ und seine Wahrscheinlichkeit. */
export function likelyType(obs: ObservedStats): { type: BotType; probability: number } {
  const post = typePosterior(obs)
  const type = BOT_TYPES.reduce((best, t) => (post[t] > post[best] ? t : best))
  return { type, probability: post[type] }
}
