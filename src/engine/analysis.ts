import { type Card, deckWithout } from './cards'
import { FLUSH, STRAIGHT, categoryOf, evaluate } from './evaluator'

/**
 * Hand-Analyse für Drills und Coach: Outs, Draws, Hand-Kategorien, Board-Texturen.
 * Alles wird per Evaluator ausgezählt, nichts ist hartcodiert.
 */
export interface DrawOuts {
  /** Alle Karten, die eine Straight oder besser bringen. */
  outs: Card[]
  /** Davon: Karten, die einen Flush (oder besser) bringen. */
  flush: Card[]
  /** Davon: Karten, die „nur“ die Straight bringen. */
  straight: Card[]
}

/** Outs auf Straight oder Flush mit der nächsten Karte (Flop oder Turn). */
export function drawOuts(hole: readonly Card[], board: readonly Card[]): DrawOuts {
  const flush: Card[] = []
  const straight: Card[] = []
  for (const c of deckWithout([...hole, ...board])) {
    const cat = categoryOf(evaluate([...hole, ...board, c]))
    if (cat >= FLUSH) flush.push(c)
    else if (cat === STRAIGHT) straight.push(c)
  }
  return { outs: [...flush, ...straight], flush, straight }
}

/** River-Karten, mit denen Hero eine bekannte Gegnerhand schlägt (Board mit vier Karten). */
export function winningRivers(hero: readonly Card[], villain: readonly Card[], board: readonly Card[]): Card[] {
  return deckWithout([...hero, ...villain, ...board]).filter(
    (c) => evaluate([...hero, ...board, c]) > evaluate([...villain, ...board, c]),
  )
}

/** Ist das Board gepaart? */
export const isPaired = (board: readonly Card[]): boolean => new Set(board.map((c) => c >> 2)).size < board.length

/** Größte Anzahl Karten derselben Farbe auf dem Board. */
export const maxSuitCount = (board: readonly Card[]): number =>
  Math.max(...[0, 1, 2, 3].map((s) => board.filter((c) => (c & 3) === s).length))

// ---------- Board-Textur (Flop) ----------

export type Suits = 'rainbow' | 'two-tone' | 'monotone'
export type TextureClass = 'dry' | 'medium' | 'wet'

export interface Texture {
  suits: Suits
  paired: boolean
  /** Höchster Rang auf dem Board. */
  high: number
  /** Anteil aller möglichen Starthände mit starkem Draw (8+ Outs) oder fertiger Straight/Flush. */
  density: number
  /** Davon über die Farbe (Flush oder Flush Draw) bzw. über die Reihe (Straight oder 8+ Straight-Outs). */
  flushDensity: number
  straightDensity: number
  cls: TextureClass
}

/** Klassengrenzen der Draw-Dichte: darunter trocken, darüber nass. */
export const DRY_MAX = 0.03
export const WET_MIN = 0.15

/**
 * Textur eines Flops [Coach]: trocken = kaum Draws, nass = viele Draws und fertige Straights/Flushes.
 * Gemessen wird ausgezählt: Wie viele der 1.176 möglichen Starthände halten hier einen starken Draw
 * (mindestens 8 Outs) oder schon eine Straight bzw. einen Flush?
 */
export function flopTexture(board: readonly Card[]): Texture {
  const flop = board.slice(0, 3)
  const key = [...flop].sort((a, b) => a - b).join('-')
  const cached = TEXTURES.get(key)
  if (cached) return cached
  const texture = countTexture(flop)
  TEXTURES.set(key, texture)
  return texture
}

/** Das Auszählen kostet einige Millisekunden, deshalb Ergebnisse je Flop merken. */
const TEXTURES = new Map<string, Texture>()

function countTexture(flop: readonly Card[]): Texture {
  const live = deckWithout(flop)
  let hits = 0
  let flush = 0
  let straight = 0
  let total = 0
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      total++
      const hole = [live[i], live[j]]
      const cat = categoryOf(evaluate([...hole, ...flop]))
      if (cat >= STRAIGHT) {
        hits++
        if (cat === STRAIGHT) straight++
        else flush++
        continue
      }
      const d = drawOuts(hole, flop)
      if (d.outs.length >= 8) hits++
      if (d.flush.length >= 9) flush++
      if (d.straight.length >= 8) straight++
    }
  }
  const suitCount = maxSuitCount(flop)
  const density = hits / total
  return {
    suits: suitCount === 3 ? 'monotone' : suitCount === 2 ? 'two-tone' : 'rainbow',
    paired: isPaired(flop),
    high: Math.max(...flop.map((c) => c >> 2)),
    density,
    flushDensity: flush / total,
    straightDensity: straight / total,
    cls: density < DRY_MAX ? 'dry' : density < WET_MIN ? 'medium' : 'wet',
  }
}

