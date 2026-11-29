import { describe, expect, it } from 'vitest'
import { type Action, type HandState, legalActions, startHand } from './betting'
import { BOT_TYPES, type BotType } from './bots'
import { parseCards } from './cards'
import { type Verdict, evaluateDecision } from './coach'
import { allCombos, handVsRange, handVsRanges, rangeVsRange } from './equity'
import { classCombos } from './ranges'
import { computeRanking } from './ranking'
import type { Step } from './table'
import type { Context } from './tags'
import { B, C, F, R, X, cashHand, playActions, stackedDeck } from './testkit'

const ranking = computeRanking()
const oneHot = (t: BotType) => Object.fromEntries(BOT_TYPES.map((b) => [b, b === t ? 1 : 0])) as Record<BotType, number>
type Spot = { state: HandState; steps: Step[] }

/** Urteil des Coachs; alle Gegner gelten als `villain`. */
function judge(at: Spot, action: Action, villain: BotType = 'TAG', mode: Context = 'cash'): Verdict {
  const hero = at.state.toAct
  return evaluateDecision({
    steps: at.steps,
    state: at.state,
    action,
    types: Array.from({ length: 6 }, (_, i) => (i === hero ? null : oneHot(villain))),
    ranking,
    mode,
  })
}
const rating = (at: Spot, action: Action, villain?: BotType, mode?: Context): string => judge(at, action, villain, mode).rating

describe('Coach preflop: Lookup gegen die Charts [Coach]', () => {
  const utg = (hand: string): Spot => ({ state: cashHand({ 3: hand }), steps: [] })

  it('Chart-Aktion ist grün, die falsche rot', () => {
    expect(judge(utg('AsAh'), R(250))).toMatchObject({ rating: 'green', best: 'Open-Raise auf 2,50 $', sources: ['Coach'], context: 'cash', leak: 'pre-open' })
    expect(rating(utg('AsAh'), F)).toBe('red')
    expect(rating(utg('7s2h'), F)).toBe('green')
    expect(rating(utg('7s2h'), R(250))).toBe('red')
  })

  it('Grenzhände sind gelb, in beide Richtungen', () => {
    expect(rating(utg('Ks9s'), R(250))).toBe('green')
    expect(rating(utg('Ks9s'), F)).toBe('yellow')
    expect(rating(utg('Ks8s'), R(250))).toBe('yellow')
    expect(rating(utg('Ks8s'), F)).toBe('green')
  })

  it('gegen ein Open und gegen eine 3-Bet', () => {
    const vsOpen = (hand: string): Spot => playActions(cashHand({ 0: hand }), [R(250), F, F]) // UTG öffnet, Hero am Button
    expect(judge(vsOpen('JsJh'), C)).toMatchObject({ rating: 'green', leak: 'pre-defend' })
    expect(rating(vsOpen('JsJh'), R(750))).toBe('red')
    expect(judge(vsOpen('As5s'), R(750))).toMatchObject({ rating: 'green', best: '3-Bet' })
    expect(rating(vsOpen('KsTh'), C)).toBe('red')
    const vs3bet = (hand: string): Spot => playActions(cashHand({ 5: hand }), [F, F, R(250), F, R(900), F]) // Hero öffnet im CO, SB 3-bettet
    expect(judge(vs3bet('JsJh'), C)).toMatchObject({ rating: 'green', leak: 'pre-3bet' })
    expect(judge(vs3bet('QsQh'), R(2100))).toMatchObject({ rating: 'green', best: '4-Bet' })
    expect(rating(vs3bet('9s8s'), C)).toBe('red')
  })

  it('außerhalb der Charts: nächstliegende Regel, plausible Abweichungen sind gelb', () => {
    const limped = (hand: string): Spot => playActions(cashHand({ 0: hand }), [C, F, F]) // UTG limpt, Hero am Button
    const iso = judge(limped('As2h'), R(350))
    expect(iso.rating).toBe('green')
    expect(iso.best).toContain('Iso-Raise')
    expect(iso.reason).toContain('Chart kennt den Spot nicht')
    expect(rating(limped('As2h'), F)).toBe('yellow')
    expect(rating(limped('7s2h'), R(350))).toBe('red')
    const free = (hand: string): Spot => playActions(cashHand({ 2: hand }), [C, F, F, F, C]) // Big Blind hat die freie Option
    expect(rating(free('7s2h'), X)).toBe('green')
    expect(rating(free('7s2h'), F)).toBe('red')
  })
})

