import { describe, expect, it } from 'vitest'
import { parseCards } from './cards'
import { handVsRange } from './equity'
import { icm } from './icm'
import {
  bluffShare, bluffToValue, breakEvenFoldPct, ev, impliedOddsNeeded, kelly, mRatio, mdf,
  outsExact, outsRule, potOdds, pushEv, semiBluffEv, semiBluffExactFoldPct, semiBluffRuleFoldPct,
} from './math'
import { parseRange, rangeCombos, rangePercent } from './ranges'
import { equilibrium, roseColin } from './toygames'

/**
 * Golden Tests: Rechenbeispiele aus den MIT-15.S50-Folien.
 * Müssen grün sein, bevor UI darauf aufbaut.
 */
describe('[MIT L3] Mathematik & EV', () => {
  it('Pot Odds: Pot 380, All-in 370 → 370 / 1.120 ≈ 33 %', () => {
    expect(380 + 370 + 370).toBe(1120)
    expect(potOdds(380, 370)).toBeCloseTo(370 / 1120, 12)
    expect(Math.round(potOdds(380, 370) * 100)).toBe(33)
  })

  it('EV: 32 % × 470 − 68 % × 150 ≈ 48,4', () => {
    expect(ev(0.32, 470, 150)).toBeCloseTo(48.4, 6)
  })

  it('Implied Odds: Bet 100 in Pot 375, Win% 10 % → 425 zusätzlich nötig', () => {
    expect(impliedOddsNeeded(375, 100, 0.1)).toBeCloseTo(425, 6)
  })

  it('Fold Equity: Bluff 150 in Pot 350 → 30 % Folds nötig', () => {
    expect(breakEvenFoldPct(150, 350)).toBeCloseTo(0.3, 12)
  })

  it('Semi-Bluff-Wert (Folie): 20 % Folds, Pot 775, Win% 16 %, Win 1.225, Lose 450 → ≈ 9,4', () => {
    expect(semiBluffEv(0.2, 775, 0.16, 1225, 450)).toBeCloseTo(9.4, 1)
    // Break-even derselben Formel liegt bei 19 % Folds, die Faustregel (13 %) ist hier optimistisch.
    expect(semiBluffExactFoldPct(775, 0.16, 1225, 450)).toBeCloseTo(182 / 957, 12)
  })

  it('Semi-Bluff-Faustregel: Bet 450, Pot 775, Win% 16 % → ≈ 13 %', () => {
    expect(semiBluffRuleFoldPct(450, 775, 0.16)).toBeCloseTo(0.1273, 3)
    expect(Math.round(semiBluffRuleFoldPct(450, 775, 0.16) * 100)).toBe(13)
  })
})

describe('[MIT L4] Preflop-Analyse', () => {
  const callRange = parseRange('22+, A2+, KQ, KJ, KT, QJ, QT, JT')

  it('Push-EV: Pot 425, Call% 27,6 %, Win% 34,26 %, Win 1.250, Lose 950 → ≈ 253,5', () => {
    expect(pushEv(0.276, 425, 0.3426, 1250, 950)).toBeCloseTo(253.5, 0)
    expect(Math.abs(pushEv(0.276, 425, 0.3426, 1250, 950) - 253.5)).toBeLessThan(0.1)
  })

  it('Range-%: 22+, A2+, KQ, KJ, KT, QJ, QT, JT (suited + offsuit) = 27,60 %', () => {
    expect(rangePercent(callRange)).toBeCloseTo(27.6, 2)
  })

  it('Equity: 9♠6♥ gegen diese Range ≈ 34,26 % (±1 %)', () => {
    const [a, b] = parseCards('9♠ 6♥')
    const res = handVsRange([a, b], rangeCombos(callRange), [], { iterations: 200_000, seed: 2015 })
    expect(res.exact).toBe(false)
    expect(Math.abs(res.equity * 100 - 34.26)).toBeLessThan(1)
  })

  it.each([
    ['TT+, AQ+', 4.68],
    ['55+, AT+', 9.35],
    ['22+, A2+, KQ', 21.57],
    ['22+, A2+, Broadway', 27.6],
  ])('Merk-Range %s = %f %% (exakt per Combo-Zählung)', (text, pct) => {
    expect(rangePercent(parseRange(text))).toBeCloseTo(pct, 2)
  })
})

