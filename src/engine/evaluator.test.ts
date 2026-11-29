import { describe, expect, it } from 'vitest'
import { type Card, parseCards, rankOf, shuffledDeck, suitOf } from './cards'
import {
  FLUSH, FULL_HOUSE, HIGH_CARD, PAIR, QUADS, STRAIGHT, STRAIGHT_FLUSH, TRIPS, TWO_PAIR,
  bestFive, categoryOf, compareHands, describeScore, evaluate,
} from './evaluator'
import { mulberry32 } from './rng'

const ev = (s: string): number => evaluate(parseCards(s))
const cmp = (a: string, b: string): number => compareHands(parseCards(a), parseCards(b))

describe('Evaluator: alle Handkategorien', () => {
  const ladder: [string, number][] = [
    ['Ac Jd 8h 4s 2d', HIGH_CARD],
    ['Tc Td 8h 4s 2d', PAIR],
    ['Jc Jd 4h 4s Ad', TWO_PAIR],
    ['Qc Qd Qh 7s 2d', TRIPS],
    ['9c 8d 7h 6s 5d', STRAIGHT],
    ['Ah Jh 9h 4h 2h', FLUSH],
    ['Kc Kd Kh 2s 2d', FULL_HOUSE],
    ['7c 7d 7h 7s Kd', QUADS],
    ['9h 8h 7h 6h 5h', STRAIGHT_FLUSH],
    ['As Ks Qs Js Ts', STRAIGHT_FLUSH],
  ]

  it.each(ladder)('%s hat Kategorie %i', (hand, category) => {
    expect(categoryOf(ev(hand))).toBe(category)
  })

  it('jede Kategorie schlägt alle darunter', () => {
    for (let i = 1; i < ladder.length; i++) expect(ev(ladder[i][0])).toBeGreaterThan(ev(ladder[i - 1][0]))
  })

  it('Royal Flush ist der höchste Straight Flush', () => {
    expect(describeScore(ev('As Ks Qs Js Ts'))).toBe('Royal Flush')
    expect(cmp('As Ks Qs Js Ts', 'Kd Qd Jd Td 9d')).toBe(1)
  })
})

describe('Evaluator: Kicker', () => {
  it('Paar: erster, zweiter und dritter Kicker entscheiden', () => {
    expect(cmp('Ah Ad Kc 7d 2s', 'As Ac Qc 7h 3d')).toBe(1)
    expect(cmp('Ah Ad Kc 7d 2s', 'As Ac Kd 6h 5d')).toBe(1)
    expect(cmp('Ah Ad Kc 7d 3s', 'As Ac Kd 7h 2d')).toBe(1)
    expect(cmp('Ah Ad Kc 7d 2s', 'As Ac Kd 7h 2d')).toBe(0)
  })

  it('höheres Paar schlägt besseren Kicker', () => {
    expect(cmp('Kh Kd 4c 3d 2s', 'Qs Qc Ac Kc Jd')).toBe(1)
  })

  it('Two Pair: oberes Paar, unteres Paar, dann Kicker', () => {
    expect(cmp('Ah Ad 3c 3d 2s', 'Ks Kc Qc Qd Jd')).toBe(1)
    expect(cmp('Ah Ad 4c 4d 2s', 'As Ac 3c 3h Kd')).toBe(1)
    expect(cmp('Ah Ad 4c 4d Ks', 'As Ac 4s 4h Qd')).toBe(1)
  })

  it('Trips: beide Kicker zählen', () => {
    expect(cmp('8h 8d 8c Ad 2s', '8s 7c 7d 7h As')).toBe(1)
    expect(cmp('8h 8d 8c Ad 3s', 'Kh Kd 2c 2d 2s')).toBe(-1) // Full House schlägt Trips
    expect(cmp('8h 8d 8c Ad 3s', '8s Ks Qc 8h 8d')).toBe(1)
    expect(cmp('8h 8d 8c Ad 3s', '8s As 2c 8h 8d')).toBe(1)
  })

  it('High Card: bis zur fünften Karte', () => {
    expect(cmp('Ah Kd 9c 7d 3s', 'As Kc 9d 7h 2d')).toBe(1)
    expect(cmp('Ah Kd 9c 7d 3s', 'As Kc 9d 7h 3d')).toBe(0)
  })

  it('Flush: höchste abweichende Karte entscheidet', () => {
    expect(cmp('Ah Jh 9h 4h 2h', 'Kd Qd Jd Td 8d')).toBe(1)
    expect(cmp('Ah Jh 9h 4h 3h', 'Ad Jd 9d 4d 2d')).toBe(1)
  })

  it('Full House: erst der Drilling, dann das Paar', () => {
    expect(cmp('3h 3d 3c 2d 2s', '2h 2c Ac Ad As')).toBe(-1)
    expect(cmp('Kh Kd Kc 3d 3s', 'Ks Kc Kd 2h 2d')).toBe(1)
  })

  it('Quads auf dem Board: der Kicker entscheidet', () => {
    expect(cmp('Ah 2d 7c 7d 7h 7s 3c', 'Kh Qd 7c 7d 7h 7s 3c')).toBe(1)
  })
})