describe('Coach postflop: Call oder Fold über Pot Odds und EV [MIT L3]', () => {
  const pre = [R(250), F, F, F, F, C] // UTG öffnet, Hero callt im Big Blind
  it('Luft gegen eine Pot-Bet ist ein Fold', () => {
    const at = playActions(cashHand({ 2: '7s6s' }, 'AdKc2h9c3d'), [...pre, X, B(550)])
    const fold = judge(at, F)
    expect(fold).toMatchObject({ rating: 'green', best: 'Fold', leak: 'post-callfold' })
    expect(fold.sources).toContain('MIT L3')
    expect(fold.reason).toContain('33,3 %')
    const call = judge(at, C)
    expect(call.rating).toBe('red')
    expect(call.evLossBb).toBeGreaterThan(3)
  })

  it('Nut Flush Draw gegen eine kleine Bet ist ein Call', () => {
    const at = playActions(cashHand({ 2: 'As5s' }, 'Ks7s2d9c3d'), [...pre, X, B(180)])
    expect(rating(at, C)).toBe('green')
    expect(judge(at, F)).toMatchObject({ rating: 'red', best: 'Call' })
    expect(rating(at, R(600))).toBe('yellow') // Semi-Bluff
  })

  it('Gutshot gegen eine Pot-Bet: Fold, die Implied Odds reichen nicht', () => {
    const at = playActions(cashHand({ 2: 'JsTs' }, 'Kd9c2h4c3d'), [...pre, X, B(550)])
    expect(rating(at, F)).toBe('green')
    expect(rating(at, C)).toBe('red')
  })

  it('Top Pair gegen zwei Drittel Pot: Call, Raise für Value ist auch gut', () => {
    const at = playActions(cashHand({ 2: 'KsQs' }, 'Kd9c2h4c3d'), [...pre, X, B(360)])
    expect(rating(at, C)).toBe('green')
    expect(rating(at, F)).toBe('red')
    expect(rating(at, R(1100))).toBe('green')
  })
})

describe('Coach postflop: Bet oder Check [Coach]', () => {
  const pre = [R(250), F, F, F, F, C]
  const cbet = (hand: string, board: string): Spot => playActions(cashHand({ 3: hand }, board), [...pre, X]) // Hero öffnet UTG, BB callt und checkt

  it('trockenes Board mit Range-Vorteil: klein betten mit der ganzen Range', () => {
    const bet = judge(cbet('QsJs', 'Kd7c2h9c3d'), B(180))
    expect(bet).toMatchObject({ rating: 'green', leak: 'post-cbet' })
    expect(bet.best).toContain('ein Drittel Pot')
    expect(rating(cbet('QsJs', 'Kd7c2h9c3d'), X)).toBe('yellow')
  })

  it('nasses Board: Value und Draws betten, Luft checken', () => {
    expect(rating(cbet('AsKs', '9h8h7c2c3d'), X)).toBe('green')
    expect(rating(cbet('AsKs', '9h8h7c2c3d'), B(410))).not.toBe('green')
    expect(rating(cbet('9s9d', '9h8h7c2c3d'), B(410))).toBe('green')
    expect(rating(cbet('9s9d', '9h8h7c2c3d'), X)).toBe('yellow')
    expect(rating(cbet('AhKh', 'Th8h3c2c3d'), B(410))).toBe('green')
    expect(rating(cbet('AhKh', 'Th8h3c2c3d'), X)).toBe('green')
  })

  // River, alles gecheckt: Hero am Button gegen den Big Blind.
  const river = (hand: string): Spot => playActions(cashHand({ 0: hand }, 'AsKd2c9c3d'), [F, F, F, R(250), F, C, X, X, X, X, X])

  it('Bluffs brauchen Fold Equity: gegen die Calling Machine rot, gegen Tight-Passive grün', () => {
    const vsStation = judge(river('7h6h'), B(370), 'CM')
    expect(vsStation.rating).toBe('red')
    expect(vsStation.evLossBb).toBeGreaterThan(0)
    expect(vsStation.sources).toEqual(expect.arrayContaining(['MIT L3', 'MIT L8']))
    expect(rating(river('7h6h'), B(370), 'TP')).toBe('green')
    for (const t of BOT_TYPES) expect(rating(river('7h6h'), X, t)).toBe('green')
  })

  it('starke Hände betten für Value, mittlere checken, außer der Gegner callt zu viel', () => {
    expect(judge(river('AhAd'), B(370))).toMatchObject({ rating: 'green', leak: 'post-value' })
    expect(rating(river('AhAd'), X)).toBe('yellow')
    expect(rating(river('KhJh'), X, 'TP')).toBe('green')
    expect(rating(river('KhJh'), B(370), 'TP')).toBe('yellow')
    expect(rating(river('KhJh'), B(370), 'CM')).toBe('green')
  })
})

