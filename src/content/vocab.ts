import { type DrawOuts, drawOuts, handStrength, isPaired } from '../engine/analysis'
import type { Position } from '../engine/betting'
import { type Card, makeCard, rankOf, suitOf } from '../engine/cards'
import { FLUSH, HIGH_CARD, STRAIGHT, categoryOf, evaluate } from '../engine/evaluator'
import { type Rng, chance, pick, randInt, randRange, sample, shuffle } from '../engine/rng'
import { choice } from './build'
import { deal, highFirst, seats, until } from './gen'
import { GLOSSARY } from './glossary'
import type { Concept, Context, Difficulty, DrillType, ItemBody, ModuleId, Scene } from './types'

/**
 * Vokabeln: Jedes Modul hat einen Drill mit genau seinen Wörtern. Die Erklärungen kommen aus dem Glossar,
 * die Bilder (Karten, Board, Tisch) werden wie überall zur Laufzeit erzeugt.
 */

/** Wörter, die man leicht verwechselt, stehen in einer Gruppe. `from` = erst ab dieser Stufe (sonst ab Stufe 1). */
export interface WordGroup {
  words: string[]
  from?: Difficulty
}

export const VOCAB: Record<ModuleId, WordGroup[]> = {
  1: [
    { words: ['Button', 'Blinds', 'Small Blind', 'Big Blind', 'Pot', 'Stack'] },
    { words: ['Hole Cards', 'Board', 'Preflop', 'Flop', 'Turn', 'River', 'Showdown'] },
    { words: ['Fold', 'Check', 'Call', 'Bet', 'Raise', 'All-in'] },
    { words: ['Royal Flush', 'Straight Flush', 'Four of a Kind', 'Full House', 'Flush', 'Straight', 'Three of a Kind', 'Two Pair', 'One Pair', 'High Card'] },
    // Diese Wörter kommen erst in den Lektionen nach „Die ersten Wörter“ vor.
    { words: ['Position', 'In Position', 'Out of Position', 'UTG', 'HJ', 'CO', 'Effective Stack', 'Kicker', 'Nuts'], from: 2 },
  ],
  2: [
    { words: ['Suited', 'Offsuit', 'Pocket Pair', 'Broadway', 'Connector'] },
    { words: ['Range', 'Combo', 'Card Removal'] },
    { words: ['Limp', 'Open-Raise', 'Iso-Raise', '3-Bet', '4-Bet', 'Steal', 'Walk'] },
  ],
  3: [
    { words: ['Equity', 'Pot Odds', 'Implied Odds', 'Fold Equity', 'EV'] },
    { words: ['Outs', 'Draw', 'Flush Draw', 'OESD', 'Gutshot', 'Overcards', 'Semi-Bluff'] },
  ],
  4: [
    { words: ['Textur', 'Range-Vorteil', 'Nut-Vorteil'] },
    { words: ['C-Bet', 'Value Bet', 'Bluff'] },
    { words: ['Overpair', 'Top Pair', 'Set', 'Trips', 'Air'] },
  ],
  5: [
    { words: ['GTO', 'Nash-Gleichgewicht', 'Exploitability', 'MDF', 'Indifferenz', 'Polarisiert', 'Regret Matching', 'CFR'] },
    { words: ['Bluff-Catcher', 'Thin Value', 'Showdown Value', 'Barrel', 'Overbet', 'Blocker'] },
  ],
  6: [
    { words: ['MTT', 'SnG', 'Ante', 'Bubble', 'ICM', 'M-Ratio'] },
    { words: ['Push/Fold', 'Push', 'Re-Steal', 'Gap', 'Set-Mining', 'Coinflip'] },
  ],
  7: [
    { words: ['VPIP', 'Raise First In', 'HUD', 'Sample Size', 'Exploit'] },
    { words: ['TAG', 'LAG', 'Tight-Passive', 'Calling Machine', 'Fish'] },
    { words: ['Bankroll', 'Buy-in', 'Winrate', 'ROI', 'Kelly', 'Risk of Ruin'] },
  ],
}

