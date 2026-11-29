import { type HandCategory, type HandStrength, flopTexture, handStrength } from './analysis'
import { type Action, type HandState, type LegalActions, type Position, legalActions, positionsOf, potTotal } from './betting'
import type { BotType } from './bots'
import {
  type ChartAction, type OpenPosition, type PreflopSpot, RFI_CHART, VS_3BET_CHART, chartDecision, nearAction,
} from './charts'
import { mRatio } from './math'
import { type HandClass, classOf, parseRange, rangePercent } from './ranges'
import { type HandRanking, topPercentOf } from './ranking'
import { type Rng, pick } from './rng'
import type { Context } from './tags'
import { M_ZONES, TOP_10, bbCallPct, callRangeMultiplier, pushRule, ruleRange, sbPushPct } from './tournament'

/**
 * Spielweise der fünf Bot-Typen als Wahrscheinlichkeiten je Situation.
 * Dieselben Tabellen nutzt der Coach, um aus den Aktionen eines Gegners auf seine Range zu schließen.
 * TAG spielt preflop exakt die Charts [Coach]; die anderen Typen sind über Ziel-Frequenzen definiert
 * (beste x % der Starthände laut Laufzeit-Ranking). Im Turnier gelten bei kleinem M die Push-Regeln [MIT L4].
 */

/** Wahrscheinlichkeiten für Fold, Check/Call und Bet/Raise. */
export interface Policy {
  fold: number
  call: number
  raise: number
}

const FOLD: Policy = { fold: 1, call: 0, raise: 0 }
const CALL: Policy = { fold: 0, call: 1, raise: 0 }
const RAISE: Policy = { fold: 0, call: 0, raise: 1 }
const only = (a: ChartAction): Policy => (a === 'fold' ? FOLD : a === 'call' ? CALL : RAISE)

/** Unterhalb dieses M gibt es nur All-in oder Fold [MIT L5: Steal-Phase]. */
export const PUSH_FOLD_M = M_ZONES.find((z) => z.id === 'steal')!.max

// ---------- Preflop: Situation ----------

export interface PreCtx {
  pos: Position
  /** Raises vor dieser Entscheidung. */
  raises: number
  /** Calls vor dem ersten Raise. */
  limpers: number
  /** Calls nach dem letzten Raise. */
  callers: number
  opener: Position | null
  lastRaiser: Position | null
  /** Dieser Sitz hat in dieser Hand schon geraist bzw. schon gecallt. */
  raised: boolean
  entered: boolean
  toCall: number
  pot: number
  bb: number
  /** Der letzte Raiser ist all-in. */
  facingAllIn: boolean
  /** Spieler, die in dieser Setzrunde nach diesem Sitz noch handeln. */
  behind: number
  /** Druckstufe: 0 = kein Raise, 1 = Open, 2 = 3-Bet, 3 = 4-Bet oder mehr. Sehr große Einsätze zählen höher. */
  level: number
  /** M-Ratio dieses Sitzes und des letzten Raisers zu Beginn der Hand [MIT L1]. */
  m: number
  raiserM: number
}

const startM = (s: HandState, seat: number): number => {
  const players = s.inHand.filter(Boolean).length
  return mRatio(s.startStacks[seat], s.sb, s.bb, s.ante * players)
}

export function preCtx(s: HandState, seat: number = s.toAct): PreCtx {
  const positions = positionsOf(s)
  const acts = s.history.filter((a) => a.street === 'preflop' && a.type !== 'post')
  let raises = 0
  let limpers = 0
  let callers = 0
  let opener: Position | null = null
  let lastRaiser: Position | null = null
  let lastRaiserSeat = -1
  let raised = false
  let entered = false
  for (const a of acts) {
    if (a.type === 'raise' || a.type === 'bet') {
      raises++
      callers = 0
      opener ??= positions[a.seat]
      lastRaiser = positions[a.seat]
      lastRaiserSeat = a.seat
      if (a.seat === seat) raised = true
    } else if (a.type === 'call') {
      if (raises === 0) limpers++
      else callers++
      if (a.seat === seat) entered = true
    }
  }
  const toCall = Math.min(s.currentBet - s.streetBet[seat], s.stacks[seat])
  let behind = 0
  for (let j = 0; j < s.seats; j++) {
    if (j !== seat && s.inHand[j] && !s.folded[j] && !s.allIn[j] && s.actedAtBet[j] < s.currentBet) behind++
  }
  const big = toCall / s.bb
  const level = big >= 30 ? Math.max(raises, 3) : big >= 11 ? Math.max(raises, 2) : raises
  return {
    pos: positions[seat]!,
    raises,
    limpers,
    callers,
    opener,
    lastRaiser,
    raised,
    entered,
    toCall,
    pot: potTotal(s),
    bb: s.bb,
    facingAllIn: lastRaiserSeat >= 0 && s.allIn[lastRaiserSeat],
    behind,
    level,
    m: startM(s, seat),
    raiserM: lastRaiserSeat >= 0 ? startM(s, lastRaiserSeat) : Infinity,
  }
}