// ---------- Hand-Kategorie ----------

export type HandCategory = 'monster' | 'strong' | 'medium' | 'draw' | 'air'

export interface HandStrength {
  category: HandCategory
  /** Kurzname, z. B. "Set", "Top Pair, guter Kicker", "Flush Draw". */
  label: string
  /** Outs auf Straight oder Flush mit der nächsten Karte (0 am River). */
  outs: number
}

/** Ab diesem Kicker (Dame) gilt Top Pair als stark. */
export const GOOD_KICKER = 10

function drawLabel(d: DrawOuts): string {
  if (d.flush.length >= 9 && d.straight.length >= 3) return 'Flush Draw + Straight Draw'
  if (d.flush.length >= 9) return 'Flush Draw'
  if (d.straight.length >= 8) return 'Open-Ended Straight Draw'
  if (d.outs.length >= 8) return 'Kombi-Draw'
  if (d.outs.length >= 3) return 'Gutshot'
  return ''
}

/**
 * Ordnet eine Hand auf Flop, Turn oder River ein [Coach, vereinfachte Heuristik]:
 * Monster (Two Pair mit beiden Karten, Set, Trips, Straight oder besser) · stark (Overpair, Top Pair mit gutem Kicker)
 * · Medium (jedes schwächere Paar) · Draw (kein Paar, aber 8+ Outs) · Air.
 */
export function handStrength(hole: readonly Card[], board: readonly Card[]): HandStrength {
  const all = [...hole, ...board]
  const cat = categoryOf(evaluate(all))
  const [h1, h2] = [hole[0] >> 2, hole[1] >> 2]
  const boardRanks = board.map((c) => c >> 2)
  const distinct = [...new Set(boardRanks)].sort((a, b) => b - a)
  const onBoard = (r: number): number => boardRanks.filter((x) => x === r).length
  const draws: DrawOuts = board.length < 5 ? drawOuts(hole, board) : { outs: [], flush: [], straight: [] }
  const outs = draws.outs.length
  const made = (category: HandCategory, label: string): HandStrength => ({ category, label, outs })

  // Spielt nur das Board (z. B. Straight auf dem Board), hat Hero nichts Eigenes.
  const boardOnly = board.length === 5 && evaluate(board) === evaluate(all)
  if (cat >= STRAIGHT && !boardOnly) {
    return made('monster', ['Straight', 'Flush', 'Full House', 'Four of a Kind', 'Straight Flush'][cat - STRAIGHT])
  }
  const pocket = h1 === h2
  if (!boardOnly) {
    if (pocket && onBoard(h1) >= 1) return made('monster', 'Set')
    if (!pocket && (onBoard(h1) >= 2 || onBoard(h2) >= 2)) return made('monster', 'Trips')
    if (!pocket && onBoard(h1) >= 1 && onBoard(h2) >= 1) return made('monster', 'Two Pair')
    if (pocket) {
      if (h1 > distinct[0]) return made('strong', 'Overpair')
      return made('medium', h1 > distinct[distinct.length - 1] ? 'Pocket Pair unter der Top Card' : 'Underpair')
    }
    const paired = onBoard(h1) >= 1 ? h1 : onBoard(h2) >= 1 ? h2 : -1
    if (paired >= 0) {
      const kicker = paired === h1 ? h2 : h1
      if (paired === distinct[0]) {
        return kicker >= GOOD_KICKER ? made('strong', 'Top Pair, guter Kicker') : made('medium', 'Top Pair, schwacher Kicker')
      }
      return made('medium', paired === distinct[1] ? 'Second Pair' : 'Bottom Pair')
    }
  }
  if (outs >= 8) return { category: 'draw', label: drawLabel(draws), outs }
  const overcards = h1 > distinct[0] && h2 > distinct[0]
  const weak = drawLabel(draws)
  return { category: 'air', label: weak ? (overcards ? `${weak} + Overcards` : weak) : overcards ? 'zwei Overcards' : 'nichts', outs }
}

/** Anteil der Combos einer Range, die auf diesem Board ein Monster halten (Nut-Vorteil). */
export function monsterShare(combos: readonly (readonly [Card, Card])[], board: readonly Card[]): number {
  if (combos.length === 0) return 0
  let n = 0
  for (const combo of combos) {
    const cat = categoryOf(evaluate([...combo, ...board]))
    // Schneller Vorfilter: unter Two Pair gibt es kein Monster.
    if (cat >= 2 && handStrength(combo, board).category === 'monster') n++
  }
  return n / combos.length
}
