import { type HandStrength, flopTexture, handStrength } from './analysis'
import { type Action, type ActionType, type HandState, applyAction, legalActions, positionsOf, potTotal } from './betting'
import {
  type ChartAdvice, PUSH_FOLD_M, type Policy, type PostCtx, type PreCtx, chartAdvice, legalPolicy, openPushPosition, percentileOf,
  postCtx, postflopPolicy, preCtx, preflopPolicy,
} from './botplay'
import { BOT_PROFILES, BOT_TYPES, type BotType } from './bots'
import type { Card, Combo } from './cards'
import { RFI_CHART, VS_3BET_CHART, VS_OPEN_CHART, chartToken, isInPosition } from './charts'
import { allCombos, handVsRange, handVsRanges, rangeVsRange } from './equity'
import { bigBlinds, num, pct, signed, signedUsd, usd } from './format'
import { breakEvenFoldPct, ev, impliedOddsNeeded, outsExact } from './math'
import { type HandClass, classOf, parseRange, rangePercent } from './ranges'
import type { HandRanking } from './ranking'
import type { Step } from './table'
import type { Context, Rating, SourceTag } from './tags'
import { TOP_10, mZone, pushRule, requiredEquityVsPush, ruleRange } from './tournament'

/**
 * Coach-Engine: bewertet jede Entscheidung von Hero mit Ampel, Begründung und Quelle.
 * Cash-Kontext = [Coach]-Heuristiken (Charts, Hand-Kategorie, Textur, Range-Vorteil),
 * Turnier-Kontext = Regeln nach [MIT L4/L5]. Call oder Fold läuft immer über Pot Odds und EV [MIT L3]
 * gegen die geschätzte Range des Gegners. Vereinfachte Heuristik, kein Solver.
 */
export type LeakId =
  | 'pre-open' | 'pre-defend' | 'pre-3bet' | 'push-fold'
  | 'post-callfold' | 'post-cbet' | 'post-value' | 'post-bluff'

export const LEAK_TITLES: Record<LeakId, string> = {
  'pre-open': 'Preflop: als Erster in den Pot',
  'pre-defend': 'Preflop: gegen ein Open',
  'pre-3bet': 'Preflop: 3-Bet- und 4-Bet-Pots',
  'push-fold': 'Turnier: Push oder Fold',
  'post-callfold': 'Postflop: Call oder Fold',
  'post-cbet': 'Flop: C-Bet',
  'post-value': 'Postflop: Value und Showdown Value',
  'post-bluff': 'Postflop: Bluffs und Semi-Bluffs',
}

export interface Verdict {
  rating: Rating
  /** Empfehlung des Coachs, z. B. "Call" oder "Bet, etwa ein Drittel Pot". */
  best: string
  /** Begründung in ein bis drei Sätzen mit Zahlen. */
  reason: string
  sources: SourceTag[]
  context: Context
  /** Fehler in Big Blinds, wo er sich berechnen lässt. */
  evLossBb?: number
  leak: LeakId
}

export interface CoachInput {
  /** Alle Aktionen der Hand vor dieser Entscheidung. */
  steps: readonly Step[]
  /** Zustand, in dem Hero am Zug ist. */
  state: HandState
  /** Heros Entscheidung. */
  action: Action
  /** Geschätzter Typ je Sitz (Wahrscheinlichkeiten; null = Hero). */
  types: readonly (Record<BotType, number> | null)[]
  ranking: HandRanking
  mode: Context
  seed?: number
}

type Kind = keyof Policy
const kindOf = (t: ActionType): Kind => (t === 'fold' ? 'fold' : t === 'check' || t === 'call' ? 'call' : 'raise')

/** Ab dieser Nähe von Equity und nötiger Equity gilt eine Entscheidung als Grenzfall. */
const CLOSE = 0.03

// ---------- Gegner-Range aus Position und Aktionen ----------

type Strengths = Map<string, HandStrength>
const strengthOf = (cache: Strengths, hole: Combo, board: readonly Card[]): HandStrength => {
  const key = `${board.length}:${hole[0]}:${hole[1]}`
  let st = cache.get(key)
  if (!st) {
    st = handStrength(hole, board)
    cache.set(key, st)
  }
  return st
}

