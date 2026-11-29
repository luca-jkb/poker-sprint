import { describe, expect, it } from 'vitest'
import { drawOuts, isPaired, maxSuitCount, winningRivers } from './analysis'
import { parseCards } from './cards'

const outs = (hole: string, board: string) => drawOuts(parseCards(hole), parseCards(board))

describe('Outs auf Straight oder Flush', () => {
  it('Flush Draw: 9 Outs', () => {
    const d = outs('As Ts', '8s 3s Kc')
    expect(d.outs).toHaveLength(9)
    expect(d.flush).toHaveLength(9)
    expect(d.straight).toHaveLength(0)
  })

  it('Open-Ender: 8 Outs, Gutshot: 4 Outs, Double Gutshot: 8 Outs', () => {
    expect(outs('6d 7d', '8s 5h Kc').outs).toHaveLength(8)
    expect(outs('Jd Td', '8s 7h 2c').outs).toHaveLength(4)
    expect(outs('9d 7d', 'Jc 8s 5h').outs).toHaveLength(8) // T oder 6
  })

  it('Kombi-Draws zählen nichts doppelt: FD + Open-Ender = 15, FD + Gutshot = 12', () => {
    const combo = outs('9h 8h', '7h 6c 2h')
    expect(combo.flush).toHaveLength(9)
    expect(combo.straight).toHaveLength(6) // T und 5 ohne die Herz-Karten
    expect(combo.outs).toHaveLength(15)
    expect(outs('Ah Jh', 'Th 8c 7h').outs).toHaveLength(12) // Flush + vier Neunen, davon eine in Herz
  })

  it('am Turn mit einer Karte', () => {
    expect(outs('9h Th', '4c 8s 7d 2h').outs).toHaveLength(8) // MIT-Beispiel: 8 Outs
  })
})

describe('Outs gegen eine bekannte Hand', () => {
  it('Flush Draw gegen ein Set: Karten, die das Board paaren, gewinnen nicht', () => {
    const wins = winningRivers(parseCards('As Ts'), parseCards('8h 8d'), parseCards('8s 3s Kc 2d'))
    // Neun Pik sind noch im Deck; K♠ und 2♠ paaren das Board und geben dem Set ein Full House.
    expect(wins).toHaveLength(7)
    expect(wins.every((c) => (c & 3) === 3)).toBe(true)
  })

  it('zwei Overcards gegen ein Paar: 6 Outs', () => {
    expect(winningRivers(parseCards('Ac Kd'), parseCards('7h 7s'), parseCards('Qd 9c 4s 2h'))).toHaveLength(6)
  })
})

describe('Board-Eigenschaften', () => {
  it('Paar und Farben', () => {
    expect(isPaired(parseCards('Ks Kd 4c'))).toBe(true)
    expect(isPaired(parseCards('Ks Qd 4c'))).toBe(false)
    expect(maxSuitCount(parseCards('Ks Qs 4s 2d'))).toBe(3)
  })
})

import { flopTexture, handStrength, monsterShare } from './analysis'
import { rangeVsRange } from './equity'
import { RFI_CHART, spotRanges } from './charts'
import { parseRange, rangeCombos } from './ranges'

const strength = (hole: string, board: string) => handStrength(parseCards(hole), parseCards(board))

describe('Board-Textur', () => {
  it('trocken: Rainbow ohne Verbindung', () => {
    const t = flopTexture(parseCards('Ks 7d 2c'))
    expect(t).toMatchObject({ suits: 'rainbow', paired: false, cls: 'dry' })
    expect(t.density).toBe(0)
  })

  it('mittel: Two-Tone bringt Flush Draws', () => {
    const t = flopTexture(parseCards('Ks 7s 2d'))
    expect(t.cls).toBe('medium')
    expect(t.flushDensity).toBeCloseTo(55 / 1176, 6) // zwei der elf übrigen Pik
    expect(t.straightDensity).toBe(0)
  })

  it('nass: eng verbunden oder monoton', () => {
    expect(flopTexture(parseCards('9s 8s 7d')).cls).toBe('wet')
    expect(flopTexture(parseCards('9s 8d 7c')).cls).toBe('wet')
    expect(flopTexture(parseCards('Ks 7s 2s'))).toMatchObject({ suits: 'monotone', cls: 'wet' })
  })

  it('gepaarte Rainbow-Boards sind trocken', () => {
    expect(flopTexture(parseCards('7s 7d 2c'))).toMatchObject({ paired: true, cls: 'dry' })
  })
})