describe('Coach im Turnier: Push oder Fold [MIT L4, L5]', () => {
  // 6 Spieler, 100/200, Ante 25, alle mit 1.800 Chips: M = 4.
  const sng = (holes: Record<number, string>): HandState =>
    startHand({ stacks: new Array<number>(6).fill(1800), button: 0, sb: 100, bb: 200, ante: 25, deck: stackedDeck(holes) })
  const allIn = (s: HandState): Action => ({ type: 'raise', to: legalActions(s).maxRaiseTo })

  it('Small Blind gegen Big Blind: weit pushen, Limp ist höchstens gelb', () => {
    const sb = (hand: string): Spot => playActions(sng({ 1: hand }), [F, F, F, F])
    const push = judge(sb('Kh7c'), allIn(sb('Kh7c').state), 'TAG', 'tournament')
    expect(push).toMatchObject({ rating: 'green', best: 'All-in', context: 'tournament', leak: 'push-fold' })
    expect(push.sources).toContain('MIT L4')
    expect(push.reason).toContain('Steal-Phase')
    expect(rating(sb('Kh7c'), F, 'TAG', 'tournament')).toBe('red')
    expect(rating(sb('Kh7c'), C, 'TAG', 'tournament')).toBe('yellow')
    expect(rating(sb('7d2c'), F, 'TAG', 'tournament')).toBe('green')
    expect(rating(sb('7d2c'), allIn(sb('7d2c').state), 'TAG', 'tournament')).toBe('red')
  })

  it('Top 10 % werden bei M < 10 immer gepusht', () => {
    const utg: Spot = { state: sng({ 3: 'AsTs' }), steps: [] }
    expect(rating(utg, allIn(utg.state), 'TAG', 'tournament')).toBe('green')
    expect(rating(utg, F, 'TAG', 'tournament')).toBe('red')
    expect(rating(utg, R(600), 'TAG', 'tournament')).toBe('yellow')
  })

  it('Call gegen einen Push über Equity gegen die geschätzte Push-Range', () => {
    const vsPush = (hand: string): Spot => {
      const start = sng({ 2: hand })
      return playActions(start, [F, F, F, allIn(playActions(start, [F, F, F]).state), F]) // BTN pusht, SB foldet
    }
    expect(judge(vsPush('AsAh'), C, 'TAG', 'tournament')).toMatchObject({ rating: 'green', best: 'Call' })
    expect(rating(vsPush('AsAh'), F, 'TAG', 'tournament')).toBe('red')
    expect(rating(vsPush('7d2c'), F, 'TAG', 'tournament')).toBe('green')
    expect(rating(vsPush('7d2c'), C, 'TAG', 'tournament')).toBe('red')
  })
})

describe('Equity gegen mehrere und gewichtete Ranges', () => {
  const [as, ah] = parseCards('AsAh')
  const hero = [as, ah] as const

  it('ein Gegner: identisch mit handVsRange', () => {
    const kk = classCombos('KK')
    expect(handVsRanges(hero, [{ combos: kk }], []).equity).toBe(handVsRange(hero, kk, []).equity)
  })

  it('AA gegen zwei Zufallshände gewinnt rund 73 %', () => {
    const any = allCombos([as, ah])
    const eq = handVsRanges(hero, [{ combos: any }, { combos: any }], [], { iterations: 60_000, seed: 5 }).equity
    expect(eq).toBeGreaterThan(0.715)
    expect(eq).toBeLessThan(0.75)
  })

  it('Gewichte zählen: Gewicht 0 nimmt eine Hand aus der Range', () => {
    const combos = [...classCombos('KK'), ...classCombos('72o')]
    const weights = combos.map((_, i) => (i < 6 ? 1 : 0))
    const vsKings = handVsRange(hero, classCombos('KK'), [], { seed: 3 }).equity
    expect(handVsRange(hero, combos, [], { weights, seed: 3 }).equity).toBeCloseTo(vsKings, 5)
    // Gegen KK und QQ zugleich ist es enger als gegen KK allein.
    const multi = handVsRanges(hero, [{ combos, weights }, { combos: classCombos('QQ') }], [], { seed: 3 }).equity
    expect(multi).toBeLessThan(vsKings)
    expect(multi).toBeGreaterThan(0.6)
    // Halten beide Gegner Könige, sind deren Outs weg (Card Removal): Asse gewinnen fast immer.
    expect(handVsRanges(hero, [{ combos, weights }, { combos, weights }], [], { seed: 3 }).equity).toBeGreaterThan(0.93)
    const weighted = rangeVsRange([hero], combos, [], { weightsB: weights, iterations: 40_000, seed: 3 }).equity
    expect(weighted).toBeCloseTo(vsKings, 1)
  })
})