// ---------- Preflop: Chart-Empfehlung [Coach] ----------

export interface ChartAdvice {
  action: ChartAction
  /** Anzeige-Name: Open-Raise, Iso-Raise, 3-Bet, 4-Bet, All-in, Call, Check, Fold. */
  label: string
  kind?: 'value' | 'bluff'
  borderline: boolean
  /** Bei Grenzhänden: die Aktion direkt jenseits der Kante. */
  near: ChartAction | null
  /** true = der Spot steht so im Chart; false = nächstliegende Regel. */
  inChart: boolean
  /** Welche Regel angewendet wurde. */
  rule: string
  spot?: PreflopSpot
}

const asOpen = (p: Position | null): OpenPosition => (p === null || p === 'BB' ? 'SB' : p)
const FOUR_BET = parseRange(VS_3BET_CHART.fourBet)
const UTG_OPEN = parseRange(RFI_CHART.UTG)

/**
 * Was die Charts in dieser Situation sagen. Spots, die nicht im Chart stehen (Limper, kalte 3-Bets,
 * 4-Bets), bekommen die nächstliegende Regel und sind als solche markiert.
 */
export function chartAdvice(ctx: PreCtx, cls: HandClass): ChartAdvice {
  const fromSpot = (spot: PreflopSpot, inChart: boolean, rule: string, label?: (a: ChartAction, base: string) => string): ChartAdvice => {
    const d = chartDecision(spot, cls)
    return {
      action: d.action,
      label: label ? label(d.action, d.label) : d.label,
      kind: d.kind,
      borderline: d.borderline,
      near: nearAction(spot, cls),
      inChart,
      rule,
      spot,
    }
  }
  const simple = (action: ChartAction, label: string, rule: string): ChartAdvice => ({ action, label, borderline: false, near: null, inChart: false, rule })

  if (ctx.level === 0) {
    if (ctx.pos === 'BB') {
      const raise = UTG_OPEN.has(cls)
      return simple(raise ? 'raise' : 'call', raise ? 'Iso-Raise' : 'Check', 'Big Blind nach Limpern: Der Chart kennt den Spot nicht. Nächstliegende Regel: nur mit der engsten Open-Range (UTG) raisen, sonst checken.')
    }
    const spot: PreflopSpot = { kind: 'rfi', hero: ctx.pos }
    if (ctx.limpers === 0) return fromSpot(spot, true, `Open-Chart ${ctx.pos}`)
    return fromSpot(
      spot,
      false,
      `Limper vor dir: Der Chart kennt den Spot nicht. Nächstliegende Regel: mit der Open-Range deiner Position (${ctx.pos}) raisen, sonst folden.`,
      (a, base) => (a === 'raise' ? 'Iso-Raise' : base),
    )
  }
  if (ctx.level === 1) {
    const exact = ctx.raises === 1 && ctx.callers === 0 && ctx.limpers === 0 && !ctx.entered && ctx.opener !== 'BB'
    return fromSpot(
      { kind: 'vsOpen', hero: ctx.pos, opener: asOpen(ctx.opener) },
      exact,
      exact ? `Chart gegen ein Open (${ctx.opener})` : 'Dieser Spot steht nicht im Chart. Nächstliegende Regel: der Chart gegen ein Open.',
    )
  }
  if (ctx.level === 2) {
    if (ctx.raised && ctx.raises === 2) {
      return fromSpot({ kind: 'vs3bet', hero: asOpen(ctx.pos), threeBettor: ctx.lastRaiser ?? 'BB' }, ctx.pos !== 'BB', 'Chart gegen eine 3-Bet')
    }
    const strong = FOUR_BET.has(cls)
    return simple(strong ? 'raise' : 'fold', strong ? '4-Bet' : 'Fold', `Kalt gegen eine 3-Bet steht nicht im Chart. Nächstliegende Regel: nur die 4-Bet-Range (${VS_3BET_CHART.fourBet}) spielt weiter.`)
  }
  const strong = FOUR_BET.has(cls)
  return simple(strong ? 'raise' : 'fold', strong ? 'All-in' : 'Fold', `Gegen eine 4-Bet steht nichts im Chart. Nächstliegende Regel: nur die 4-Bet-Range (${VS_3BET_CHART.fourBet}) geht all-in.`)
}