interface RangeModel {
  seat: number
  combos: Combo[]
  /** Gewicht je Combo und Typ: Vorwissen × Wahrscheinlichkeit der gezeigten Aktionen. */
  byType: { type: BotType; w: Float64Array }[]
  weights: number[]
  /** false = die Aktionen passen zu keinem Modell; dann zählt jede Hand gleich. */
  matched: boolean
}

/**
 * Range eines Sitzes: Jede mögliche Hand wird danach gewichtet, wie gut die bisherigen Aktionen
 * zu ihr passen (Strategie-Tabellen der Typen, gemischt nach dem geschätzten Typ). Card Removal über `dead`.
 */
function rangeModel(input: CoachInput, seat: number, dead: readonly Card[], cache: Strengths, probs = input.types[seat]): RangeModel {
  const combos = allCombos(dead)
  const mine = input.steps
    .filter((st) => st.before.toAct === seat)
    .map((st) => ({
      st,
      la: legalActions(st.before),
      kind: kindOf(st.action.type),
      pre: st.before.street === 'preflop' ? preCtx(st.before, seat) : null,
      post: st.before.street === 'preflop' ? null : postCtx(st.before, seat),
    }))
  const byType: RangeModel['byType'] = []
  for (const type of BOT_TYPES) {
    const prior = probs?.[type] ?? 0
    if (prior <= 0) continue
    const w = new Float64Array(combos.length).fill(prior)
    for (const m of mine) {
      const perClass = new Map<HandClass, number>()
      for (let i = 0; i < combos.length; i++) {
        if (w[i] === 0) continue
        let p: number
        if (m.pre) {
          const cls = classOf(combos[i][0], combos[i][1])
          let hit = perClass.get(cls)
          if (hit === undefined) {
            hit = legalPolicy(preflopPolicy(type, m.pre, cls, input.ranking, input.mode), m.la)[m.kind]
            perClass.set(cls, hit)
          }
          p = hit
        } else {
          p = legalPolicy(postflopPolicy(type, m.post!, strengthOf(cache, combos[i], m.st.before.board)), m.la)[m.kind]
        }
        w[i] *= p
      }
    }
    byType.push({ type, w })
  }
  const weights = combos.map((_, i) => byType.reduce((a, t) => a + t.w[i], 0))
  const max = weights.reduce((a, b) => Math.max(a, b), 0)
  if (!(max > 0)) {
    // Die Linie passt zu keinem Modell: ohne Information weiterrechnen (jede Hand gleich wahrscheinlich).
    const flat = new Float64Array(combos.length).fill(1)
    return { seat, combos, byType: [{ type: 'TAG', w: flat }], weights: Array.from(flat), matched: false }
  }
  // Sehr unwahrscheinliche Hände fallen weg, das hält die Equity-Rechnung schnell.
  const floor = max * 0.002
  for (let i = 0; i < weights.length; i++) {
    if (weights[i] < floor) {
      weights[i] = 0
      for (const t of byType) t.w[i] = 0
    }
  }
  return { seat, combos, byType, weights, matched: true }
}

/** Reaktion einer Range auf einen Bet: Fold-Anteil und Gewichte der Hände, die weiterspielen. */
function responseTo(model: RangeModel, ctx: PostCtx, board: readonly Card[], cache: Strengths): { fold: number; cont: number[] } {
  const cont = new Array<number>(model.combos.length).fill(0)
  let folded = 0
  let total = 0
  for (const t of model.byType) {
    for (let i = 0; i < model.combos.length; i++) {
      const w = t.w[i]
      if (w === 0) continue
      const f = postflopPolicy(t.type, ctx, strengthOf(cache, model.combos[i], board)).fold
      folded += w * f
      total += w
      cont[i] += w * (1 - f)
    }
  }
  return { fold: total > 0 ? folded / total : 0, cont }
}