/** Zweitnamen und Abkürzungen aus dem Glossar: Sie stecken schon in der Erklärung des Hauptworts. */
export const ALIASES = ['BTN', 'SB', 'BB', 'Quads', 'Out', 'RFI', 'Value-Bet', 'Sit & Go']

/** Eigene Formulierung, wo die Glossar-Erklärung das Wort selbst enthält, denn das würde die Antwort verraten. */
const OWN_WORDING: Record<string, string> = {
  Position: 'Dein Platz in der Reihenfolge: Wer später handelt, sieht mehr.',
  Combo: 'Eine konkrete Zwei-Karten-Kombination, z. B. A♠ K♠.',
  Gap: 'Zum Callen brauchst du eine deutlich stärkere Hand als zum Pushen.',
  Kelly: 'Formel dafür, welchen Anteil der Bankroll man auf eine Wette mit Vorteil setzt.',
}

export const meaningOf = (word: string): string => OWN_WORDING[word] ?? GLOSSARY[word]

// ---------- Bilder ----------

interface Example {
  scene: Scene
  /** Andere Wörter derselben Bild-Gruppe, die auf dieses Beispiel ebenfalls zutreffen; sie stehen nicht zur Auswahl. */
  also?: string[]
}

interface Picture {
  /** Frage zum Bild. Fehlt sie, dient das Bild nur als Auflösung (es trägt die Lösung schon als Beschriftung). */
  ask?: string
  /** Die Wörter, die sich so zeigen lassen; bei einer Bild-Frage stehen sie zur Auswahl. */
  words: string[]
  make: (rng: Rng, word: string, d: Difficulty) => Example
}

/** Hand und Flop. */
const flopSpot = (rng: Rng): { hole: Card[]; flop: Card[] } => {
  const cards = deal(rng, 5)
  return { hole: cards.slice(0, 2), flop: cards.slice(2) }
}
const spotScene = (s: { hole: Card[]; flop: Card[] }): Scene => ({ hands: [{ label: 'Du', cards: highFirst(s.hole) }], board: s.flop })

const STREETS: Record<string, (hole: Card[], board: Card[]) => Card[]> = {
  'Hole Cards': (hole) => hole,
  Board: (_, board) => board,
  Flop: (_, board) => board.slice(0, 3),
  Turn: (_, board) => [board[3]],
  River: (_, board) => [board[4]],
}

/** Stärkere Kombinationen enthalten schwächere: Ein Full House ist kein „Three of a Kind“, auch wenn ein Drilling drinsteckt. */
const CONTAINS: Record<string, string[]> = {
  'Royal Flush': ['Straight Flush', 'Flush', 'Straight'],
  'Straight Flush': ['Flush', 'Straight'],
  'Four of a Kind': ['Three of a Kind', 'Two Pair', 'One Pair'],
  'Full House': ['Three of a Kind', 'Two Pair', 'One Pair'],
  'Three of a Kind': ['One Pair'],
  'Two Pair': ['One Pair'],
}
/** Wie oft die Ränge einer Kombination vorkommen, z. B. Full House = 3 + 2. */
const SHAPES: Record<string, number[]> = {
  'Four of a Kind': [4, 1],
  'Full House': [3, 2],
  'Three of a Kind': [3, 1, 1],
  'Two Pair': [2, 2, 1],
  'One Pair': [2, 1, 1, 1],
}
const RANKS = Array.from({ length: 13 }, (_, r) => r)
const SUITS = [0, 1, 2, 3]

