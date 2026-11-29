import { describe, expect, it } from 'vitest'
import { buildPots, distributePots } from './pots'

const none = (n: number): boolean[] => new Array<boolean>(n).fill(false)

describe('Side Pots', () => {
  it('gleiche Einsätze → ein Pot', () => {
    expect(buildPots([100, 100, 100], none(3))).toEqual([{ amount: 300, eligible: [0, 1, 2] }])
  })

  it('drei All-ins mit verschiedenen Stacks → Main Pot und zwei Side Pots', () => {
    const pots = buildPots([100, 300, 500], none(3))
    expect(pots).toEqual([
      { amount: 300, eligible: [0, 1, 2] },
      { amount: 400, eligible: [1, 2] },
      { amount: 200, eligible: [2] },
    ])
  })

  it('gefoldete Chips bleiben als Dead Money im Pot', () => {
    expect(buildPots([50, 200, 200], [true, false, false])).toEqual([{ amount: 450, eligible: [1, 2] }])
  })

  it('Dead Money verteilt sich korrekt auf Main und Side Pot', () => {
    // Sitz 0 foldet nach 150; Sitz 1 ist mit 100 all-in; Sitz 2 und 3 haben 400.
    const pots = buildPots([150, 100, 400, 400], [true, false, false, false])
    expect(pots).toEqual([
      { amount: 400, eligible: [1, 2, 3] },
      { amount: 650, eligible: [2, 3] },
    ])
    expect(pots.reduce((a, p) => a + p.amount, 0)).toBe(1050)
  })

  it('uncalled Bet: der überschüssige Teil gehört nur dem Setzer', () => {
    expect(buildPots([100, 60], none(2))).toEqual([
      { amount: 120, eligible: [0, 1] },
      { amount: 40, eligible: [0] },
    ])
  })
})

describe('Pot-Verteilung', () => {
  it('kleinster Stack gewinnt nur den Main Pot', () => {
    const pots = buildPots([100, 300, 500], none(3))
    // Sitz 0 hat die beste Hand, Sitz 1 die zweitbeste.
    expect(distributePots(pots, [900, 800, 700], 3, [0, 1, 2])).toEqual([300, 400, 200])
  })

  it('größter Stack mit bester Hand gewinnt alles', () => {
    const pots = buildPots([100, 300, 500], none(3))
    expect(distributePots(pots, [700, 800, 900], 3, [0, 1, 2])).toEqual([0, 0, 900])
  })

  it('Split Pot bei gleichem Score', () => {
    const pots = buildPots([200, 200], none(2))
    expect(distributePots(pots, [555, 555], 2, [0, 1])).toEqual([200, 200])
  })

  it('Split im Main Pot, Side Pot geht an den besseren der beiden Großen', () => {
    const pots = buildPots([100, 300, 300], none(3))
    // Sitz 0 und 1 teilen den Main Pot (300), Sitz 1 gewinnt den Side Pot (400) gegen Sitz 2.
    expect(distributePots(pots, [900, 900, 100], 3, [0, 1, 2])).toEqual([150, 550, 0])
  })

  it('unteilbarer Rest-Chip geht an den ersten Gewinner links vom Button', () => {
    const pots = [{ amount: 101, eligible: [0, 1] }]
    expect(distributePots(pots, [5, 5], 2, [1, 0])).toEqual([50, 51])
    expect(distributePots(pots, [5, 5], 2, [0, 1])).toEqual([51, 50])
  })

  it('Dreier-Split mit Rest', () => {
    const pots = [{ amount: 100, eligible: [0, 1, 2] }]
    expect(distributePots(pots, [7, 7, 7], 3, [2, 0, 1])).toEqual([33, 33, 34])
  })

  it('gefoldete Spieler gewinnen nie, auch nicht mit dem höchsten Score', () => {
    const pots = buildPots([200, 200, 200], [true, false, false])
    expect(distributePots(pots, [999, 10, 20], 3, [0, 1, 2])).toEqual([0, 0, 600])
  })
})