/** Kurzer Hinweis, was das HUD über einen Sitz sagt. */
function readOf(input: CoachInput, seat: number): string {
  const probs = input.types[seat]
  if (!probs) return ''
  const top = BOT_TYPES.reduce((a, b) => (probs[b] > probs[a] ? b : a))
  return probs[top] >= 0.6 ? `laut HUD wahrscheinlich ${BOT_PROFILES[top].name}` : 'Typ laut HUD noch unklar'
}

// ---------- Preflop: Charts [Coach] ----------

const FOUR_BET = parseRange(VS_3BET_CHART.fourBet)
const CONTINUE_3BET = parseRange(`${VS_3BET_CHART.fourBet}, ${VS_3BET_CHART.callInPosition}`)
const WIDEST_OPEN = parseRange(RFI_CHART.BTN)
const TOP_10_SET = parseRange(TOP_10)

/** Begründung zur Chart-Empfehlung: nennt die Zeile des Charts, in der die Hand steht (oder fehlt). */
function chartLine(adv: ChartAdvice, ctx: PreCtx, cls: HandClass): string {
  const spot = adv.spot
  if (!spot) return adv.rule
  if (spot.kind === 'rfi') {
    const token = chartToken(RFI_CHART[spot.hero], cls)
    const lead = adv.inChart ? '' : `${adv.rule} `
    return adv.action === 'raise'
      ? `${lead}${cls} gehört zur Open-Range ${spot.hero}${token ? ` (${token})` : ''}.`
      : `${lead}${cls} liegt außerhalb der Open-Range ${spot.hero}${token ? ` (gespielt wird ${token})` : ''}.`
  }
  const lead = adv.inChart ? '' : `${adv.rule} `
  if (spot.kind === 'vsOpen') {
    if (adv.action === 'raise') {
      return adv.kind === 'bluff'
        ? `${lead}${cls} ist ein 3-Bet-Bluff (${VS_OPEN_CHART.threeBetBluff}).`
        : `${lead}${cls} ist eine Value-3-Bet (${VS_OPEN_CHART.threeBetValue}).`
    }
    if (adv.action === 'call') return `${lead}${cls} steht in der Call-Range ${spot.hero === 'BB' ? 'des Big Blind' : 'des Buttons'} gegen ein Open.`
    if (spot.hero === 'BTN' || spot.hero === 'BB') return `${lead}${cls} steht gegen ein Open weder in der 3-Bet- noch in der Call-Range.`
    return `${lead}Gegen ein Open gibt es ${ctx.pos === 'SB' ? 'im Small Blind' : `in ${ctx.pos}`} nur 3-Bet oder Fold, und ${cls} ist keine 3-Bet-Hand.`
  }
  if (adv.action === 'raise') return `${lead}${cls} gehört zur 4-Bet-Range (${VS_3BET_CHART.fourBet}).`
  if (adv.action === 'call') return `${lead}${cls} callt eine 3-Bet in Position (${VS_3BET_CHART.callInPosition}).`
  const ip = isInPosition(spot.hero, spot.threeBettor)
  return `${lead}Gegen eine 3-Bet spielt nur ${VS_3BET_CHART.fourBet} als 4-Bet weiter${ip ? `, dazu ${VS_3BET_CHART.callInPosition} als Call in Position` : '; ohne Position gibt es keinen Call'}.`
}

