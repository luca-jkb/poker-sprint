import type { Position } from './betting'
import { type HandClass, parseRange } from './ranges'

/**
 * Turnier-Regeln und -Tabellen aus MIT 15.S50 [MIT L1, L4, L5]: die einzigen hartcodierten
 * Turnierdaten. Kontext: Live-MTT 2015, Chip-EV, ICM ignoriert (außer wo ausdrücklich ICM steht).
 */

// ---------- M-Zonen [MIT L5] ----------

export type MZoneId = 'dead' | 'steal' | 'resteal' | 'value' | 'setmining'

export interface MZone {
  id: MZoneId
  name: string
  /** Untergrenze (inklusive) und Obergrenze (exklusive) für M. */
  min: number
  max: number
  advice: string
}

export const M_ZONES: MZone[] = [
  { id: 'dead', name: 'Dead Zone', min: 0, max: 2, advice: 'Kaum noch Fold Equity. Nie unter M = 1 fallen.' },
  { id: 'steal', name: 'Steal-Phase', min: 2, max: 8, advice: 'Nur All-in oder Fold.' },
  { id: 'resteal', name: 'Steal/Re-Steal', min: 8, max: 12, advice: 'Steal mit etwa 3 Big Blinds, Re-Steal per All-in.' },
  { id: 'value', name: 'Value-Betting-Zone', min: 12, max: 30, advice: 'Normales Poker mit Value-Bets (die Folien nennen teils 15 als Untergrenze).' },
  { id: 'setmining', name: 'Set-Mining-Zone', min: 30, max: Infinity, advice: 'Tief genug, um mit kleinen Paaren auf ein Set zu callen.' },
]

export const mZone = (m: number): MZone => M_ZONES.find((z) => m >= z.min && m < z.max) ?? M_ZONES[0]

// ---------- Push-Faustregeln [MIT L4] ----------

/** Merk-Ranges, auf die sich die Faustregeln beziehen. */
export const TOP_10 = '55+, AT+'
export const BROADWAY_RANGE = '22+, A2+, Broadway'

/**
 * SB gegen BB: 100 % bei M = 1, sinkt bis 50 % bei M = 10 („slowly drifts“).
 * Zwischen den beiden Eckwerten wird linear interpoliert. Größter Fehler: weniger als 50 % pushen.
 */
export function sbPushPct(m: number): number {
  if (m <= 1) return 100
  if (m >= 10) return 50
  return 100 - ((m - 1) / 9) * 50
}

/** Heads-up (wenn der Gegner nicht tight ist): M 1 → 100 %, M 5 → 75 %, M 10 → 50 %, dazwischen linear. */
export function headsUpPushPct(m: number): number {
  if (m <= 1) return 100
  if (m >= 10) return 50
  return m <= 5 ? 100 - ((m - 1) / 4) * 25 : 75 - ((m - 5) / 5) * 25
}

export interface PushRule {
  /** Anteil der Hände, die laut Faustregel gepusht werden. */
  pct: number
  /** Die Range in Notation; null, wenn sie über den Prozentwert aus dem Hand-Ranking bestimmt wird. */
  range: string | null
  text: string
}

/**
 * Open-Push laut Faustregeln, wenn vor dir alle gefoldet haben:
 * M < 1 sehr weit aus jeder Position · M < 5 Broadway aus Late Position · M < 10 immer Top 10 % (55+, AT+).
 */
export function pushRule(m: number, position: Position): PushRule {
  if (position === 'SB') {
    const pct = sbPushPct(m)
    return { pct, range: null, text: `SB gegen BB: 100 % bei M = 1, sinkt bis 50 % bei M = 10, hier rund ${Math.round(pct)} %. Nie weniger als 50 % pushen.` }
  }
  if (m < 1) return { pct: 100, range: null, text: 'Bei M < 1 pushst du sehr weit aus jeder Position.' }
  if (m < 5 && (position === 'CO' || position === 'BTN')) {
    return { pct: 30, range: BROADWAY_RANGE, text: `Bei M < 5 pushst du aus Late Position die Broadway-Range (${BROADWAY_RANGE}).` }
  }
  if (m < 10) return { pct: 10, range: TOP_10, text: `Bei M < 10 pushst du immer die Top 10 % (${TOP_10}).` }
  return { pct: 0, range: '', text: 'Ab M = 10 ist ein Open-Push nicht mehr der Standard.' }
}

export const ruleRange = (rule: PushRule): Set<HandClass> | null => (rule.range === null ? null : parseRange(rule.range))