describe('Evaluator: Straights und Wheel', () => {
  it('Wheel (A-2-3-4-5) ist die niedrigste Straight', () => {
    expect(categoryOf(ev('Ah 2c 3d 4s 5h'))).toBe(STRAIGHT)
    expect(cmp('Ah 2c 3d 4s 5h', '2h 3c 4d 5s 6h')).toBe(-1)
    expect(cmp('Ah 2c 3d 4s 5h', 'Ah Ac Ad Ks Qh')).toBe(1) // schlägt Trips
    expect(describeScore(ev('Ah 2c 3d 4s 5h'))).toBe('Straight (bis Fünf)')
  })

  it('Broadway ist die höchste Straight', () => {
    expect(cmp('Ah Kc Qd Js Th', 'Kh Qc Jd Ts 9h')).toBe(1)
  })

  it('kein Wrap-around (Q-K-A-2-3)', () => {
    expect(categoryOf(ev('Qc Kd Ah 2s 3d'))).toBe(HIGH_CARD)
  })

  it('Wheel als Straight Flush', () => {
    expect(categoryOf(ev('As 2s 3s 4s 5s'))).toBe(STRAIGHT_FLUSH)
    expect(cmp('As 2s 3s 4s 5s', '2d 3d 4d 5d 6d')).toBe(-1)
  })
})

describe('Evaluator: 7 Karten', () => {
  it('nimmt die höchste Straight aus sechs verbundenen Karten', () => {
    expect(ev('4c 5d 6h 7s 8d 9c Kh')).toBe(ev('5d 6h 7s 8d 9c'))
  })

  it('Straight trotz Paar, Wheel trotz Königspaar', () => {
    expect(categoryOf(ev('9c 9d 8h 7s 6d 5c 2h'))).toBe(STRAIGHT)
    expect(categoryOf(ev('Ah 2c 3d 4s 5h Kc Kd'))).toBe(STRAIGHT)
  })

  it('Flush schlägt Straight, Straight Flush schlägt Ass-hoch-Flush derselben Farbe', () => {
    expect(categoryOf(ev('9h 8h 7h 6c 5d Ah 2h'))).toBe(FLUSH)
    expect(categoryOf(ev('As 9s 8s 7s 6s 5s Kd'))).toBe(STRAIGHT_FLUSH)
    expect(ev('As 9s 8s 7s 6s 5s Kd')).toBe(ev('9s 8s 7s 6s 5s'))
  })

  it('sechs Karten einer Farbe: die fünf höchsten zählen', () => {
    expect(ev('Ah Kh 9h 7h 4h 2h 3c')).toBe(ev('Ah Kh 9h 7h 4h'))
  })

  it('zwei Drillinge ergeben ein Full House mit dem höheren Drilling', () => {
    expect(ev('Kc Kd Kh 5s 5d 5c 2h')).toBe(ev('Kc Kd Kh 5s 5d'))
  })

  it('Drilling plus zwei Paare: das höhere Paar füllt', () => {
    expect(ev('Kc Kd Kh 5s 5d 9c 9h')).toBe(ev('Kc Kd Kh 9c 9h'))
  })

  it('drei Paare: die zwei höchsten plus bester Kicker', () => {
    expect(ev('Ac Ad Kh Ks 5d 5c Qh')).toBe(ev('Ac Ad Kh Ks Qh'))
    expect(ev('Ac Ad Kh Ks 5d 5c 2h')).toBe(ev('Ac Ad Kh Ks 5d'))
  })

  it('Board spielt: gleicher Score = Split', () => {
    const board = 'Ah Kh Qh Jh Th'
    expect(cmp(`2c 3d ${board}`, `9s 9d ${board}`)).toBe(0)
  })

  it('bestFive liefert die fünf Karten der besten Hand', () => {
    const cards = parseCards('Kc Kd Kh 5s 5d 9c 9h')
    const five = bestFive(cards)
    expect(five).toHaveLength(5)
    expect(evaluate(five)).toBe(evaluate(cards))
  })
})

