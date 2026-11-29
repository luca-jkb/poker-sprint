import type { Position } from './betting'
import { RANK_CHARS } from './cards'
import { type HandClass, classRanks, isPair, parseRange } from './ranges'

/**
 * Vereinfachte Preflop-Charts [Coach] für 6-max Cash mit 100 Big Blinds, exakt wie vorgegeben.
 * Range-Prozente werden nie hartcodiert, sondern per Combo-Zählung berechnet.
 */
export const OPEN_SIZE_BB = 2.5

export type OpenPosition = Exclude<Position, 'BB'>

/** Open-Raise (2,5 Big Blinds), wenn vor dir alle gefoldet haben. SB: Raise oder Fold. */
export const RFI_CHART: Record<OpenPosition, string> = {
  UTG: '55+, A2s+, K9s+, QTs+, JTs, T9s, 98s, AJo+, KQo',
  HJ: '44+, A2s+, K8s+, Q9s+, J9s+, T9s, 98s, 87s, ATo+, KJo+, QJo',
  CO: '22+, A2s+, K5s+, Q8s+, J8s+, T8s+, 97s+, 87s, 76s, 65s, A8o+, KTo+, QTo+, JTo',
  BTN: '22+, A2s+, K2s+, Q5s+, J7s+, T7s+, 96s+, 86s+, 75s+, 64s+, 54s, A2o+, K8o+, Q9o+, J9o+, T9o, 98o',
  SB: '22+, A2s+, K4s+, Q6s+, J7s+, T7s+, 97s+, 86s+, 75s+, 65s, 54s, A4o+, K9o+, Q9o+, J9o+, T9o',
}

/** Gegen ein Open. Call nur am BTN oder im BB; SB und alle anderen: 3-Bet oder Fold. */
export const VS_OPEN_CHART = {
  threeBetValue: 'QQ+, AKs, AKo',
  threeBetBluff: 'A5s, A4s',
  call: '22-JJ, AJs, AQs, AQo, KQs, KJs, QJs, JTs, T9s, 98s',
  /** BB gegen BTN- oder SB-Open zusätzlich. */
  bbVsLateCall:
    '22+, A2s+, K2s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, A8o+, KTo+, QTo+, JTo',
}

/** Gegen eine 3-Bet (du hast geöffnet). Call nur in Position. */
export const VS_3BET_CHART = {
  fourBet: 'QQ+, AK',
  callInPosition: 'JJ, TT, AQs, AJs, KQs',
}

export type PreflopSpot =
  | { kind: 'rfi'; hero: OpenPosition }
  | { kind: 'vsOpen'; hero: Position; opener: OpenPosition }
  | { kind: 'vs3bet'; hero: OpenPosition; threeBettor: Position }

export type ChartAction = 'fold' | 'call' | 'raise'

export interface SpotRanges {
  raise: Set<HandClass>
  call: Set<HandClass>
  /** Nur bei vsOpen: Aufteilung der 3-Bets. */
  raiseValue?: Set<HandClass>
  raiseBluff?: Set<HandClass>
}

/** Reihenfolge postflop: wer später dran ist, hat Position. */
const POSTFLOP_ORDER: Position[] = ['SB', 'BB', 'UTG', 'HJ', 'CO', 'BTN']
/** Reihenfolge preflop (6-max). */
export const PREFLOP_ORDER: Position[] = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']

export const isInPosition = (hero: Position, villain: Position): boolean =>
  POSTFLOP_ORDER.indexOf(hero) > POSTFLOP_ORDER.indexOf(villain)

const cache = new Map<string, SpotRanges>()

export function spotRanges(spot: PreflopSpot): SpotRanges {
  const key = JSON.stringify(spot)
  const hit = cache.get(key)
  if (hit) return hit
  let res: SpotRanges
  if (spot.kind === 'rfi') {
    res = { raise: parseRange(RFI_CHART[spot.hero]), call: new Set() }
  } else if (spot.kind === 'vsOpen') {
    const raiseValue = parseRange(VS_OPEN_CHART.threeBetValue)
    const raiseBluff = parseRange(VS_OPEN_CHART.threeBetBluff)
    const raise = new Set([...raiseValue, ...raiseBluff])
    const call = new Set<HandClass>()
    if (spot.hero === 'BTN' || spot.hero === 'BB') {
      for (const c of parseRange(VS_OPEN_CHART.call)) call.add(c)
    }
    if (spot.hero === 'BB' && (spot.opener === 'BTN' || spot.opener === 'SB')) {
      for (const c of parseRange(VS_OPEN_CHART.bbVsLateCall)) call.add(c)
    }
    for (const c of raise) call.delete(c) // 3-Bet hat Vorrang vor Call
    res = { raise, call, raiseValue, raiseBluff }
  } else {
    const call = isInPosition(spot.hero, spot.threeBettor)
      ? parseRange(VS_3BET_CHART.callInPosition)
      : new Set<HandClass>()
    res = { raise: parseRange(VS_3BET_CHART.fourBet), call }
  }
  cache.set(key, res)
  return res
}

