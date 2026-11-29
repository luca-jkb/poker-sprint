import { describe, expect, it } from 'vitest'
import { bigBlinds, lossUsd, signedUsd, usd } from './format'

describe('Beträge', () => {
  it('Dollar: ganze Beträge ohne Nachkommastellen, sonst auf den Cent', () => {
    expect(usd(12)).toBe('12 $')
    expect(usd(2.5)).toBe('2,50 $')
    expect(usd(0.5)).toBe('0,50 $')
    expect(usd(99.5)).toBe('99,50 $')
    expect(usd(1234.5)).toBe('1.234,50 $')
    expect(usd(4.357)).toBe('4,36 $')
    expect(usd(-3)).toBe('−3 $')
  })

  it('Gewinn und Verlust tragen ein Vorzeichen; eine gerundete Null ist nicht negativ', () => {
    expect(signedUsd(1.2)).toBe('+1,20 $')
    expect(signedUsd(-0.35)).toBe('−0,35 $')
    expect(signedUsd(20)).toBe('+20 $')
    expect(signedUsd(-0.004)).toBe('+0 $')
    expect(lossUsd(1.8)).toBe('−1,80 $')
    expect(lossUsd(-7.04)).toBe('−7,04 $')
  })

  it('Turnier: Big Blinds ausgeschrieben, mit Einzahl', () => {
    expect(bigBlinds(1)).toBe('1 Big Blind')
    expect(bigBlinds(3)).toBe('3 Big Blinds')
    expect(bigBlinds(2.5)).toBe('2,5 Big Blinds')
    expect(bigBlinds(1.84)).toBe('1,8 Big Blinds')
  })
})