function preflopVerdict(input: CoachInput): Verdict {
  const s = input.state
  const hole = s.hole[s.toAct]!
  const cls = classOf(hole[0], hole[1])
  const ctx = preCtx(s)
  const did = kindOf(input.action.type)
  const tournament = input.mode === 'tournament'
  if (tournament && ctx.m < PUSH_FOLD_M) return pushFoldVerdict(input, ctx, cls, did)

  const adv = chartAdvice(ctx, cls)
  let rating: Rating
  if (did === adv.action) rating = 'green'
  else if (ctx.toCall === 0 && did === 'fold') rating = 'red'
  else if (adv.borderline && adv.near === did) rating = 'yellow'
  else if (!adv.inChart) {
    // Außerhalb der Charts gibt es keine eindeutig beste Antwort: plausible Abweichungen sind vertretbar.
    const plausible = did === 'fold' ? !FOUR_BET.has(cls) : ctx.level >= 2 ? CONTINUE_3BET.has(cls) : WIDEST_OPEN.has(cls)
    rating = plausible ? 'yellow' : 'red'
  } else rating = 'red'

  // Open-Größe: 2,5 Big Blinds im Cash Game [Coach], 3 Big Blinds + 1 je Caller im Turnier [MIT L5].
  // Angezeigt wird im Cash Game in Dollar (1 Big Blind = 1 $), im Turnier in Big Blinds.
  const sizeOf = (blinds: number): string => (tournament ? bigBlinds(blinds) : usd(blinds))
  const extra = ctx.limpers > 0 ? ` + ${sizeOf(ctx.limpers)} für ${ctx.limpers === 1 ? 'den Limper' : 'die Limper'}` : ''
  const size = adv.action === 'raise' && ctx.level === 0 ? ` auf ${sizeOf(tournament ? 3 : 2.5)}${extra}` : ''
  const notes: string[] = [chartLine(adv, ctx, cls)]
  if (ctx.toCall === 0 && did === 'fold') notes.push('Der Check ist hier gratis, folden verschenkt die Hand.')
  if (adv.borderline) notes.push('Grenzhand: Sie liegt direkt an der Kante der Range, die kleine Abweichung ist vertretbar.')
  if (!adv.inChart && rating === 'yellow') notes.push('Ohne eindeutige Chart-Antwort ist deine Wahl vertretbar.')
  return {
    rating,
    best: `${adv.label}${size}`,
    reason: notes.join(' '),
    sources: tournament && size ? ['Coach', 'MIT L5'] : ['Coach'],
    context: input.mode,
    leak: ctx.level === 0 ? 'pre-open' : ctx.level === 1 ? 'pre-defend' : 'pre-3bet',
  }
}

// ---------- Turnier bei kleinem M: Push oder Fold [MIT L4, L5] ----------

