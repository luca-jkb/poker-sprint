import { describe, expect, it } from 'vitest'
import { BOT_PROFILES, likelyType, typePosterior } from './bots'
import { pushEv } from './math'
import { parseRange, rangePercent } from './ranges'
import {
  BROADWAY_RANGE, TOP_10, bbCallMultiplier, bbCallPct, callRangeMultiplier, headsUpPushPct, mZone, pushAmounts, pushRule,
  requiredEquityVsPush, sbPushPct, startingPot,
} from './tournament'

describe('[MIT L5] M-Zonen', () => {
  it.each([
    [0.8, 'dead'], [1.99, 'dead'], [2, 'steal'], [7.9, 'steal'], [8, 'resteal'], [11.9, 'resteal'],
    [12, 'value'], [29, 'value'], [30, 'setmining'], [80, 'setmining'],
  ])('M = %f → %s', (m, zone) => {
    expect(mZone(m).id).toBe(zone)
  })
})

describe('[MIT L4] Push-Faustregeln', () => {
  it('SB gegen BB: 100 % bei M = 1, 50 % bei M = 10, nie darunter', () => {
    expect(sbPushPct(0.5)).toBe(100)
    expect(sbPushPct(1)).toBe(100)
    expect(sbPushPct(5.5)).toBeCloseTo(75, 9)
    expect(sbPushPct(10)).toBe(50)
    expect(sbPushPct(25)).toBe(50)
  })

  it('Heads-up: M 1 → 100 %, M 5 → 75 %, M 10 → 50 %', () => {
    expect(headsUpPushPct(1)).toBe(100)
    expect(headsUpPushPct(5)).toBeCloseTo(75, 9)
    expect(headsUpPushPct(10)).toBe(50)
    expect(headsUpPushPct(3)).toBeCloseTo(87.5, 9)
  })

  it('Open-Push: Top 10 % bei M < 10, Broadway aus Late Position bei M < 5, sehr weit bei M < 1', () => {
    expect(pushRule(7, 'UTG')).toMatchObject({ pct: 10, range: TOP_10 })
    expect(pushRule(7, 'BTN')).toMatchObject({ pct: 10, range: TOP_10 })
    expect(pushRule(4, 'BTN')).toMatchObject({ pct: 30, range: BROADWAY_RANGE })
    expect(pushRule(4, 'CO')).toMatchObject({ pct: 30 })
    expect(pushRule(4, 'UTG')).toMatchObject({ pct: 10 })
    expect(pushRule(0.8, 'UTG')).toMatchObject({ pct: 100 })
    expect(pushRule(12, 'BTN').pct).toBe(0)
    expect(pushRule(6, 'SB').pct).toBeCloseTo(sbPushPct(6), 9)
  })

  it('die Merk-Ranges der Regeln: exakt 9,35 % und 27,60 %', () => {
    expect(rangePercent(parseRange(TOP_10))).toBeCloseTo(9.35, 2)
    expect(rangePercent(parseRange(BROADWAY_RANGE))).toBeCloseTo(27.6, 2)
  })
})

describe('[MIT L4] Calls gegen einen Push', () => {
  it('BB-Call: Multiplikatoren M 1: 10×, M 2: 2×, M 4: 1×, M 6: 2/3×, M 9: 1/2×; höchstens 100 %', () => {
    expect([1, 2, 4, 6, 9].map((m) => bbCallMultiplier(m).mult)).toEqual([10, 2, 1, 2 / 3, 1 / 2])
    expect(bbCallPct(60, 4)).toBe(60)
    expect(bbCallPct(60, 6)).toBeCloseTo(40, 9)
    expect(bbCallPct(60, 9)).toBe(30)
    expect(bbCallPct(60, 2)).toBe(100)
    expect(bbCallPct(30, 1)).toBe(100)
    expect(bbCallMultiplier(5.2).m).toBe(6) // nächstgelegene Tabellenzeile
  })

  it('andere Positionen: 50 % + 5 % je Spieler dahinter; Multiplikatoren 100/55/30/20/10/5 %', () => {
    expect([0, 1, 2, 3, 4, 5].map(requiredEquityVsPush)).toEqual([0.5, 0.55, 0.6, 0.65, 0.7, 0.75])
    expect([0, 1, 2, 3, 4, 5].map(callRangeMultiplier)).toEqual([1, 0.55, 0.3, 0.2, 0.1, 0.05])
  })
})

describe('[MIT L4] Push-EV: Beträge wie in Scenario A', () => {
  // Heads-up, Blinds 125/250, Ante 25. Hero (SB) pusht effektiv 1.100, BB callt mit 27,6 %.
  const spot = { stack: 1100, sb: 125, bb: 250, ante: 25, players: 2, heroPosted: 150, callerPosted: 275 }

  it('Pot 425, WinAmt 1.250, LoseAmt 950', () => {
    expect(startingPot(spot)).toBe(425)
    expect(pushAmounts(spot)).toEqual({ pot: 425, winAmt: 1250, loseAmt: 950 })
  })

  it('EV(Push) ≈ 253,5', () => {
    const a = pushAmounts(spot)
    expect(pushEv(0.276, a.pot, 0.3426, a.winAmt, a.loseAmt)).toBeCloseTo(253.5, 0)
  })
})

describe('Spielertypen aus Stats', () => {
  it('großes Sample: eindeutige Zuordnung', () => {
    for (const [type, b] of Object.entries(BOT_PROFILES)) {
      const n = 600
      const obs = { vpip: { count: Math.round((b.vpip / 100) * n), opportunities: n }, rfi: { count: Math.round((b.rfi / 100) * 200), opportunities: 200 } }
      const best = likelyType(obs)
      expect(best.type).toBe(type)
      expect(best.probability).toBeGreaterThan(0.95)
    }
  })

  it('kleines Sample: keine sichere Aussage', () => {
    const best = likelyType({ vpip: { count: 3, opportunities: 10 }, rfi: { count: 1, opportunities: 4 } })
    expect(best.probability).toBeLessThan(0.7)
    const post = typePosterior({ vpip: { count: 0, opportunities: 0 }, rfi: { count: 0, opportunities: 0 } })
    for (const p of Object.values(post)) expect(p).toBeCloseTo(0.2, 9)
  })
})