// ---------- Preflop: Ziel-Frequenzen der Typen ----------

/** Anteil der Starthände (Top-x %), mit dem ein Typ in der jeweiligen Situation spielt. */
interface PreParams {
  /** Faktor auf die Chart-Open-Range der Position (nur LAG) oder fester Top-%-Wert. */
  openFactor?: number
  open: number
  /** Limpt bis zu diesen Top-% (0 = limpt nie). */
  limp: number
  /** Anteil der Limp-Hände, die stattdessen ohne Plan geraist werden. */
  randomRaise: number
  threeBet: number
  callOpen: number
  /** Im Big Blind wird weiter verteidigt. */
  callOpenBB: number
  fourBet: number
  call3bet: number
  /** Gegen eine 4-Bet oder ein großes All-in. */
  stackOff: number
  callBig: number
}

export const PRE_PARAMS: Record<Exclude<BotType, 'TAG'>, PreParams> = {
  LAG: { openFactor: 1.35, open: 0, limp: 0, randomRaise: 0, threeBet: 8, callOpen: 24, callOpenBB: 45, fourBet: 3.5, call3bet: 12, stackOff: 3, callBig: 3 },
  TP: { open: 6, limp: 15, randomRaise: 0, threeBet: 1.8, callOpen: 9, callOpenBB: 14, fourBet: 1, call3bet: 3, stackOff: 1, callBig: 2 },
  CM: { open: 6, limp: 52, randomRaise: 0, threeBet: 1.8, callOpen: 36, callOpenBB: 46, fourBet: 1, call3bet: 16, stackOff: 1, callBig: 7 },
  FISH: { open: 6, limp: 70, randomRaise: 0.1, threeBet: 3, callOpen: 48, callOpenBB: 60, fourBet: 1.5, call3bet: 24, stackOff: 1.5, callBig: 10 },
}

/** Turnier bei kleinem M: Faktor auf die Push- und Call-Ranges der Faustregeln [MIT L4]. */
const PUSH_FACTOR: Partial<Record<BotType, number>> = { TAG: 1, LAG: 1.4, TP: 0.6 }

const chartOpenPct = new Map<Position, number>()
function openPctOf(pos: Position): number {
  const key = pos === 'BB' ? 'UTG' : pos
  let v = chartOpenPct.get(key)
  if (v === undefined) {
    v = rangePercent(parseRange(RFI_CHART[key]))
    chartOpenPct.set(key, v)
  }
  return v
}

const percentiles = new WeakMap<HandRanking, Map<HandClass, number>>()
/** Top-x % einer Handklasse im Ranking (kleiner = stärker). */
export function percentileOf(ranking: HandRanking, cls: HandClass): number {
  let map = percentiles.get(ranking)
  if (!map) {
    map = new Map(ranking.order.map((c) => [c, topPercentOf(ranking, c)]))
    percentiles.set(ranking, map)
  }
  return map.get(cls)!
}

/** Die SB-gegen-BB-Regel gilt nur, wenn wirklich alle gefoldet haben; mit Limpern zählt der Small Blind wie Late Position. */
export const openPushPosition = (ctx: PreCtx): Position => (ctx.pos === 'SB' && ctx.limpers > 0 ? 'BTN' : ctx.pos)