function pushFoldVerdict(input: CoachInput, ctx: PreCtx, cls: HandClass, did: Kind): Verdict {
  const s = input.state
  const hero = s.toAct
  const hole = s.hole[hero]!
  const la = legalActions(s)
  const zone = mZone(ctx.m)
  const amountOf = (chips: number): string => bigBlinds(chips / s.bb)
  const pushed = did === 'raise' && input.action.to === la.maxRaiseTo
  const base = { context: 'tournament' as const, leak: 'push-fold' as const, sources: ['MIT L4', 'MIT L5'] as SourceTag[] }
  const intro = `Dein M ist ${num(ctx.m, 1)} (${zone.name}): Hier gibt es nur All-in oder Fold.`
  const seed = input.seed ?? 1
  const pot = potTotal(s)

  if (ctx.level === 0) {
    const rule =
      ctx.pos === 'BB'
        ? { pct: rangePercent(TOP_10_SET), range: TOP_10, text: `Im Big Blind nach Limpern gilt: Bei M < 10 immer die Top 10 % (${TOP_10}) pushen.` }
        : pushRule(ctx.m, openPushPosition(ctx))
    const set = ruleRange(rule)
    const inMin = set ? set.has(cls) : percentileOf(input.ranking, cls) <= rule.pct

    // EV(Push) [MIT L4] gegen die geschätzten Call-Ranges: Die Spieler dahinter werden der Reihe nach durchgegangen.
    const heroTotal = s.stacks[hero] + s.committed[hero]
    const combos = allCombos([hole[0], hole[1]])
    let noCall = 1
    let value = 0
    let cur = la.canRaise ? applyAction(s, { type: 'raise', to: la.maxRaiseTo }) : null
    while (cur && cur.toAct >= 0) {
      const j = cur.toAct
      const ctxJ = preCtx(cur)
      const laJ = legalActions(cur)
      const probs = input.types[j]
      const perClass = new Map<HandClass, number>()
      let cont = 0
      const weights = combos.map((c) => {
        const k = classOf(c[0], c[1])
        let p = perClass.get(k)
        if (p === undefined) {
          p = BOT_TYPES.reduce((a, t) => a + (probs?.[t] ?? 0) * (1 - legalPolicy(preflopPolicy(t, ctxJ, k, input.ranking, input.mode), laJ).fold), 0)
          perClass.set(k, p)
        }
        cont += p
        return p
      })
      const pCall = cont / combos.length
      if (pCall > 0) {
        const eq = handVsRange(hole, combos, [], { weights, seed: seed + j }).equity
        const eff = Math.min(heroTotal, cur.stacks[j] + cur.committed[j])
        value += noCall * pCall * ev(eq, pot + eff - cur.committed[j], eff - s.committed[hero])
      }
      noCall *= 1 - pCall
      cur = applyAction(cur, { type: 'fold' })
    }
    value += noCall * pot
    const evBb = value / s.bb
    const facts = `EV(Push) ${signed(evBb)} Big Blinds gegen die geschätzten Call-Ranges: Alle folden in ${pct(noCall)} der Fälle. ${rule.text}`

    let rating: Rating
    let note = ''
    if (pushed) {
      rating = value > 0 ? 'green' : inMin ? 'yellow' : 'red'
      if (value <= 0 && inMin) note = ' Nach Faustregel ist das ein Push; gegen so weite Calls lohnt er sich mit dieser Hand kaum.'
    } else if (did === 'fold' || (did === 'call' && ctx.toCall === 0)) {
      rating = value <= 0 ? 'green' : inMin ? 'red' : 'yellow'
      if (value > 0 && !inMin) note = ' Die Faustregel nennt nur die Mindest-Range. Gegen so tighte Calls macht auch diese Hand Gewinn.'
    } else {
      // Limp oder kleiner Raise: richtige Hand, falsche Größe, oder gar keine Hand.
      rating = value > 0 || inMin ? 'yellow' : 'red'
      note = ' Ein Limp oder kleiner Raise bindet Chips, ohne Fold Equity zu nutzen.'
    }
    return {
      ...base,
      rating,
      best: value > 0 || inMin ? 'All-in' : ctx.toCall === 0 ? 'Check' : 'Fold',
      reason: `${intro} ${facts}${note}`,
      evLossBb: rating === 'red' ? Math.abs(evBb) : undefined,
    }
  }

  // Vor dir wurde geraist oder gepusht.
  const cache: Strengths = new Map()
  const raiserSeat = [...input.steps].reverse().find((st) => kindOf(st.action.type) === 'raise')!.before.toAct
  const model = rangeModel(input, raiserSeat, [hole[0], hole[1]], cache)
  const eq = handVsRange(hole, model.combos, [], { weights: model.weights, seed }).equity
  const call = la.callAmount
  const need = call / (pot + call)
  const value = eq * (pot + call) - call
  const who = `${positionsOf(s)[raiserSeat]} (${readOf(input, raiserSeat)})`
  if (ctx.facingAllIn) {
    const good = value >= 0
    const called = did !== 'fold'
    const rating: Rating = called === good ? 'green' : Math.abs(eq - need) < CLOSE ? 'yellow' : 'red'
    return {
      ...base,
      rating,
      best: good ? 'Call' : 'Fold',
      reason:
        `${who} ist all-in. Du zahlst ${amountOf(call)} für einen Pot von ${amountOf(pot)}: Nötig sind ${pct(need, 1)} Equity, gegen die geschätzte Push-Range hast du ${pct(eq, 1)}. ` +
        `Faustregel: 50 % + 5 % je Spieler hinter dir = ${pct(requiredEquityVsPush(ctx.behind))}.`,
      evLossBb: rating === 'red' ? Math.abs(value) / s.bb : undefined,
    }
  }
  const top = TOP_10_SET.has(cls)
  const rating: Rating = top ? (pushed ? 'green' : did === 'fold' ? 'red' : 'yellow') : did === 'fold' ? 'green' : eq >= need ? 'yellow' : 'red'
  return {
    ...base,
    rating,
    best: top ? 'All-in' : 'Fold',
    reason: `${intro} Gegen einen Raise von ${who} gilt als nächstliegende Regel: Bei M < 10 immer die Top 10 % (${TOP_10}) pushen, den Rest folden. Gegen die geschätzte Range hast du ${pct(eq, 1)} Equity.`,
  }
}

