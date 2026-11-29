import { describe, expect, it } from 'vitest'
import { legalActions } from './betting'
import { BOT_PROFILES, BOT_TYPES, type BotType } from './bots'
import { botDecide, chartAdvice, legalPolicy, preCtx, preflopPolicy, raiseTo } from './botplay'
import { RFI_CHART, VS_3BET_CHART, VS_OPEN_CHART } from './charts'
import { hudPct } from './hud'
import { ALL_CLASSES, comboCount, parseRange } from './ranges'
import { computeRanking } from './ranking'
import { mulberry32 } from './rng'
import { CASH, HERO, SNG, mixPrior, typeEstimates, winrate } from './table'
import { C, F, R, cashHand, playActions, simulate, stackedDeck } from './testkit'
import { startHand } from './betting'

const ranking = computeRanking()
const MIX: BotType[] = ['TAG', 'LAG', 'TP', 'CM', 'FISH']

/** Handklassen, die der Typ in dieser Situation raist bzw. callt (Wahrscheinlichkeit 1). */
function played(type: BotType, s: ReturnType<typeof cashHand>, kind: 'raise' | 'call'): string[] {
  const ctx = preCtx(s)
  return ALL_CLASSES.filter((cls) => preflopPolicy(type, ctx, cls, ranking, 'cash')[kind] === 1)
}
const sorted = (xs: Iterable<string>): string[] => [...xs].sort()

describe('TAG spielt preflop exakt die Charts [Coach]', () => {
  const folds = { UTG: 0, HJ: 1, CO: 2, BTN: 3, SB: 4 } as const
  for (const pos of ['UTG', 'HJ', 'CO', 'BTN', 'SB'] as const) {
    it(`Open-Raise ${pos}`, () => {
      const { state } = playActions(cashHand({}), new Array(folds[pos]).fill(F))
      expect(preCtx(state).pos).toBe(pos)
      expect(sorted(played('TAG', state, 'raise'))).toEqual(sorted(parseRange(RFI_CHART[pos])))
      expect(played('TAG', state, 'call')).toEqual([])
    })
  }

  it('gegen ein Open: 3-Bet und Call nur am Button oder im Big Blind', () => {
    const threeBet = sorted(parseRange(`${VS_OPEN_CHART.threeBetValue}, ${VS_OPEN_CHART.threeBetBluff}`))
    const btn = playActions(cashHand({}), [R(250), F, F]).state // UTG öffnet, HJ und CO folden
    expect(preCtx(btn).pos).toBe('BTN')
    expect(sorted(played('TAG', btn, 'raise'))).toEqual(threeBet)
    expect(sorted(played('TAG', btn, 'call'))).toEqual(sorted(parseRange(VS_OPEN_CHART.call)))
    const sb = playActions(btn, [F]).state
    expect(preCtx(sb).pos).toBe('SB')
    expect(sorted(played('TAG', sb, 'raise'))).toEqual(threeBet)
    expect(played('TAG', sb, 'call')).toEqual([])
  })

  it('gegen eine 3-Bet: 4-Bet QQ+, AK; Call nur in Position', () => {
    // UTG öffnet, BTN 3-bettet, Blinds folden: UTG ist out of position.
    const oop = playActions(cashHand({}), [R(250), F, F, R(750), F, F]).state
    expect(preCtx(oop)).toMatchObject({ pos: 'UTG', raises: 2, raised: true, level: 2 })
    expect(sorted(played('TAG', oop, 'raise'))).toEqual(sorted(parseRange(VS_3BET_CHART.fourBet)))
    expect(played('TAG', oop, 'call')).toEqual([])
    // CO öffnet, SB 3-bettet, BB foldet: CO hat Position.
    const ip = playActions(cashHand({}), [F, F, R(250), F, R(900), F]).state
    expect(preCtx(ip)).toMatchObject({ pos: 'CO', raises: 2 })
    expect(sorted(played('TAG', ip, 'call'))).toEqual(sorted(parseRange(VS_3BET_CHART.callInPosition)))
  })

  it('kennzeichnet Spots außerhalb der Charts', () => {
    const limped = playActions(cashHand({}), [C, F, F]).state // UTG limpt, BTN ist dran
    const adv = chartAdvice(preCtx(limped), 'A2o')
    expect(adv).toMatchObject({ action: 'raise', label: 'Iso-Raise', inChart: false })
    expect(chartAdvice(preCtx(limped), '72o')).toMatchObject({ action: 'fold', inChart: false })
    const open = playActions(cashHand({}), [F, F, F]).state
    expect(chartAdvice(preCtx(open), 'A2o').inChart).toBe(true)
  })
})