/** Name der Raise-Aktion im jeweiligen Spot. */
export const raiseLabel = (spot: PreflopSpot): string =>
  spot.kind === 'rfi' ? 'Open-Raise' : spot.kind === 'vsOpen' ? '3-Bet' : '4-Bet'

/** Nachbarn einer Handklasse: dieselbe "Linie" (Kicker ±1) bzw. bei Connectors die Diagonale. */
function neighbors(cls: HandClass, dir: 1 | -1): HandClass[] {
  const [hi, lo] = classRanks(cls)
  const ok = (r: number): boolean => r >= 0 && r <= 12
  if (isPair(cls)) return ok(hi + dir) ? [RANK_CHARS[hi + dir] + RANK_CHARS[hi + dir]] : []
  const suffix = cls[2]
  const out: HandClass[] = []
  if (ok(lo + dir) && lo + dir < hi) out.push(RANK_CHARS[hi] + RANK_CHARS[lo + dir] + suffix)
  if (hi - lo <= 2 && ok(lo + dir) && ok(hi + dir)) out.push(RANK_CHARS[hi + dir] + RANK_CHARS[lo + dir] + suffix)
  return out
}

/**
 * Grenzhand: liegt direkt an der Kante der gespielten Range
 * (schwächste gespielte Hand einer Linie oder die erste Hand knapp außerhalb).
 */
export function isBorderline(spot: PreflopSpot, cls: HandClass): boolean {
  const { raise, call } = spotRanges(spot)
  const played = (c: HandClass): boolean => raise.has(c) || call.has(c)
  return played(cls) ? neighbors(cls, -1).some((c) => !played(c)) : neighbors(cls, 1).some(played)
}

export interface ChartDecision {
  action: ChartAction
  /** Anzeige-Name: Fold, Call, Open-Raise, 3-Bet, 4-Bet. */
  label: string
  /** Bei 3-Bets: Value oder Bluff. */
  kind?: 'value' | 'bluff'
  borderline: boolean
}

export function chartDecision(spot: PreflopSpot, cls: HandClass): ChartDecision {
  const r = spotRanges(spot)
  const borderline = isBorderline(spot, cls)
  if (r.raise.has(cls)) {
    const kind = r.raiseValue?.has(cls) ? 'value' : r.raiseBluff?.has(cls) ? 'bluff' : undefined
    return { action: 'raise', label: raiseLabel(spot), kind, borderline }
  }
  if (r.call.has(cls)) return { action: 'call', label: 'Call', borderline }
  return { action: 'fold', label: 'Fold', borderline }
}

/**
 * Für Grenzhände: die Aktion direkt jenseits der Kante (die „kleine Abweichung“).
 * Gespielte Grenzhand → Fold; knapp nicht gespielte Hand → Aktion der stärkeren Nachbarhand.
 */
export function nearAction(spot: PreflopSpot, cls: HandClass): ChartAction | null {
  if (!isBorderline(spot, cls)) return null
  const { raise, call } = spotRanges(spot)
  if (raise.has(cls) || call.has(cls)) return 'fold'
  const stronger = neighbors(cls, 1).find((c) => raise.has(c) || call.has(c))
  return stronger && raise.has(stronger) ? 'raise' : 'call'
}

/** Der Chart-Eintrag zur „Linie“ einer Hand, z. B. K8s im UTG-Chart → "K9s+" (oder null). */
export function chartToken(chartText: string, cls: HandClass): string | null {
  let fallback: string | null = null
  for (const tok of chartText.split(',').map((t) => t.trim())) {
    const set = parseRange(tok)
    const sample = [...set][0]
    const sameLine = isPair(cls) ? isPair(sample) : !isPair(sample) && sample[0] === cls[0] && sample[2] === cls[2]
    if (!sameLine) continue
    if (set.has(cls)) return tok
    fallback ??= tok
  }
  return fallback
}
