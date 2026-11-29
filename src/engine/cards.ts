import { type Rng, shuffle } from './rng'

/** Karte als Integer 0..51 = rank * 4 + suit. rank 0 = Zwei … 12 = Ass; suit 0..3 = c, d, h, s. */
export type Card = number
export type Combo = readonly [Card, Card]

export const RANK_CHARS = '23456789TJQKA'
export const SUIT_CHARS = 'cdhs'
export const SUIT_SYMBOLS = ['♣', '♦', '♥', '♠'] as const

export const rankOf = (c: Card): number => c >> 2
export const suitOf = (c: Card): number => c & 3
export const makeCard = (rank: number, suit: number): Card => (rank << 2) | suit

const CARD_RE = /(10|[2-9TJQKA])([cdhs♣♦♥♠])/gi

function toCard(rankStr: string, suitStr: string): Card {
  const r = rankStr === '10' ? 8 : RANK_CHARS.indexOf(rankStr.toUpperCase())
  const sym = SUIT_SYMBOLS.indexOf(suitStr as (typeof SUIT_SYMBOLS)[number])
  const s = sym >= 0 ? sym : SUIT_CHARS.indexOf(suitStr.toLowerCase())
  return makeCard(r, s)
}

/** "As Kd", "AsKd", "9♠ 6♥" → Karten. Wirft bei ungültiger Eingabe oder Duplikaten. */
export function parseCards(text: string): Card[] {
  const out: Card[] = []
  const rest = text.replace(CARD_RE, (_m, r: string, s: string) => {
    out.push(toCard(r, s))
    return ''
  })
  if (rest.replace(/[\s,]/g, '') !== '') throw new Error(`Ungültige Karten: "${text}"`)
  if (new Set(out).size !== out.length) throw new Error(`Doppelte Karte in "${text}"`)
  return out
}

export function parseCard(text: string): Card {
  const cs = parseCards(text)
  if (cs.length !== 1) throw new Error(`Genau eine Karte erwartet: "${text}"`)
  return cs[0]
}

export const cardStr = (c: Card): string => RANK_CHARS[c >> 2] + SUIT_CHARS[c & 3]
export const cardsStr = (cs: readonly Card[]): string => cs.map(cardStr).join(' ')
/** Mit Suit-Symbol, z. B. "A♠". */
export const cardPretty = (c: Card): string => RANK_CHARS[c >> 2] + SUIT_SYMBOLS[c & 3]
export const cardsPretty = (cs: readonly Card[]): string => cs.map(cardPretty).join(' ')

export function fullDeck(): Card[] {
  return Array.from({ length: 52 }, (_, i) => i)
}

export function shuffledDeck(rng: Rng): Card[] {
  return shuffle(rng, fullDeck())
}

export function deckWithout(dead: readonly Card[]): Card[] {
  const used = new Set(dead)
  return fullDeck().filter((c) => !used.has(c))
}