function pushFoldPolicy(factor: number, ctx: PreCtx, cls: HandClass, ranking: HandRanking): Policy {
  const p = percentileOf(ranking, cls)
  if (ctx.level === 0) {
    // Open-Push laut Faustregel; im Big Blind (freie Option) nur mit den Top 10 %.
    const rule = ctx.pos === 'BB' ? { pct: rangePercent(parseRange(TOP_10)), range: TOP_10, text: '' } : pushRule(ctx.m, openPushPosition(ctx))
    const set = factor === 1 ? ruleRange(rule) : null
    const inRange = set ? set.has(cls) : p <= rule.pct * factor
    return inRange ? RAISE : ctx.toCall === 0 ? CALL : FOLD
  }
  // Gegen Raise oder Push: Call-Range = Push-Range des Gegners × Multiplikator [MIT L4].
  const raiser = asOpen(ctx.lastRaiser)
  const blindBattle = ctx.pos === 'BB' && raiser === 'SB'
  const pushPct = blindBattle ? sbPushPct(ctx.raiserM) : ctx.raiserM < 10 ? pushRule(ctx.raiserM, raiser).pct : openPctOf(raiser)
  const callPct = blindBattle ? bbCallPct(pushPct, ctx.m) : pushPct * callRangeMultiplier(ctx.behind)
  if (p > Math.max(2, callPct * factor)) return FOLD
  return ctx.facingAllIn ? CALL : RAISE
}

/** Preflop-Strategie eines Typs: Wahrscheinlichkeit für Fold, Check/Call, Raise mit dieser Handklasse. */
export function preflopPolicy(type: BotType, ctx: PreCtx, cls: HandClass, ranking: HandRanking, mode: Context): Policy {
  const factor = PUSH_FACTOR[type]
  if (mode === 'tournament' && ctx.m < PUSH_FOLD_M && factor !== undefined) return pushFoldPolicy(factor, ctx, cls, ranking)
  if (type === 'TAG') return only(chartAdvice(ctx, cls).action)

  const P = PRE_PARAMS[type]
  const p = percentileOf(ranking, cls)
  if (ctx.level === 0) {
    const openPct = P.openFactor ? Math.min(90, openPctOf(ctx.pos) * P.openFactor) : P.open
    if (p <= openPct) return RAISE
    if (ctx.toCall === 0 || p <= P.limp) return { fold: 0, call: 1 - P.randomRaise, raise: P.randomRaise }
    return FOLD
  }
  if (ctx.level === 1) {
    if (p <= P.threeBet) return RAISE
    return p <= (ctx.pos === 'BB' ? P.callOpenBB : P.callOpen) ? CALL : FOLD
  }
  if (ctx.level === 2) {
    if (p <= P.fourBet) return RAISE
    return p <= P.call3bet ? CALL : FOLD
  }
  if (p <= P.stackOff) return RAISE
  return p <= P.callBig ? CALL : FOLD
}

// ---------- Postflop ----------

export interface PostCtx {
  street: 'flop' | 'turn' | 'river'
  toCall: number
  pot: number
  /** Einsatz, dem der Spieler gegenübersteht, als Anteil am Pot davor (0 = kein Einsatz). */
  facing: number
  /** Der Spieler hatte zuletzt die Initiative (letzter Bet oder Raise vor dieser Straße). */
  initiative: boolean
  /** Gegner, die noch in der Hand sind. */
  opponents: number
}

export function postCtx(s: HandState, seat: number = s.toAct): PostCtx {
  const toCall = Math.min(s.currentBet - s.streetBet[seat], s.stacks[seat])
  const pot = potTotal(s)
  let aggressor = -1
  for (const a of s.history) {
    if (a.street === s.street) break
    if (a.type === 'bet' || a.type === 'raise') aggressor = a.seat
  }
  let opponents = 0
  for (let j = 0; j < s.seats; j++) if (j !== seat && s.inHand[j] && !s.folded[j]) opponents++
  return {
    street: s.street as PostCtx['street'],
    toCall,
    pot,
    facing: toCall > 0 ? toCall / Math.max(1, pot - toCall) : 0,
    initiative: aggressor === seat,
    opponents,
  }
}

type ByCategory = Record<HandCategory, number>

