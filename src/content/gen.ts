import { handStrength, isPaired, maxSuitCount } from '../engine/analysis'
import type { Position } from '../engine/betting'
import { type Card, type Combo, RANK_CHARS, SUIT_SYMBOLS, deckWithout, rankOf, suitOf } from '../engine/cards'
import { allCombos } from '../engine/equity'
import { FULL_HOUSE, HIGH_CARD, TWO_PAIR, categoryOf, describeScore, evaluate } from '../engine/evaluator'
import { type HandClass, classCombos } from '../engine/ranges'
import { type Rng, pick, shuffle } from '../engine/rng'
import type { CardGroup, Scene, SceneSeat } from './types'

/** Hilfen für Drill-Generatoren. */

/** n zufällige, verschiedene Karten (ohne die toten Karten). */
export function deal(rng: Rng, n: number, dead: readonly Card[] = []): Card[] {
  return shuffle(rng, deckWithout(dead)).slice(0, n)
}

/** Konkrete Karten zu einer Handklasse, z. B. "AKs" → A♠ K♠. */
export function comboOf(rng: Rng, cls: HandClass, dead: readonly Card[] = []): Combo {
  const free = classCombos(cls).filter(([a, b]) => !dead.includes(a) && !dead.includes(b))
  return pick(rng, free)
}

/** Wiederholt `make`, bis `ok` zutrifft. Wirft, wenn es nie klappt: Das wäre ein Fehler im Generator. */
export function until<T>(make: () => T, ok: (x: T) => boolean, tries = 20000): T {
  for (let i = 0; i < tries; i++) {
    const x = make()
    if (ok(x)) return x
  }
  throw new Error('Generator findet keinen passenden Spot')
}

/** Karten als Text mit Suit-Symbol, höchste zuerst: "A♠ K♦". */
export function pretty(cards: readonly Card[], sort = false): string {
  const cs = sort ? [...cards].sort((a, b) => rankOf(b) - rankOf(a)) : cards
  return cs.map((c) => RANK_CHARS[rankOf(c)] + SUIT_SYMBOLS[suitOf(c)]).join(' ')
}

/** Reihenfolge der Positionen preflop bzw. postflop (6-max). */
export const PREFLOP: Position[] = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']
export const POSTFLOP: Position[] = ['SB', 'BB', 'UTG', 'HJ', 'CO', 'BTN']

/** Sitze für die Tisch-Darstellung: alle sechs Positionen, optional mit Aktion/Info je Position. */
export function seats(hero: Position, detail: Partial<Record<Position, Omit<SceneSeat, 'pos'>>> = {}): SceneSeat[] {
  return PREFLOP.map((pos) => ({ pos, hero: pos === hero, ...detail[pos] }))
}

/** Deutsche Rang-Namen (Singular) für Erklärungen. */
export const RANK_NAMES = ['Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun', 'Zehn', 'Bube', 'Dame', 'König', 'Ass']

/** „Du sitzt …“: Position mit passender Präposition. */
export const AT: Record<Position, string> = { UTG: 'UTG', HJ: 'im HJ', CO: 'im CO', BTN: 'am BTN', SB: 'im SB', BB: 'im BB' }

/** Karten nach Rang absteigend, so zeigt man eine Hand. */
export const highFirst = (cards: readonly Card[]): Card[] => [...cards].sort((a, b) => rankOf(b) - rankOf(a))

/** Hand und Board als Bild, optional mit dem Namen der Hand und Kennzahlen. */
export const handScene = (s: { hole: readonly Card[]; board: readonly Card[]; label?: string }, facts?: [string, string][]): Scene => ({
  hands: [{ label: 'Du', cards: [...s.hole], note: s.label }],
  board: s.board.length ? [...s.board] : undefined,
  facts,
})

/**
 * Alle Combos einer Handklasse als Kartenpaare; Combos mit einer der toten Karten sind gestrichen.
 * So wird Card Removal sichtbar: Welche Combos kann der Gegner noch haben?
 */
export function comboGroup(cls: HandClass, dead: readonly Card[] = []): CardGroup {
  const combos = classCombos(cls)
  const crossed = combos.flatMap((c, i) => (dead.includes(c[0]) || dead.includes(c[1]) ? [i] : []))
  const left = combos.length - crossed.length
  return {
    label: cls,
    note: crossed.length ? `${left} statt ${combos.length} Combos` : `${combos.length} Combos`,
    cards: combos.flatMap((c) => [...c]),
    pairs: true,
    crossed: crossed.length ? crossed : undefined,
  }
}

export type RiverKind = 'air' | 'bluffcatcher' | 'thin' | 'nuts' | 'fullhouse'

export interface ExampleHand {
  hole: Card[]
  board: Card[]
  /** Name der Hand, z. B. "Second Pair". */
  label: string
}

/**
 * Beispielhand am River zu einem abstrakten Begriff, damit „Bluff-Catcher“ oder „knappe Value-Hand“ ein Gesicht bekommt:
 * air = nichts getroffen · bluffcatcher = mittleres Paar · thin = Top Pair mit schwachem Kicker · nuts · fullhouse.
 */
export function riverExample(rng: Rng, kind: RiverKind): ExampleHand {
  if (kind === 'nuts') {
    const board = until(
      () => deal(rng, 5),
      (b) => !isPaired(b),
    )
    const ranked = allCombos(board).map((combo) => ({ combo, score: evaluate([...combo, ...board]) }))
    const best = ranked.reduce((a, r) => Math.max(a, r.score), 0)
    const hole = pick(rng, ranked.filter((r) => r.score === best)).combo
    return { hole: highFirst(hole), board, label: `die Nuts: ${describeScore(best)}` }
  }
  const s = until(
    () => {
      const cards = deal(rng, 7)
      return { hole: cards.slice(0, 2), board: cards.slice(2) }
    },
    ({ hole, board }) => {
      const score = evaluate([...hole, ...board])
      if (kind === 'fullhouse') return categoryOf(score) === FULL_HOUSE && categoryOf(evaluate(board)) <= TWO_PAIR
      if (isPaired(board) || maxSuitCount(board) > 2) return false
      if (kind === 'air') return categoryOf(score) === HIGH_CARD && hole.every((c) => rankOf(c) < 11)
      const label = handStrength(hole, board).label
      return kind === 'thin' ? label === 'Top Pair, schwacher Kicker' : label === 'Second Pair' || label === 'Pocket Pair unter der Top Card'
    },
  )
  const label = kind === 'air' ? 'nichts getroffen' : kind === 'fullhouse' ? describeScore(evaluate([...s.hole, ...s.board])) : handStrength(s.hole, s.board).label
  return { hole: highFirst(s.hole), board: s.board, label }
}