/** Fünf Karten, die genau die genannte Kombination bilden. */
export function fiveOf(rng: Rng, name: string): Card[] {
  const shape = SHAPES[name]
  if (shape) {
    const ranks = sample(rng, RANKS, shape.length)
    return shape.flatMap((n, i) => sample(rng, SUITS, n).map((suit) => makeCard(ranks[i], suit)))
  }
  if (name === 'High Card') {
    return until(
      () => deal(rng, 5),
      (cards) => categoryOf(evaluate(cards)) === HIGH_CARD,
    )
  }
  const suit = randInt(rng, 4)
  if (name === 'Flush') {
    return until(
      () => sample(rng, RANKS, 5).map((r) => makeCard(r, suit)),
      (cards) => categoryOf(evaluate(cards)) === FLUSH,
    )
  }
  // Fünf in Folge: beim Royal Flush bis zum Ass, sonst endet die Reihe darunter (und beginnt nie mit dem Ass als Eins).
  const top = name === 'Royal Flush' ? 12 : randRange(rng, 4, name === 'Straight' ? 12 : 11)
  const run = [0, 1, 2, 3, 4].map((i) => top - i)
  if (name !== 'Straight') return run.map((r) => makeCard(r, suit))
  return until(
    () => run.map((r) => makeCard(r, randInt(rng, 4))),
    (cards) => categoryOf(evaluate(cards)) === STRAIGHT,
  )
}

/** Gleiche Ränge nebeneinander, die größte Gruppe zuerst: So liest man eine Kombination am leichtesten. */
function grouped(cards: readonly Card[]): Card[] {
  const count = (c: Card): number => cards.filter((x) => rankOf(x) === rankOf(c)).length
  return [...cards].sort((a, b) => count(b) - count(a) || rankOf(b) - rankOf(a) || suitOf(b) - suitOf(a))
}

const START: Record<string, (a: Card, b: Card) => boolean> = {
  Suited: (a, b) => suitOf(a) === suitOf(b),
  Offsuit: (a, b) => suitOf(a) !== suitOf(b),
  'Pocket Pair': (a, b) => rankOf(a) === rankOf(b),
  // Zehn (Rang 8) bis Ass.
  Broadway: (a, b) => rankOf(a) >= 8 && rankOf(b) >= 8,
  Connector: (a, b) => Math.abs(rankOf(a) - rankOf(b)) === 1,
}

/** Draws am Flop wie aus dem Lehrbuch: kein Paar, beide Hole Cards gehören dazu, und nur ein Wort trifft zu. */
const DRAWS: Record<string, (hole: Card[], flop: Card[], d: DrawOuts) => boolean> = {
  'Flush Draw': (hole, _, d) => d.flush.length === 9 && d.straight.length === 0 && suitOf(hole[0]) === suitOf(hole[1]),
  // An beiden Enden offen: Die zwei fehlenden Ränge liegen genau fünf auseinander (z. B. 4 und 9 zu 5-6-7-8).
  OESD: (_, __, d) => d.flush.length === 0 && d.straight.length === 8 && new Set(d.straight.map((c) => Math.abs(rankOf(c) - rankOf(d.straight[0])))).has(5),
  // Lücke in der Mitte: Der fehlende Rang hat auf beiden Seiten einen Nachbarn in der Hand.
  Gutshot: (hole, flop, d) =>
    d.flush.length === 0 &&
    d.straight.length === 4 &&
    [-1, 1].every((step) => [...hole, ...flop].some((c) => rankOf(c) === rankOf(d.straight[0]) + step)),
  Overcards: (_, __, d) => d.outs.length === 0,
}
const isDraw = (word: string, hole: Card[], flop: Card[]): boolean => {
  const all = [...hole, ...flop]
  if (isPaired(flop) || categoryOf(evaluate(all)) !== HIGH_CARD) return false
  const over = hole.every((h) => flop.every((f) => rankOf(h) > rankOf(f)))
  if (over !== (word === 'Overcards')) return false
  const d = drawOuts(hole, flop)
  // Jedes Out braucht beide Hole Cards, nicht eine einzelne Karte zu vier passenden auf dem Board.
  return DRAWS[word](hole, flop, d) && d.outs.every((c) => hole.every((h) => categoryOf(evaluate([h, ...flop, c])) < STRAIGHT))
}