// Unabhängige Referenz: naiver 5-Karten-Evaluator über alle 21 Teilmengen.
function ref5(cards: Card[]): number[] {
  const ranks = cards.map(rankOf).sort((a, b) => b - a)
  const flush = cards.every((c) => suitOf(c) === suitOf(cards[0]))
  const counts = new Map<number, number>()
  for (const r of ranks) counts.set(r, (counts.get(r) ?? 0) + 1)
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])
  let straightHigh = -1
  if (groups.length === 5) {
    if (ranks[0] - ranks[4] === 4) straightHigh = ranks[0]
    else if (ranks.join() === '12,3,2,1,0') straightHigh = 3
  }
  const shape = groups.map((g) => g[1]).join('')
  const tiebreak = groups.map((g) => g[0])
  if (straightHigh >= 0 && flush) return [8, straightHigh]
  if (shape === '41') return [7, ...tiebreak]
  if (shape === '32') return [6, ...tiebreak]
  if (flush) return [5, ...ranks]
  if (straightHigh >= 0) return [4, straightHigh]
  if (shape === '311') return [3, ...tiebreak]
  if (shape === '221') return [2, ...tiebreak]
  if (shape === '2111') return [1, ...tiebreak]
  return [0, ...ranks]
}

function lex(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? -1) - (b[i] ?? -1)
    if (d !== 0) return Math.sign(d)
  }
  return 0
}

function ref7(cards: Card[]): number[] {
  let best: number[] = [-1]
  for (let a = 0; a < 7; a++)
    for (let b = a + 1; b < 7; b++) {
      const five = cards.filter((_, i) => i !== a && i !== b)
      const r = ref5(five)
      if (lex(r, best) > 0) best = r
    }
  return best
}

describe('Evaluator: Abgleich mit naiver Referenz', () => {
  it('stimmt auf 6.000 zufälligen 7-Karten-Duellen überein (Kategorie und Sieger)', () => {
    const rng = mulberry32(2015)
    for (let i = 0; i < 6000; i++) {
      const deck = shuffledDeck(rng)
      const board = deck.slice(4, 9)
      const a = [deck[0], deck[1], ...board]
      const b = [deck[2], deck[3], ...board]
      const ra = ref7(a)
      const rb = ref7(b)
      expect(categoryOf(evaluate(a))).toBe(ra[0])
      expect(Math.sign(evaluate(a) - evaluate(b))).toBe(lex(ra, rb))
    }
  })

  it('stimmt auch auf unabhängigen 7-Karten-Händen (mehr Flushes und Full Houses)', () => {
    const rng = mulberry32(50)
    for (let i = 0; i < 6000; i++) {
      const a = shuffledDeck(rng).slice(0, 7)
      const b = shuffledDeck(rng).slice(0, 7)
      expect(Math.sign(evaluate(a) - evaluate(b))).toBe(lex(ref7(a), ref7(b)))
    }
  })
})
