import { type Card, RANK_CHARS } from './cards'

/**
 * Hand-Evaluator für 5 bis 7 Karten.
 * Ergebnis ist ein Score: höher = besser, gleich = Split.
 * Aufbau: Kategorie (Bits 20+) und bis zu fünf Rang-Nibbles (wichtigster zuerst).
 */
export const HIGH_CARD = 0
export const PAIR = 1
export const TWO_PAIR = 2
export const TRIPS = 3
export const STRAIGHT = 4
export const FLUSH = 5
export const FULL_HOUSE = 6
export const QUADS = 7
export const STRAIGHT_FLUSH = 8

export const CATEGORY_NAMES = [
  'High Card',
  'One Pair',
  'Two Pair',
  'Three of a Kind',
  'Straight',
  'Flush',
  'Full House',
  'Four of a Kind',
  'Straight Flush',
] as const

// Tabellen über alle 13-Bit-Rangmasken.
const POPCOUNT = new Uint8Array(8192)
/** Höchster Rang der besten Straight in der Maske, sonst -1. Wheel (A-5) → 3 (die Fünf). */
const STRAIGHT_HIGH = new Int8Array(8192)
/** Die bis zu fünf höchsten Ränge der Maske als Nibbles, höchster bei Bit 16. */
const TOP5 = new Uint32Array(8192)

for (let mask = 0; mask < 8192; mask++) {
  let bits = 0
  let packed = 0
  let taken = 0
  for (let r = 12; r >= 0; r--) {
    if (mask & (1 << r)) {
      bits++
      if (taken < 5) {
        packed |= r << (16 - 4 * taken)
        taken++
      }
    }
  }
  POPCOUNT[mask] = bits
  TOP5[mask] = packed
  let high = -1
  for (let top = 12; top >= 4; top--) {
    const need = 0x1f << (top - 4)
    if ((mask & need) === need) {
      high = top
      break
    }
  }
  const WHEEL = 0x100f // A, 5, 4, 3, 2
  if (high < 0 && (mask & WHEEL) === WHEEL) high = 3
  STRAIGHT_HIGH[mask] = high
}

const COUNT = new Int8Array(13)

export function evaluate(cards: readonly Card[]): number {
  const n = cards.length
  const cnt = COUNT
  cnt.fill(0)
  let rankMask = 0
  let s0 = 0
  let s1 = 0
  let s2 = 0
  let s3 = 0
  for (let i = 0; i < n; i++) {
    const c = cards[i]
    const r = c >> 2
    const bit = 1 << r
    cnt[r]++
    rankMask |= bit
    switch (c & 3) {
      case 0:
        s0 |= bit
        break
      case 1:
        s1 |= bit
        break
      case 2:
        s2 |= bit
        break
      default:
        s3 |= bit
    }
  }

  // Flush: mit höchstens 7 Karten schließt ein Flush Quads und Full House aus.
  const flushMask =
    POPCOUNT[s0] >= 5 ? s0 : POPCOUNT[s1] >= 5 ? s1 : POPCOUNT[s2] >= 5 ? s2 : POPCOUNT[s3] >= 5 ? s3 : 0
  if (flushMask) {
    const sh = STRAIGHT_HIGH[flushMask]
    if (sh >= 0) return (STRAIGHT_FLUSH << 20) | (sh << 16)
    return (FLUSH << 20) | TOP5[flushMask]
  }

  let quad = -1
  let trip1 = -1
  let trip2 = -1
  let pair1 = -1
  let pair2 = -1
  for (let r = 12; r >= 0; r--) {
    const k = cnt[r]
    if (k === 4) quad = r
    else if (k === 3) {
      if (trip1 < 0) trip1 = r
      else if (trip2 < 0) trip2 = r
    } else if (k === 2) {
      if (pair1 < 0) pair1 = r
      else if (pair2 < 0) pair2 = r
    }
  }

  if (quad >= 0) {
    const kicker = TOP5[rankMask ^ (1 << quad)] >> 16
    return (QUADS << 20) | (quad << 16) | (kicker << 12)
  }
  if (trip1 >= 0 && (trip2 >= 0 || pair1 >= 0)) {
    const pair = trip2 > pair1 ? trip2 : pair1
    return (FULL_HOUSE << 20) | (trip1 << 16) | (pair << 12)
  }
  const sh = STRAIGHT_HIGH[rankMask]
  if (sh >= 0) return (STRAIGHT << 20) | (sh << 16)
  if (trip1 >= 0) {
    const kickers = TOP5[rankMask ^ (1 << trip1)] >> 12 // zwei Nibbles
    return (TRIPS << 20) | (trip1 << 16) | (kickers << 8)
  }
  if (pair2 >= 0) {
    const kicker = TOP5[rankMask ^ (1 << pair1) ^ (1 << pair2)] >> 16
    return (TWO_PAIR << 20) | (pair1 << 16) | (pair2 << 12) | (kicker << 8)
  }
  if (pair1 >= 0) {
    const kickers = TOP5[rankMask ^ (1 << pair1)] >> 8 // drei Nibbles
    return (PAIR << 20) | (pair1 << 16) | (kickers << 4)
  }
  return TOP5[rankMask]
}