/** Wie oft ein Typ bettet, wenn kein Einsatz offen ist, mit und ohne Initiative. */
export const BET_FREQ: Record<BotType, { initiative: ByCategory; other: ByCategory }> = {
  TAG: {
    initiative: { monster: 0.85, strong: 0.8, medium: 0.3, draw: 0.65, air: 0.45 },
    other: { monster: 0.65, strong: 0.55, medium: 0.15, draw: 0.35, air: 0.1 },
  },
  LAG: {
    initiative: { monster: 0.85, strong: 0.85, medium: 0.5, draw: 0.8, air: 0.65 },
    other: { monster: 0.75, strong: 0.7, medium: 0.35, draw: 0.6, air: 0.35 },
  },
  TP: {
    initiative: { monster: 0.7, strong: 0.55, medium: 0.1, draw: 0.15, air: 0.08 },
    other: { monster: 0.55, strong: 0.35, medium: 0.05, draw: 0.05, air: 0.02 },
  },
  CM: {
    initiative: { monster: 0.55, strong: 0.4, medium: 0.1, draw: 0.1, air: 0.05 },
    other: { monster: 0.45, strong: 0.3, medium: 0.05, draw: 0.05, air: 0.02 },
  },
  FISH: {
    initiative: { monster: 0.65, strong: 0.55, medium: 0.35, draw: 0.35, air: 0.3 },
    other: { monster: 0.55, strong: 0.45, medium: 0.25, draw: 0.25, air: 0.15 },
  },
}

const p3 = (fold: number, call: number, raise: number): Policy => ({ fold, call, raise })

/** Reaktion auf einen Einsatz der Größe S (Anteil am Pot) je Typ und Hand-Kategorie. */
function facingBet(type: BotType, ctx: PostCtx, st: HandStrength): Policy {
  const S = ctx.facing
  const cat = st.category
  // Draw: lohnt der Call nach Pot Odds? ≈ 2 % pro Out für die nächste Karte [MIT L3].
  const need = ctx.toCall / (ctx.pot + ctx.toCall)
  const oddsOk = st.outs * 0.02 >= need
  switch (type) {
    case 'TAG':
      if (cat === 'monster') return p3(0, 0.55, 0.45)
      if (cat === 'strong') return S <= 0.75 ? p3(0.05, 0.87, 0.08) : p3(0.25, 0.7, 0.05)
      if (cat === 'medium') return S <= 0.5 ? p3(0.3, 0.68, 0.02) : S <= 1 ? p3(0.5, 0.5, 0) : p3(0.65, 0.35, 0)
      if (cat === 'draw') return oddsOk ? p3(0.05, 0.75, 0.2) : S <= 0.75 ? p3(0.45, 0.45, 0.1) : p3(0.8, 0.12, 0.08)
      return p3(0.9, 0.06, 0.04)
    case 'LAG':
      if (cat === 'monster') return p3(0, 0.4, 0.6)
      if (cat === 'strong') return p3(0.05, 0.7, 0.25)
      if (cat === 'medium') return S <= 0.5 ? p3(0.25, 0.65, 0.1) : S <= 1 ? p3(0.5, 0.42, 0.08) : p3(0.8, 0.15, 0.05)
      if (cat === 'draw') return p3(0.15, 0.55, 0.3)
      return p3(0.72, 0.13, 0.15)
    case 'TP':
      if (cat === 'monster') return p3(0, 0.7, 0.3)
      if (cat === 'strong') return S <= 0.75 ? p3(0.2, 0.78, 0.02) : p3(0.5, 0.5, 0)
      if (cat === 'medium') return S <= 0.5 ? p3(0.6, 0.4, 0) : p3(0.9, 0.1, 0)
      if (cat === 'draw') return oddsOk ? p3(0.3, 0.7, 0) : p3(0.8, 0.2, 0)
      return p3(0.97, 0.03, 0)
    case 'CM':
      if (cat === 'monster') return p3(0, 0.75, 0.25)
      if (cat === 'strong') return p3(0.02, 0.95, 0.03)
      if (cat === 'medium') return S <= 1 ? p3(0.1, 0.9, 0) : p3(0.3, 0.7, 0)
      if (cat === 'draw') return p3(0.1, 0.88, 0.02)
      return st.outs >= 3 ? p3(0.45, 0.55, 0) : p3(0.7, 0.3, 0)
    case 'FISH':
      if (cat === 'monster') return p3(0, 0.6, 0.4)
      if (cat === 'strong') return p3(0.05, 0.85, 0.1)
      if (cat === 'medium') return p3(0.2, 0.72, 0.08)
      if (cat === 'draw') return p3(0.15, 0.77, 0.08)
      return p3(0.55, 0.38, 0.07)
  }
}