/** Namen aus der Hand-Analyse der Engine zu jedem Wort. */
const MADE: Record<string, string[]> = {
  Overpair: ['Overpair'],
  'Top Pair': ['Top Pair, guter Kicker', 'Top Pair, schwacher Kicker'],
  Set: ['Set'],
  Trips: ['Trips'],
  Air: ['nichts'],
}

const SEAT: Record<string, Position> = { UTG: 'UTG', HJ: 'HJ', CO: 'CO', Button: 'BTN', 'Small Blind': 'SB', 'Big Blind': 'BB' }

export const PICTURES: Picture[] = [
  {
    ask: 'Was ist hier hervorgehoben?',
    words: Object.keys(STREETS),
    make: (rng, word) => {
      const cards = deal(rng, 7)
      const hole = highFirst(cards.slice(0, 2))
      const board = cards.slice(2)
      // Die Mitte heißt hier bewusst nicht „Board“, denn das Wort ist eine der Antworten.
      return { scene: { hands: [{ label: 'Deine Hand', cards: hole }, { label: 'Tischmitte', cards: board }], glow: STREETS[word](hole, board) } }
    },
  },
  {
    ask: 'Wie heißt diese Kombination?',
    words: ['Royal Flush', 'Straight Flush', ...Object.keys(SHAPES), 'Flush', 'Straight', 'High Card'],
    make: (rng, word, d) => {
      const cards = fiveOf(rng, word)
      // Auf der höchsten Stufe liegen die Karten ungeordnet.
      return { scene: { hands: [{ label: 'Fünf Karten', cards: d === 3 ? shuffle(rng, cards) : grouped(cards) }] }, also: CONTAINS[word] }
    },
  },
  {
    ask: 'Welches Wort passt zu dieser Starthand?',
    words: Object.keys(START),
    make: (rng, word) => {
      // Ein Paar steht nur für „Pocket Pair“, niemand nennt 7-7 offsuit.
      const [a, b] = until(
        () => deal(rng, 2),
        ([x, y]) => START[word](x, y) && (word === 'Pocket Pair' || !START['Pocket Pair'](x, y)),
      )
      return { scene: { hands: [{ label: 'Starthand', cards: highFirst([a, b]) }] }, also: Object.keys(START).filter((w) => w !== word && START[w](a, b)) }
    },
  },
  {
    ask: 'Was hältst du hier am Flop?',
    words: Object.keys(DRAWS),
    make: (rng, word) => ({ scene: spotScene(until(() => flopSpot(rng), (s) => isDraw(word, s.hole, s.flop))) }),
  },
  {
    ask: 'Was hältst du hier am Flop?',
    words: Object.keys(MADE),
    make: (rng, word) => ({
      scene: spotScene(
        until(
          () => flopSpot(rng),
          ({ hole, flop }) => {
            if (isPaired(flop) !== (word === 'Trips')) return false
            // „Air“ ist auch kein Ass oder König hoch: Das hätte noch etwas Showdown-Wert.
            if (word === 'Air' && hole.some((c) => rankOf(c) >= 11)) return false
            const strength = handStrength(hole, flop)
            // Kein zusätzlicher Draw im Bild. (Bei Set und Trips zählt die Engine die Karten zum Full House als Outs.)
            return MADE[word].includes(strength.label) && (word === 'Set' || word === 'Trips' || strength.outs === 0)
          },
        ),
      ),
    }),
  },
  {
    words: Object.keys(SEAT),
    make: (_, word) => ({ scene: { seats: seats(SEAT[word]) } }),
  },
]

// ---------- Aufgaben ----------