export const categoryOf = (score: number): number => score >> 20

/** Rang-Nibble an Position i (0 = wichtigster). */
export const scoreRank = (score: number, i: number): number => (score >> (16 - 4 * i)) & 15

/** -1 / 0 / 1 aus Sicht von a. */
export function compareHands(a: readonly Card[], b: readonly Card[]): number {
  return Math.sign(evaluate(a) - evaluate(b))
}

const RANK_PLURAL = [
  'Zweien', 'Dreien', 'Vieren', 'Fünfen', 'Sechsen', 'Siebenen', 'Achten',
  'Neunen', 'Zehnen', 'Buben', 'Damen', 'Könige', 'Asse',
]
const RANK_SINGULAR = [
  'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht',
  'Neun', 'Zehn', 'Bube', 'Dame', 'König', 'Ass',
]

/** Lesbare Beschreibung, z. B. "Full House (Könige voll mit Zehnen)". */
export function describeScore(score: number): string {
  const cat = categoryOf(score)
  const a = scoreRank(score, 0)
  const b = scoreRank(score, 1)
  switch (cat) {
    case STRAIGHT_FLUSH:
      return a === 12 ? 'Royal Flush' : `Straight Flush (bis ${RANK_SINGULAR[a]})`
    case QUADS:
      return `Four of a Kind (${RANK_PLURAL[a]})`
    case FULL_HOUSE:
      return `Full House (${RANK_PLURAL[a]} voll mit ${RANK_PLURAL[b]})`
    case FLUSH:
      return `Flush (${RANK_SINGULAR[a]} hoch)`
    case STRAIGHT:
      return `Straight (bis ${RANK_SINGULAR[a]})`
    case TRIPS:
      return `Three of a Kind (${RANK_PLURAL[a]})`
    case TWO_PAIR:
      return `Two Pair (${RANK_PLURAL[a]} und ${RANK_PLURAL[b]})`
    case PAIR:
      return `One Pair (${RANK_PLURAL[a]}, Kicker ${RANK_CHARS[b]})`
    default:
      return `High Card (${RANK_SINGULAR[a]}, Kicker ${RANK_CHARS[b]})`
  }
}

/** Die fünf Karten, die die beste Hand bilden (für Hervorhebung in der UI). */
export function bestFive(cards: readonly Card[]): Card[] {
  const target = evaluate(cards)
  const n = cards.length
  for (let a = 0; a < n - 4; a++)
    for (let b = a + 1; b < n - 3; b++)
      for (let c = b + 1; c < n - 2; c++)
        for (let d = c + 1; d < n - 1; d++)
          for (let e = d + 1; e < n; e++) {
            const five = [cards[a], cards[b], cards[c], cards[d], cards[e]]
            if (evaluate(five) === target) return five
          }
  return cards.slice(0, 5)
}