// ---------- Calls gegen einen Push [MIT L4] ----------

/** BB-Call gegen SB-Push: Call% = Push% × Multiplikator (nach M). */
export const BB_CALL_MULTIPLIER: readonly { m: number; mult: number; text: string }[] = [
  { m: 1, mult: 10, text: '10×' },
  { m: 2, mult: 2, text: '2×' },
  { m: 4, mult: 1, text: '1×' },
  { m: 6, mult: 2 / 3, text: '2/3×' },
  { m: 9, mult: 1 / 2, text: '1/2×' },
]

/** Multiplikator der nächstgelegenen Tabellenzeile (die Folie nennt nur M = 1, 2, 4, 6, 9). */
export function bbCallMultiplier(m: number): { m: number; mult: number; text: string } {
  return BB_CALL_MULTIPLIER.reduce((best, row) => (Math.abs(row.m - m) < Math.abs(best.m - m) ? row : best))
}

/** Call-Range des BB in Prozent, gedeckelt auf 100 %. */
export const bbCallPct = (pushPct: number, m: number): number => Math.min(100, pushPct * bbCallMultiplier(m).mult)

/**
 * Call gegen einen Push aus anderen Positionen: nötige Equity ≈ 50 % + 5 % je Spieler,
 * der nach dir noch handelt; Call-Range = Push-Range × Multiplikator.
 */
export const CALL_VS_PUSH: readonly { behind: number; minWin: number; mult: number }[] = [
  { behind: 0, minWin: 0.5, mult: 1 },
  { behind: 1, minWin: 0.55, mult: 0.55 },
  { behind: 2, minWin: 0.6, mult: 0.3 },
  { behind: 3, minWin: 0.65, mult: 0.2 },
  { behind: 4, minWin: 0.7, mult: 0.1 },
  { behind: 5, minWin: 0.75, mult: 0.05 },
]

export const requiredEquityVsPush = (behind: number): number => 0.5 + 0.05 * behind
export const callRangeMultiplier = (behind: number): number => CALL_VS_PUSH[Math.min(5, Math.max(0, behind))].mult

// ---------- Push-EV in Chips [MIT L4] ----------

export interface PushSpot {
  /** Effektiver Stack inklusive der eigenen gesetzten Blinds und Antes. */
  stack: number
  sb: number
  bb: number
  /** Ante pro Spieler. */
  ante: number
  players: number
  /** Was Hero schon gesetzt hat (Blind + Ante). */
  heroPosted: number
  /** Was der Caller schon gesetzt hat (Blind + Ante). */
  callerPosted: number
}

/** Pot vor dem Push: Blinds plus alle Antes. */
export const startingPot = (s: Pick<PushSpot, 'sb' | 'bb' | 'ante' | 'players'>): number => s.sb + s.bb + s.ante * s.players

/**
 * Beträge wie im MIT-Beispiel: Gewinnt Hero das All-in, bekommt er den Pot plus den Rest des Callers;
 * verliert er, kostet es den eigenen Rest. Schon gesetzte Chips gelten als ausgegeben (EV(Fold) = 0).
 */
export function pushAmounts(s: PushSpot): { pot: number; winAmt: number; loseAmt: number } {
  const pot = startingPot(s)
  return { pot, winAmt: pot + (s.stack - s.callerPosted), loseAmt: s.stack - s.heroPosted }
}

// ---------- Bankroll, Benchmarks, Postflop [MIT L1, L5] ----------

/** Bankroll bei rund 2 % Risk of Ruin, in Buy-ins bzw. Big Bets. */
export const BANKROLL = {
  nlCash: { units: 20, unit: 'Buy-ins', label: 'No-Limit Cash' },
  limit: { units: 300, unit: 'Big Bets', label: 'Limit' },
  sng: { units: 30, unit: 'Buy-ins', label: 'Sit & Go' },
  mtt: { units: 50, unitsMax: 100, unit: 'Buy-ins', label: 'Multi-Table-Turnier' },
} as const

/** Benchmarks für „Gewinnen“ [MIT L1]. */
export const BENCHMARK = { onlineBbPer100: 5, liveBbPerHour: 5, mttRoi: 0.3, sngRoi: 0.15 } as const

/** Turnier-Standardgrößen bei M > 10 [MIT L5, Live-MTT 2015]. */
export const TOURNAMENT_SIZING = { openBb: 3, perCallerBb: 1, cbetPot: 2 / 3, cbetMustWork: 0.4 } as const
