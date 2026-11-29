import { num, usd } from '../../content/format'
import type { ActionRecord, HandState } from '../../engine/betting'
import { BOT_TYPES, type BotType } from '../../engine/bots'
import { describeScore } from '../../engine/evaluator'
import { type HudStat, hudPct } from '../../engine/hud'
import { HERO } from '../../engine/table'
import type { Context, Rating } from '../../engine/tags'

/** Texte und Formate für den Simulator (ohne Komponenten). */

/** Namen der fünf Bots (Sitze 1 bis 5). Wer welcher Typ ist, verrät nur das HUD. */
export const BOT_NAMES = ['Ada', 'Ben', 'Cleo', 'Dana', 'Emil']
export const seatName = (seat: number): string => (seat === HERO ? 'Du' : BOT_NAMES[seat - 1])

/** Beträge: im Cash Game in Dollar (ein Big Blind ist 1 $), im Sit & Go in Chips. */
export const amount = (chips: number, bb: number, mode: Context): string => (mode === 'cash' ? usd(chips / bb) : num(chips))

export function actionText(a: ActionRecord, s: HandState, mode: Context): string {
  const amt = (x: number): string => amount(x, s.bb, mode)
  if (a.type === 'post') return a.to === 0 ? 'Ante' : `${a.seat === s.bbSeat ? 'BB' : 'SB'} ${amt(a.amount)}`
  if (a.type === 'fold') return 'Fold'
  if (a.type === 'check') return 'Check'
  const allIn = a.allIn ? ' · All-in' : ''
  if (a.type === 'call') return `Call ${amt(a.amount)}${allIn}`
  return `${a.type === 'bet' ? 'Bet' : 'Raise auf'} ${amt(a.to)}${allIn}`
}

export const STREET_NAMES = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River' } as const

export const statText = (stat: HudStat): string => (stat.opportunities === 0 ? '?' : `${Math.round(hudPct(stat))} %`)

/** Wahrscheinlichster Typ laut HUD. */
export function topType(probs: Record<BotType, number>): { type: BotType; p: number } {
  const type = BOT_TYPES.reduce((a, b) => (probs[b] > probs[a] ? b : a))
  return { type, p: probs[type] }
}

/** Ergebnis einer beendeten Hand in einem Satz je Gewinner. */
export function resultLines(s: HandState, mode: Context): string[] {
  const r = s.result
  if (!r) return []
  return r.won.flatMap((won, seat) => {
    if (won <= 0) return []
    const who = seat === HERO ? 'Du gewinnst' : `${seatName(seat)} gewinnt`
    const score = r.scores[seat]
    return [`${who} ${amount(won, s.bb, mode)}${r.showdown && score !== null ? ` mit ${describeScore(score)}` : ''}.`]
  })
}

/** Ampel des Coachs. */
export const COACH_TONE: Record<Rating, { bg: string; dot: string; label: string }> = {
  green: { bg: 'bg-mint/45', dot: 'bg-green', label: 'Gut gespielt' },
  yellow: { bg: 'bg-yellow/70', dot: 'bg-amber', label: 'Vertretbar' },
  red: { bg: 'bg-rose', dot: 'bg-orange', label: 'Fehler' },
}