describe('[MIT L5] ICM (Malmuth-Harville)', () => {
  it('4 × 2.500 Chips, Payouts 1.000/600/400/0 → je 500', () => {
    for (const v of icm([2500, 2500, 2500, 2500], [1000, 600, 400, 0])) expect(v).toBeCloseTo(500, 9)
  })

  it('Stacks 5.000/2.500/2.500, Payouts 1.000/600/400 → ≈ 766,67 / 616,67 / 616,67', () => {
    const v = icm([5000, 2500, 2500], [1000, 600, 400])
    expect(v[0]).toBeCloseTo(766.67, 2)
    expect(v[1]).toBeCloseTo(616.67, 2)
    expect(v[2]).toBeCloseTo(616.67, 2)
    // Folie rundet ab: 766 / 616
    expect(Math.floor(v[0])).toBe(766)
    expect(Math.floor(v[1])).toBe(616)
  })
})

describe('[MIT L8] Indifferenz-Mathe', () => {
  it('Call-Frequenz bei Bet 1,5× Pot = 40 %', () => {
    expect(mdf(1.5)).toBeCloseTo(0.4, 12)
  })

  it('Bluff:Value = S / (1 + S) und Bluff-Anteil = S / (1 + 2S) sind konsistent', () => {
    for (const S of [0.33, 0.5, 0.75, 1, 1.5, 2]) {
      const ratio = bluffToValue(S)
      expect(bluffShare(S)).toBeCloseTo(ratio / (1 + ratio), 12)
      expect(mdf(S)).toBeCloseTo(1 - breakEvenFoldPct(S, 1), 12)
    }
  })
})

describe('[MIT L7] Rose & Colin', () => {
  it('Pot-Size-Bet: Bluff:Value 1:2, Call-Frequenz 50 %', () => {
    const g = roseColin(1, 1)
    const eq = equilibrium(g)
    expect(bluffToValue(1)).toBeCloseTo(0.5, 12)
    expect(eq.call[0]).toBeCloseTo(0.5, 12)
    const value = g.joint[0][0] * eq.bet[0]
    const bluffs = g.joint[1][0] * eq.bet[1]
    expect(bluffs / value).toBeCloseTo(0.5, 12) // 1 Bluff auf 2 Value-Bets
  })
})

describe('Weitere Formeln (Plausibilität)', () => {
  it('Pot Odds: halber Pot → 25 %, Pot-Size → 33,3 %', () => {
    expect(potOdds(100, 50)).toBeCloseTo(0.25, 12)
    expect(potOdds(100, 100)).toBeCloseTo(1 / 3, 12)
  })

  it('Outs: 2er-/4er-Regel gegen exakt (Flush Draw, 9 Outs)', () => {
    expect(outsRule(9, 1)).toBeCloseTo(0.18, 12)
    expect(outsRule(9, 2)).toBeCloseTo(0.36, 12)
    expect(outsExact(9, 46, 1)).toBeCloseTo(9 / 46, 12) // Turn → River
    expect(outsExact(9, 47, 2)).toBeCloseTo(0.3497, 3) // Flop → River
  })

  it('Semi-Bluff: exakte Fold% macht den EV zu null', () => {
    const f = semiBluffExactFoldPct(775, 0.16, 775 + 450, 450)
    expect(semiBluffEv(f, 775, 0.16, 775 + 450, 450)).toBeCloseTo(0, 9)
  })

  it('[MIT L1] M-Ratio = Stack / (SB + BB + Antes)', () => {
    expect(mRatio(3000, 100, 200, 0)).toBeCloseTo(10, 12)
    expect(mRatio(3000, 100, 200, 9 * 25)).toBeCloseTo(3000 / 525, 12)
  })

  it('[MIT L5] Kelly: 60 % Gewinnchance → 20 % riskieren', () => {
    expect(kelly(0.6)).toBeCloseTo(0.2, 12)
  })
})
