import { describe, expect, it } from 'vitest'
import { parseCards } from './cards'
import {
  ALL_CLASSES, TOTAL_COMBOS, classAt, classCombos, classOf, comboCount, countCombos,
  formatRange, parseRange, rangeCombos, rangePercent,
} from './ranges'

const sorted = (s: Iterable<string>): string[] => [...s].sort()

describe('Handklassen und Combo-Zählung', () => {
  it('169 Klassen, zusammen 1.326 Combos', () => {
    expect(ALL_CLASSES).toHaveLength(169)
    expect(new Set(ALL_CLASSES).size).toBe(169)
    expect(countCombos(ALL_CLASSES)).toBe(TOTAL_COMBOS)
  })

  it('Paar 6, suited 4, offsuit 12', () => {
    expect(comboCount('QQ')).toBe(6)
    expect(comboCount('AKs')).toBe(4)
    expect(comboCount('AKo')).toBe(12)
    expect(classCombos('QQ')).toHaveLength(6)
    expect(classCombos('AKs')).toHaveLength(4)
    expect(classCombos('AKo')).toHaveLength(12)
  })

  it('classCombos liefert genau die Combos der Klasse, ohne Duplikate', () => {
    for (const cls of ALL_CLASSES) {
      const combos = classCombos(cls)
      expect(new Set(combos.map((c) => [...c].sort().join('-'))).size).toBe(comboCount(cls))
      for (const [a, b] of combos) expect(classOf(a, b)).toBe(cls)
    }
  })

  it('Grid: Diagonale = Paare, darüber suited, darunter offsuit', () => {
    expect(classAt(0, 0)).toBe('AA')
    expect(classAt(0, 1)).toBe('AKs')
    expect(classAt(1, 0)).toBe('AKo')
    expect(classAt(12, 12)).toBe('22')
    expect(classAt(3, 4)).toBe('JTs')
  })

  it('classOf erkennt Klasse unabhängig von der Kartenreihenfolge', () => {
    const [a, b] = parseCards('9s 6h')
    expect(classOf(a, b)).toBe('96o')
    expect(classOf(b, a)).toBe('96o')
    const [c, d] = parseCards('Td Ad')
    expect(classOf(c, d)).toBe('ATs')
    const [e, f] = parseCards('7c 7s')
    expect(classOf(e, f)).toBe('77')
  })
})

describe('Range-Parser', () => {
  it('Paare: einzeln, Plus, Bereich', () => {
    expect(sorted(parseRange('QQ'))).toEqual(['QQ'])
    expect(sorted(parseRange('QQ+'))).toEqual(['AA', 'KK', 'QQ'])
    expect(sorted(parseRange('22-55'))).toEqual(['22', '33', '44', '55'])
    expect(countCombos(parseRange('22\u2013JJ'))).toBe(60) // Halbgeviertstrich wie im Chart
    expect(countCombos(parseRange('22+'))).toBe(78)
  })

  it('suited / offsuit / ohne Suffix', () => {
    expect(sorted(parseRange('AKs'))).toEqual(['AKs'])
    expect(sorted(parseRange('AKo'))).toEqual(['AKo'])
    expect(sorted(parseRange('AK'))).toEqual(['AKo', 'AKs'])
    expect(sorted(parseRange('ka'))).toEqual(['AKo', 'AKs'])
  })

  it('"+" hebt den Kicker bis unter die hohe Karte', () => {
    expect(sorted(parseRange('K9s+'))).toEqual(['K9s', 'KJs', 'KQs', 'KTs'])
    expect(sorted(parseRange('T8s+'))).toEqual(['T8s', 'T9s'])
    expect(sorted(parseRange('AJo+'))).toEqual(['AJo', 'AKo', 'AQo'])
    expect(countCombos(parseRange('A2s+'))).toBe(48)
    expect(countCombos(parseRange('A2+'))).toBe(192)
    expect(sorted(parseRange('54s'))).toEqual(['54s'])
  })

  it('Bereich mit gleicher hoher Karte', () => {
    expect(sorted(parseRange('A2s-A5s'))).toEqual(['A2s', 'A3s', 'A4s', 'A5s'])
  })

  it('Broadway = beide Karten Zehn oder höher', () => {
    const b = parseRange('Broadway')
    expect(b.has('KQo')).toBe(true)
    expect(b.has('JTs')).toBe(true)
    expect(b.has('TT')).toBe(true)
    expect(b.has('T9s')).toBe(false)
    expect(countCombos(b)).toBe(5 * 6 + 10 * 16)
  })

  it('Listen, Leerzeichen und Überschneidungen', () => {
    expect(countCombos(parseRange(' TT+ ,  AQ+ , AKs '))).toBe(62)
  })

  it('wirft bei ungültigen Tokens', () => {
    expect(() => parseRange('XY')).toThrow()
    expect(() => parseRange('AAs')).toThrow()
    expect(() => parseRange('A5s-K9s')).toThrow()
    expect(() => parseRange('A')).toThrow()
  })

  it('rangePercent zählt Combos, nicht Klassen', () => {
    expect(rangePercent(parseRange('AA'))).toBeCloseTo((6 / 1326) * 100, 10)
    expect(rangePercent(ALL_CLASSES)).toBeCloseTo(100, 10)
  })
})

describe('Card Removal', () => {
  it('rangeCombos entfernt Combos mit toten Karten', () => {
    const range = parseRange('AA, AKs')
    expect(rangeCombos(range)).toHaveLength(10)
    const dead = parseCards('As Kd')
    // AA: 3 statt 6 Combos; AKs: A♠K♠ und A♦K♦ fallen weg
    expect(rangeCombos(range, dead)).toHaveLength(3 + 2)
  })
})

describe('formatRange', () => {
  it.each([
    '55+, A2s+, K9s+, QTs+, JTs, T9s, 98s, AJo+, KQo',
    '22+, A2s+, K2s+, Q5s+, J7s+, T7s+, 96s+, 86s+, 75s+, 64s+, 54s, A2o+, K8o+, Q9o+, J9o+, T9o, 98o',
    'QQ+, AKs, AKo',
    '22-JJ, AJs, AQs, AQo, KQs',
    'A2s-A5s, 77',
  ])('Roundtrip: %s', (text) => {
    const range = parseRange(text)
    expect(sorted(parseRange(formatRange(range)))).toEqual(sorted(range))
  })

  it('schreibt kompakt', () => {
    expect(formatRange(parseRange('AA, KK, QQ, AKs, AQs, AJs'))).toBe('QQ+, AJs+')
    expect(formatRange(parseRange('JJ, TT, 99'))).toBe('99-JJ')
  })
})