// ---------- Postflop ----------

function postflopVerdict(input: CoachInput): Verdict {
  const s = input.state
  const hero = s.toAct
  const hole = s.hole[hero]!
  const la = legalActions(s)
  const board = s.board
  const cache: Strengths = new Map()
  const seed = input.seed ?? 1
  const tournament = input.mode === 'tournament'
  const positions = positionsOf(s)
  // Beträge: im Cash Game in Dollar (1 Big Blind = 1 $), im Turnier in Big Blinds.
  const amountOf = (chips: number): string => (tournament ? bigBlinds(chips / s.bb) : usd(chips / s.bb))
  const evOf = (chips: number): string => (tournament ? `${signed(chips / s.bb)} Big Blinds` : signedUsd(chips / s.bb))
  const did = kindOf(input.action.type)

  const opps: number[] = []
  for (let j = 0; j < s.seats; j++) if (j !== hero && s.inHand[j] && !s.folded[j]) opps.push(j)
  const dead = [hole[0], hole[1], ...board]
  const models = opps.map((j) => rangeModel(input, j, dead, cache))
  const eq = handVsRanges(hole, models.map((m) => ({ combos: m.combos, weights: m.weights })), board, { seed }).equity
  const st = handStrength(hole, board)
  const pot = potTotal(s)
  const who = opps.length === 1 ? `die geschätzte Range von ${positions[opps[0]]} (${readOf(input, opps[0])})` : `die geschätzten Ranges der ${opps.length} Gegner`
  const base = { context: input.mode }

  // --- Ein Einsatz ist offen: Call oder Fold über Pot Odds und EV [MIT L3] ---
  if (la.callAmount > 0) {
    const call = la.callAmount
    const need = call / (pot + call)
    const evCall = eq * (pot + call) - call
    const good = evCall >= 0
    const close = Math.abs(eq - need) < CLOSE
    const odds = `Du zahlst ${amountOf(call)} für einen Pot von ${amountOf(pot)}: Nötig sind ${pct(need, 1)} Equity, gegen ${who} hast du ${pct(eq, 1)}.`
    const sources: SourceTag[] = ['MIT L3', 'Coach']
    const leak = 'post-callfold' as const

    if (did === 'raise') {
      const value = st.category === 'monster' || (st.category === 'strong' && eq >= 0.65)
      const semi = st.category === 'draw' && s.street !== 'river'
      const rating: Rating = value ? 'green' : semi || good ? 'yellow' : 'red'
      const why = value
        ? `${st.label}: Der Raise holt Value von schlechteren Händen.`
        : semi
          ? `${st.label} mit ${st.outs} Outs: Als Semi-Bluff vertretbar. Du gewinnst, wenn er foldet oder wenn du triffst.`
          : good
            ? `${st.label}: Ein Call reicht. Ein Raise vertreibt die schlechteren Hände und wird nur von besseren bezahlt.`
            : `${st.label}: Für einen Raise fehlen Value und Outs.`
      return { ...base, rating, best: value ? 'Raise' : good ? 'Call' : 'Fold', reason: `${why} ${odds}`, sources, leak }
    }
    if ((did === 'call') === good) {
      return {
        ...base,
        rating: 'green',
        best: good ? 'Call' : 'Fold',
        reason: `${odds} EV des Calls: ${evOf(evCall)}.${close ? ' Das ist knapp, auch die andere Entscheidung wäre vertretbar.' : ''}`,
        sources,
        leak,
      }
    }
    if (close) {
      return { ...base, rating: 'yellow', best: good ? 'Call' : 'Fold', reason: `${odds} Ein Grenzfall: EV des Calls ${evOf(evCall)}.`, sources, leak }
    }
    if (did === 'call' && s.street !== 'river' && st.outs >= 4) {
      // Implied Odds [MIT L3]: Wie viel muss Hero später noch gewinnen, damit der Call aufgeht?
      const winPct = outsExact(st.outs, 52 - dead.length, 1)
      const extra = impliedOddsNeeded(pot - call, call, winPct)
      const behind = Math.min(s.stacks[hero] - call, Math.max(...opps.map((j) => s.stacks[j])))
      // Realistisch ist das nur, wenn höchstens etwa ein weiterer Pot fehlt und so viel noch dahinter liegt [Coach].
      if (extra <= Math.min(behind, pot + call)) {
        return {
          ...base,
          rating: 'yellow',
          best: 'Fold',
          reason: `${odds} Nach Pot Odds ein Fold. Mit Implied Odds vertretbar: Triffst du (${st.outs} Outs), musst du später noch ${amountOf(Math.max(0, extra))} gewinnen. Das ist weniger als ein Pot, und dahinter liegen ${amountOf(behind)}.`,
          sources,
          leak,
        }
      }
    }
    return {
      ...base,
      rating: 'red',
      best: good ? 'Call' : 'Fold',
      reason: `${odds} EV des Calls: ${evOf(evCall)}.`,
      sources,
      leak,
      evLossBb: Math.abs(evCall) / s.bb,
    }
  }

  // --- Kein Einsatz offen: Bet oder Check über Hand-Kategorie, Textur, Range-Vorteil, Fold Equity ---
  const ctx = postCtx(s)
  const headsUp = opps.length === 1
  const bet = did === 'raise'
  const cbetSpot = s.street === 'flop' && ctx.initiative
  const sizeNote = tournament ? 'etwa zwei Drittel Pot' : 'etwa zwei Drittel bis drei Viertel Pot'
  const sources: SourceTag[] = tournament ? ['Coach', 'MIT L5'] : ['Coach']

  // C-Bet-Regime am Flop (Heads-up, mit Initiative): trocken + Range-Vorteil → klein mit der ganzen Range.
  let regimeA = false
  let regimeB = false
  let rangeEq: number | null = null
  if (cbetSpot && headsUp) {
    const mine = rangeModel(input, hero, board, cache, { TAG: 1, LAG: 0, TP: 0, CM: 0, FISH: 0 })
    // Heros Range ist die Chart-Range seiner Linie; weicht die Linie vom Chart ab, gibt es keine Aussage.
    if (mine.matched) {
      rangeEq = rangeVsRange(mine.combos, models[0].combos, board, { weightsA: mine.weights, weightsB: models[0].weights, seed }).equity
      const texture = flopTexture(board).cls
      regimeA = texture === 'dry' && rangeEq >= 0.53
      regimeB = texture === 'wet' || rangeEq <= 0.48
    }
  }

  // Wie reagieren die Gegner auf einen Bet dieser Größe?
  const amount = bet ? (input.action.to ?? 0) - s.streetBet[hero] : Math.round(pot * (regimeA ? 1 / 3 : 2 / 3))
  const responses = models.map((m) =>
    responseTo(m, { street: ctx.street, toCall: amount, pot: pot + amount, facing: amount / pot, initiative: postCtx(s, m.seat).initiative, opponents: opps.length }, board, cache),
  )
  const foldAll = responses.reduce((a, r) => a * r.fold, 1)
  let eqCalled: number | null = null
  if (headsUp && responses[0].cont.some((w) => w > 0)) eqCalled = handVsRange(hole, models[0].combos, board, { weights: responses[0].cont, seed }).equity

  const value = (st.category === 'monster' || st.category === 'strong') && eq >= 0.5
  const leak: LeakId = cbetSpot ? 'post-cbet' : value || st.category === 'medium' || st.category === 'strong' ? 'post-value' : 'post-bluff'

  if (regimeA) {
    return {
      ...base,
      rating: bet ? 'green' : 'yellow',
      best: 'Bet, etwa ein Drittel Pot',
      reason:
        `Trockenes Board und Range-Vorteil (deine Range hat hier ${pct(rangeEq!, 0)} Equity): Bette klein mit deiner ganzen Range, auch mit ${st.label === 'nichts' ? 'Luft' : st.label}.` +
        (bet ? '' : ' Ein Check ist kein Fehler, verschenkt aber den Range-Vorteil.'),
      sources,
      leak,
    }
  }
  if (value) {
    return {
      ...base,
      rating: bet ? 'green' : 'yellow',
      best: `Bet, ${sizeNote}`,
      reason:
        `${st.label}: Bette für Value. Gegen ${who} hast du ${pct(eq, 0)} Equity, und schlechtere Hände zahlen.` +
        (bet ? '' : ' Der Check verschenkt meist Value; als Falle ist er nur gegen sehr aggressive Gegner sinnvoll.'),
      sources,
      leak,
    }
  }
  if (st.category === 'draw' && s.street !== 'river') {
    return {
      ...base,
      rating: 'green',
      best: 'Bet oder Check',
      reason: `${st.label} mit ${st.outs} Outs: Als Semi-Bluff gewinnst du, wenn er foldet oder wenn du triffst; der Check nimmt die nächste Karte gratis. Beides ist vertretbar.`,
      sources: ['MIT L3', ...sources],
      leak,
    }
  }
  if (st.category === 'medium' || st.category === 'strong') {
    const thin = eqCalled !== null && eqCalled > 0.5
    return {
      ...base,
      rating: !bet || thin ? 'green' : 'yellow',
      best: thin ? 'Bet oder Check' : 'Check',
      reason: thin
        ? `${st.label}: Gegen die Hände, mit denen er callt, liegst du mit ${pct(eqCalled!, 0)} vorn, eine dünne Value-Bet lohnt sich. Der Check ist ebenfalls in Ordnung.`
        : `${st.label} hat Showdown Value: Der Check hält den Pot klein.${eqCalled !== null ? ` Bettest du, callen vor allem bessere Hände (gegen seine Call-Range hättest du ${pct(eqCalled, 0)}).` : ' Gegen mehrere Gegner wird eine mittlere Hand selten von schlechteren bezahlt.'}`,
      sources,
      leak,
    }
  }
  // Air: reiner Bluff, lohnt sich nur mit genug Fold Equity [MIT L3].
  const needFold = breakEvenFoldPct(amount, pot)
  const bluffEv = foldAll * pot - (1 - foldAll) * amount
  const folds = `${headsUp ? `${positions[opps[0]]} (${readOf(input, opps[0])}) foldet` : 'Alle Gegner folden'} geschätzt in ${pct(foldAll)} der Fälle`
  if (!bet) {
    return {
      ...base,
      rating: 'green',
      best: foldAll >= needFold && !regimeB ? 'Check oder Bluff' : 'Check',
      reason: `${st.label === 'nichts' ? 'Keine Hand, kein Draw' : st.label}: Der Check gibt nichts auf. Ein Bluff von ${amountOf(amount)} müsste in mehr als ${pct(needFold)} der Fälle durchgehen. ${folds}.`,
      sources: ['MIT L3', ...sources],
      leak,
    }
  }
  // Nasses Board oder kein Range-Vorteil: Nach der C-Bet-Regel wird Luft gecheckt, ein Bluff ist höchstens vertretbar.
  const rating: Rating = foldAll >= needFold ? (regimeB ? 'yellow' : 'green') : foldAll >= needFold - 0.1 && !regimeB ? 'yellow' : 'red'
  return {
    ...base,
    rating,
    best: rating === 'green' ? 'Bluff' : 'Check',
    reason:
      `${regimeB ? 'Dieses Board trifft die Range des Callers: Nach der C-Bet-Regel checkst du hier ohne Hand. ' : ''}` +
      `Reiner Bluff: ${amountOf(amount)} in einen Pot von ${amountOf(pot)} müssen in mehr als ${pct(needFold)} der Fälle durchgehen. ${folds}.${rating === 'red' ? ' Gegen Gegner, die zu viel callen, bluffst du weniger.' : ''}`,
    sources: rating === 'red' ? ['MIT L3', 'MIT L8', ...sources] : ['MIT L3', ...sources],
    leak,
    evLossBb: rating === 'red' ? Math.abs(bluffEv) / s.bb : undefined,
  }
}

/** Bewertet eine Entscheidung von Hero. Läuft im Web Worker (siehe tasks.ts). */
export function evaluateDecision(input: CoachInput): Verdict {
  return input.state.street === 'preflop' ? preflopVerdict(input) : postflopVerdict(input)
}
