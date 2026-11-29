import type { ActionRecord } from './betting'

/** HUD-Stats [MIT L2]: Stat = Aktion / Gelegenheiten × 100. Sample Size immer mit anzeigen. */
export interface HudStat {
  count: number
  opportunities: number
}

export interface HudStats {
  /** Anzahl ausgeteilter Hände. */
  hands: number
  /** Voluntarily Put money In Pot: freiwilliger Call/Raise preflop. Walks zählen nicht als Gelegenheit. */
  vpip: HudStat
  /** Raise First In: Raise, wenn vor dir alle gefoldet haben. */
  rfi: HudStat
}

export interface HudHand {
  inHand: readonly boolean[]
  history: readonly ActionRecord[]
}

export function emptyHud(): HudStats {
  return { hands: 0, vpip: { count: 0, opportunities: 0 }, rfi: { count: 0, opportunities: 0 } }
}

/** Zählt eine Hand für einen Sitz zu den Stats hinzu (verändert `stats`). */
export function addHandToHud(stats: HudStats, hand: HudHand, seat: number): HudStats {
  if (!hand.inHand[seat]) return stats
  stats.hands++
  const preflop = hand.history.filter((a) => a.street === 'preflop' && a.type !== 'post')
  const own = preflop.filter((a) => a.seat === seat)
  if (own.length === 0) return stats // Walk oder schon durch den Blind all-in: keine Entscheidung
  stats.vpip.opportunities++
  if (own.some((a) => a.type === 'call' || a.type === 'raise' || a.type === 'bet')) stats.vpip.count++
  const firstIdx = preflop.indexOf(own[0])
  const foldedToMe = preflop.slice(0, firstIdx).every((a) => a.type === 'fold')
  if (foldedToMe) {
    stats.rfi.opportunities++
    if (own[0].type === 'raise' || own[0].type === 'bet') stats.rfi.count++
  }
  return stats
}

export function hudFromHands(hands: readonly HudHand[], seat: number): HudStats {
  const stats = emptyHud()
  for (const h of hands) addHandToHud(stats, h, seat)
  return stats
}

export const hudPct = (stat: HudStat): number =>
  stat.opportunities === 0 ? 0 : (stat.count / stat.opportunities) * 100