describe('Strategien der Typen', () => {
  it('passive Typen raisen selten, loose Typen limpen viel', () => {
    const utg = cashHand({})
    const share = (type: BotType, kind: 'raise' | 'call'): number => {
      const ctx = preCtx(utg)
      return ALL_CLASSES.reduce((a, cls) => a + comboCount(cls) * preflopPolicy(type, ctx, cls, ranking, 'cash')[kind], 0) / 1326
    }
    expect(share('TP', 'raise')).toBeLessThan(0.07)
    expect(share('CM', 'raise')).toBeLessThan(0.07)
    expect(share('CM', 'call')).toBeGreaterThan(0.4)
    expect(share('FISH', 'call') + share('FISH', 'raise')).toBeGreaterThan(0.65)
    expect(share('LAG', 'raise')).toBeGreaterThan(share('TAG', 'raise'))
    expect(share('LAG', 'call')).toBe(0)
  })

  it('legalPolicy: ohne Raise-Möglichkeit wird gecallt, ein freier Check wird nie gefoldet', () => {
    const la = { canCheck: true, callAmount: 0, canRaise: false, minRaiseTo: 0, maxRaiseTo: 0 }
    expect(legalPolicy({ fold: 0.5, call: 0.2, raise: 0.3 }, la)).toEqual({ fold: 0, call: 1, raise: 0 })
  })

  it('Einsatzgrößen sind immer legal', () => {
    const rng = mulberry32(3)
    for (const type of BOT_TYPES) {
      const s = playActions(cashHand({}), [C, R(400)]).state
      const la = legalActions(s)
      const to = raiseTo(type, s, rng, 'cash')
      expect(to).toBeGreaterThanOrEqual(la.minRaiseTo)
      expect(to).toBeLessThanOrEqual(la.maxRaiseTo)
    }
  })

  it('Turnier bei kleinem M: TAG pusht nach den MIT-Faustregeln oder foldet', () => {
    // 6 Spieler, Blinds 100/200, Ante 25: eine Runde kostet 450. Stack 1.800 → M = 4.
    const deck = stackedDeck({ 1: 'Kh7c', 3: 'AsAh', 4: '7d2c' })
    const s = startHand({ stacks: new Array<number>(6).fill(1800), button: 0, sb: 100, bb: 200, ante: 25, deck })
    expect(preCtx(s).m).toBeCloseTo(4)
    const push = botDecide('TAG', s, ranking, mulberry32(1), 'tournament') // UTG mit AA
    expect(push).toEqual({ type: 'raise', to: legalActions(s).maxRaiseTo })
    const hj = playActions(s, [F]).state // HJ mit 72o
    expect(botDecide('TAG', hj, ranking, mulberry32(1), 'tournament')).toEqual(F)
    // Small Blind gegen Big Blind: bei M = 4 rund 83 % der Hände, K7o gehört dazu.
    const sb = playActions(s, [F, F, F, F]).state
    expect(preCtx(sb).pos).toBe('SB')
    expect(botDecide('TAG', sb, ranking, mulberry32(1), 'tournament').type).toBe('raise')
  })
})

describe('Simulation am Tisch', () => {
  const table = simulate(MIX, 'TAG', 4000, 7, ranking)

  it('Chips bleiben erhalten, jede Hand endet regulär', () => {
    expect(table.played).toHaveLength(4000)
    for (const h of table.played) {
      expect(h.end.result!.net.reduce((a, b) => a + b, 0)).toBe(0)
      expect(h.end.stacks.reduce((a, b) => a + b, 0)).toBe(6 * CASH.stack)
    }
  })

  it('jeder Typ trifft seine Ziel-Frequenzen (VPIP und Raise First In)', () => {
    table.hud.forEach((h, seat) => {
      const type = seat === HERO ? 'TAG' : MIX[seat - 1]
      expect(Math.abs(hudPct(h.vpip) - BOT_PROFILES[type].vpip), `${type} VPIP ${hudPct(h.vpip).toFixed(1)}`).toBeLessThan(3.5)
      expect(Math.abs(hudPct(h.rfi) - BOT_PROFILES[type].rfi), `${type} RFI ${hudPct(h.rfi).toFixed(1)}`).toBeLessThan(4)
    })
  })

  it('das HUD erkennt nach genug Händen jeden Typ', () => {
    const est = typeEstimates(table)
    expect(est[HERO]).toBeNull()
    MIX.forEach((type, i) => {
      const probs = est[i + 1]!
      expect(BOT_TYPES.reduce((a, b) => (probs[b] > probs[a] ? b : a))).toBe(type)
    })
    expect(mixPrior(table.config)).toEqual({ TAG: 0.2, LAG: 0.2, TP: 0.2, CM: 0.2, FISH: 0.2 })
  })

  it('wer nach Chart spielt, schlägt die loosen Typen', () => {
    const net = (seat: number): number => table.played.reduce((a, h) => a + h.end.result!.net[seat], 0)
    expect(winrate(table.played)).toBeGreaterThan(0)
    expect(net(HERO)).toBeGreaterThan(net(1 + MIX.indexOf('CM')))
    expect(net(HERO)).toBeGreaterThan(net(1 + MIX.indexOf('FISH')))
  })

  it('ist über den Seed reproduzierbar', () => {
    const a = simulate(MIX, 'TAG', 40, 99, ranking)
    const b = simulate(MIX, 'TAG', 40, 99, ranking)
    expect(a.played.map((h) => h.end.result!.net)).toEqual(b.played.map((h) => h.end.result!.net))
  })
})

describe('Sit & Go', () => {
  const sng = simulate(MIX, 'TAG', 2000, 11, ranking, 'tournament')

  it('endet mit einer Platzierung für Hero, die Chips bleiben erhalten', () => {
    expect(sng.over).toBe(true)
    const total = sng.hand.stacks.reduce((a, b) => a + b, 0)
    expect(total).toBe(6 * SNG.stack)
    const place = sng.places[HERO]
    expect(place).not.toBeNull()
    expect(place!).toBeGreaterThanOrEqual(1)
    expect(place!).toBeLessThanOrEqual(6)
    const taken = sng.places.filter((p): p is number => p !== null)
    expect(new Set(taken).size).toBe(taken.length)
  })

  it('die Blinds steigen alle sechs Hände', () => {
    expect(sng.played[0].start.bb).toBe(SNG.levels[0].bb)
    if (sng.played.length > SNG.handsPerLevel) expect(sng.played[SNG.handsPerLevel].start.bb).toBe(SNG.levels[1].bb)
  })
})