/** Postflop-Strategie eines Typs. Ohne offenen Einsatz steht `call` für Check und `raise` für Bet. */
export function postflopPolicy(type: BotType, ctx: PostCtx, st: HandStrength): Policy {
  if (ctx.toCall > 0) return facingBet(type, ctx, st)
  let bet = (ctx.initiative ? BET_FREQ[type].initiative : BET_FREQ[type].other)[st.category]
  // Gegen mehrere Gegner wird seltener ohne starke Hand gebettet.
  if (ctx.opponents > 1 && st.category !== 'monster' && st.category !== 'strong') bet *= 0.5
  return { fold: 0, call: 1 - bet, raise: bet }
}

// ---------- Entscheidung ----------

/** Passt eine Strategie an das an, was gerade erlaubt ist (kein Raise möglich, Check ist frei). */
export function legalPolicy(p: Policy, la: LegalActions): Policy {
  let { fold, call, raise } = p
  if (!la.canRaise) {
    call += raise
    raise = 0
  }
  if (la.canCheck) {
    call += fold
    fold = 0
  }
  return { fold, call, raise }
}

/** Strategie des Sitzes am Zug mit einer bestimmten Hand. */
export function policyFor(type: BotType, s: HandState, hole: readonly [number, number], ranking: HandRanking, mode: Context): Policy {
  const raw =
    s.street === 'preflop'
      ? preflopPolicy(type, preCtx(s), classOf(hole[0], hole[1]), ranking, mode)
      : postflopPolicy(type, postCtx(s), handStrength(hole, s.board))
  return legalPolicy(raw, legalActions(s))
}

const roundTo = (x: number, unit: number): number => Math.max(unit, Math.round(x / unit) * unit)

/** Einsatzgröße ("Raise to") für Bet oder Raise eines Typs. */
export function raiseTo(type: BotType, s: HandState, rng: Rng, mode: Context): number {
  const la = legalActions(s)
  const unit = Math.max(1, Math.round(s.bb / 2))
  let to: number
  if (s.street === 'preflop') {
    const ctx = preCtx(s)
    if (mode === 'tournament' && ctx.m < PUSH_FOLD_M && PUSH_FACTOR[type] !== undefined) return la.maxRaiseTo
    if (ctx.level === 0) {
      // Open 2,5 Big Blinds im Cash Game [Coach], 3 im Turnier [MIT L5]; je Limper 1 Big Blind mehr.
      const base = type === 'FISH' ? pick(rng, [2, 3, 4, 5]) : type === 'TP' || type === 'CM' ? 3 : mode === 'tournament' ? 3 : 2.5
      to = (base + ctx.limpers) * s.bb
    } else if (ctx.level === 1) to = s.currentBet * (3 + ctx.callers)
    else if (ctx.level === 2) to = s.currentBet * 2.3
    else to = la.maxRaiseTo
  } else if (s.currentBet === 0) {
    const pot = potTotal(s)
    // TAG: klein auf trockenem Flop, sonst rund zwei Drittel Pot [Coach].
    const frac =
      type === 'TAG'
        ? s.street === 'flop' && flopTexture(s.board).cls === 'dry' ? 0.33 : 0.7
        : type === 'LAG' ? pick(rng, [0.5, 0.75, 1]) : type === 'FISH' ? pick(rng, [0.33, 0.5, 1, 1.5]) : 0.5
    to = pot * frac
  } else {
    to = s.currentBet * 3
  }
  to = roundTo(to, unit)
  // Wer mehr als 60 % seines Stacks setzen würde, geht gleich all-in.
  if (to >= 0.6 * la.maxRaiseTo) return la.maxRaiseTo
  return Math.min(la.maxRaiseTo, Math.max(la.minRaiseTo, to))
}

/** Ein Bot entscheidet: zieht eine Aktion aus der Strategie seines Typs. */
export function botDecide(type: BotType, s: HandState, ranking: HandRanking, rng: Rng, mode: Context): Action {
  const la = legalActions(s)
  const p = policyFor(type, s, s.hole[s.toAct]!, ranking, mode)
  const x = rng() * (p.fold + p.call + p.raise)
  if (x < p.raise) return { type: s.currentBet === 0 ? 'bet' : 'raise', to: raiseTo(type, s, rng, mode) }
  if (x < p.raise + p.call) return { type: la.canCheck ? 'check' : 'call' }
  return { type: 'fold' }
}