/** Die Wörter eines Moduls auf einer Stufe, jeweils mit der Nummer ihrer Gruppe. */
export function wordsOf(moduleId: ModuleId, d: Difficulty = 3): { word: string; group: number }[] {
  return VOCAB[moduleId].flatMap((g, group) => ((g.from ?? 1) <= d ? g.words.map((word) => ({ word, group })) : []))
}

function vocabItem(rng: Rng, moduleId: ModuleId, d: Difficulty): ItemBody {
  const pool = wordsOf(moduleId, d)
  const { word, group } = pick(rng, pool)
  const meaning = meaningOf(word)
  const picture = PICTURES.find((p) => p.words.includes(word))
  // Wo es ein Bild gibt, kommt öfter das Bild als der Text.
  const asPicture = picture?.ask !== undefined && chance(rng, 0.6)
  // Als Auflösung einer Text-Frage ist das Bild immer geordnet (Stufe 1).
  const example = picture?.make(rng, word, asPicture ? d : 1)

  if (picture?.ask && example && asPicture) {
    const wrong = sample(
      rng,
      picture.words.filter((w) => w !== word && !example.also?.includes(w)),
      3,
    )
    return choice({
      prompt: picture.ask,
      plainPrompt: true,
      scene: example.scene,
      options: shuffle(rng, [word, ...wrong]).map((w) => ({ id: w, label: w })),
      correct: word,
      explain: (chosen, correct) => (correct || chosen === null ? meaning : `${meaning} „${chosen}“ bedeutet: ${meaningOf(chosen)}`),
    })
  }

  // Stufe 1 fragt nach der Bedeutung, Stufe 2 nach dem Wort, Stufe 3 mischt beides.
  const forward = d === 1 || (d === 3 && chance(rng, 0.5))
  const others = pool.filter((w) => w.word !== word)
  const near = shuffle(rng, others.filter((w) => w.group === group))
  const far = shuffle(rng, others.filter((w) => w.group !== group))
  // Auf Stufe 3 stehen zuerst die Wörter derselben Gruppe zur Auswahl, die verwechselt man am leichtesten.
  const wrong = (d === 3 ? [...near, ...far] : [...far, ...near]).slice(0, 3).map((w) => w.word)
  return choice({
    prompt: forward ? `Was bedeutet „${word}“?` : `Welches Wort passt? ${meaning}`,
    plainPrompt: true,
    options: shuffle(rng, [word, ...wrong]).map((w) => ({ id: w, label: forward ? meaningOf(w) : w })),
    correct: word,
    headline: word,
    explain: (chosen, correct) => {
      if (correct || chosen === null) return meaning
      return forward ? `${meaning} Deine Antwort beschreibt „${chosen}“.` : `${meaning} „${chosen}“ bedeutet: ${meaningOf(chosen)}`
    },
    reveal: example?.scene,
  })
}

export const vocabConcept = (moduleId: ModuleId): Concept => ({ id: `m${moduleId}-vokabeln`, moduleId, title: 'Vokabeln' })

/** Der Vokabel-Drill eines Moduls. Er zählt nicht für Boss-Test und Prüfung. */
export function vocabDrill(moduleId: ModuleId, context: Context): DrillType {
  return {
    id: `m${moduleId}-vokabeln`,
    moduleId,
    title: 'Vokabel-Trainer',
    goal: 'Die Wörter dieses Moduls sicher kennen, am besten vor den anderen Drills.',
    levels: ['Wort → Bedeutung, dazu Bilder', 'Bedeutung → Wort', 'Beide Richtungen, mit Wörtern, die man leicht verwechselt'],
    concepts: [`m${moduleId}-vokabeln`],
    context,
    sources: ['Coach'],
    feedbackTemplate: 'Flop. Die ersten drei Gemeinschaftskarten und die Setzrunde danach.',
    speedTargetMs: 5000,
    inTests: false,
    generate: (rng, d) => vocabItem(rng, moduleId, d),
  }
}