describe('Hand-Kategorie', () => {
  it.each([
    ['7c 7d', 'Ks 7s 2d', 'monster', 'Set'],
    ['Kc 7d', 'Ks 7s 2d', 'monster', 'Two Pair'],
    ['Kc Qd', 'Ks Kd 2c', 'monster', 'Trips'],
    ['Jh Th', '9s 8d 7c', 'monster', 'Straight'],
    ['As 3s', 'Ks 7s 2s', 'monster', 'Flush'],
    ['Ac Ad', 'Ks 7s 2d', 'strong', 'Overpair'],
    ['Kc Qd', 'Ks 7s 2d', 'strong', 'Top Pair, guter Kicker'],
    ['Kc Jd', 'Ks 7s 2d', 'medium', 'Top Pair, schwacher Kicker'],
    ['Ac 7d', 'Ks 7s 2d', 'medium', 'Second Pair'],
    ['Ac 2h', 'Ks 7s 2d', 'medium', 'Bottom Pair'],
    ['9c 9d', 'Ks 7s 2d', 'medium', 'Pocket Pair unter der Top Card'],
    ['8c 8d', 'Ks Kd 4c', 'medium', 'Pocket Pair unter der Top Card'],
    ['Ac Ad', 'Ks Kd 4c', 'strong', 'Overpair'],
    ['As Ts', 'Ks 7s 2d', 'draw', 'Flush Draw'],
    ['Jc Td', '9s 8d 2c', 'draw', 'Open-Ended Straight Draw'],
    ['Js Ts', '9s 8s 2c', 'draw', 'Flush Draw + Straight Draw'],
    ['Ac Qd', 'Ks 7s 2d', 'air', 'nichts'],
    ['Ac Kd', 'Qs 7s 2d', 'air', 'zwei Overcards'],
    ['Ac Kd', 'Qs Jd 2c', 'air', 'Gutshot + Overcards'],
    ['Ac Jd', 'Ks Td 2c', 'air', 'Gutshot'],
  ])('%s auf %s → %s (%s)', (hole, board, category, label) => {
    expect(strength(hole, board)).toMatchObject({ category, label })
  })

  it('am River gibt es keine Draws mehr, und das Board allein zählt nicht', () => {
    expect(strength('As Ts', 'Ks 7s 2d 3c 4h')).toMatchObject({ category: 'air', outs: 0 })
    expect(strength('2c 3d', 'Ah Kh Qh Jh Th').category).toBe('air')
    expect(strength('2c 2d', 'As Ad Ks Kd Qc').category).toBe('air')
  })

  it('Outs werden mitgeliefert', () => {
    expect(strength('As Ts', 'Ks 7s 2d').outs).toBe(9)
    expect(strength('Kc Qd', 'Ks 7s 2d').outs).toBe(0)
  })
})

describe('Range-Vorteil', () => {
  const utg = rangeCombos(parseRange(RFI_CHART.UTG))
  const bb = rangeCombos(spotRanges({ kind: 'vsOpen', hero: 'BB', opener: 'UTG' }).call)

  it('hohe, trockene Boards treffen die Open-Range, niedrige den Caller', () => {
    const high = rangeVsRange(utg, bb, parseCards('Ad Kc 5s'), { iterations: 30000, seed: 1 }).equity
    const low = rangeVsRange(utg, bb, parseCards('8c 4d 2s'), { iterations: 30000, seed: 1 }).equity
    expect(high).toBeGreaterThan(0.6)
    expect(low).toBeLessThan(0.49)
  })

  it('Nut-Vorteil: Monster-Anteil je Range', () => {
    const board = parseCards('8c 4d 2s')
    const live = (cs: typeof utg) => cs.filter(([a, b]) => !board.includes(a) && !board.includes(b))
    // Der Caller hält alle kleinen Paare, der UTG-Raiser erst ab 55.
    expect(monsterShare(live(bb), board)).toBeGreaterThan(monsterShare(live(utg), board) + 0.03)
  })

  it('ist symmetrisch und reproduzierbar', () => {
    const board = parseCards('Ks 7d 2c')
    const a = rangeVsRange(utg, bb, board, { seed: 5 }).equity
    expect(rangeVsRange(utg, bb, board, { seed: 5 }).equity).toBe(a)
    expect(a + rangeVsRange(bb, utg, board, { seed: 5, iterations: 60000 }).equity).toBeCloseTo(1, 1)
  })
})
