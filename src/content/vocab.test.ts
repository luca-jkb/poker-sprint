import { describe, expect, it } from 'vitest'
import { drawOuts, handStrength } from '../engine/analysis'
import { type Card, rankOf, suitOf } from '../engine/cards'
import { CATEGORY_NAMES, HIGH_CARD, categoryOf, describeScore, evaluate } from '../engine/evaluator'
import { mulberry32 } from '../engine/rng'
import { bossSession, examSession } from '../learn/session'
import { GLOSSARY } from './glossary'
import { ALL_DRILLS, ALL_LESSONS, MODULES, makeItem } from './registry'
import type { Difficulty, Item, ModuleId } from './types'
import { ALIASES, PICTURES, VOCAB, fiveOf, meaningOf, wordsOf } from './vocab'

const MODULE_IDS: ModuleId[] = [1, 2, 3, 4, 5, 6, 7]
const LEVELS: Difficulty[] = [1, 2, 3]
const SEEDS = Array.from({ length: 60 }, (_, i) => i * 7717 + 5)
const allWords = MODULE_IDS.flatMap((m) => wordsOf(m).map((w) => w.word))

/** Das gefragte Wort einer Vokabel-Aufgabe. */
const wordOf = (item: Item): string => {
  if (item.solution.kind !== 'choice') throw new Error('Vokabeln sind Auswahl-Aufgaben')
  return item.solution.id
}
const optionIds = (item: Item): string[] => (item.input.kind === 'choice' ? item.input.options.map((o) => o.id) : [])

describe('Wortlisten', () => {
  it('jedes Glossar-Wort gehört zu genau einem Modul oder ist ein Zweitname', () => {
    expect(new Set(allWords).size).toBe(allWords.length)
    expect([...allWords, ...ALIASES].sort()).toEqual(Object.keys(GLOSSARY).sort())
  })

  it('keine Erklärung verrät ihr eigenes Wort, und innerhalb eines Moduls ist jede Erklärung eindeutig', () => {
    for (const m of MODULE_IDS) {
      const meanings = wordsOf(m).map((w) => meaningOf(w.word))
      expect(new Set(meanings).size).toBe(meanings.length)
    }
    for (const word of allWords) expect(meaningOf(word).toLowerCase(), word).not.toContain(word.toLowerCase())
  })

  it('jedes Modul hat genug Wörter für vier Antworten, auch auf Stufe 1', () => {
    for (const m of MODULE_IDS) expect(wordsOf(m, 1).length).toBeGreaterThanOrEqual(8)
  })

  it('Modul 1, Stufe 1: nur Wörter aus der Lektion „Die ersten Wörter“', () => {
    const lesson = ALL_LESSONS.find((l) => l.id === 'm1-woerter')!
    const text = lesson.cards
      .flatMap((c) => (c.kind === 'concept' ? [...c.body, c.rule, ...(c.scene?.groups ?? []).map((g) => g.label), ...(c.scene?.hands ?? []).map((h) => h.label)] : []))
      .join(' ')
    for (const { word } of wordsOf(1, 1)) expect(text, word).toContain(word)
    expect(wordsOf(1, 2).length).toBeGreaterThan(wordsOf(1, 1).length)
  })
})

describe('Vokabel-Drills', () => {
  it('jedes Modul beginnt mit seinem Vokabel-Drill; er zählt nicht für Boss-Test und Prüfung', () => {
    for (const m of MODULES) {
      expect(m.drills[0].id).toBe(`m${m.id}-vokabeln`)
      expect(m.drills[0].context).toBe(m.context)
      expect(bossSession(m).slots!.some((s) => s.drillId.endsWith('-vokabeln'))).toBe(false)
    }
    expect(examSession(ALL_DRILLS).slots!.some((s) => s.drillId.endsWith('-vokabeln'))).toBe(false)
  })

  it.each(MODULE_IDS.flatMap((m) => LEVELS.map((l) => [m, l] as const)))('Modul %i Stufe %i: gefragt wird ein Wort des Moduls, ohne Tooltip in der Frage', async (m, level) => {
    const pool = wordsOf(m, level).map((w) => w.word)
    const asked = new Set<string>()
    for (const seed of SEEDS) {
      const item = await makeItem(`m${m}-vokabeln`, seed, level)
      const word = wordOf(item)
      asked.add(word)
      expect(pool).toContain(word)
      expect(item.plainPrompt).toBe(true)
      for (const id of optionIds(item)) expect(Object.keys(GLOSSARY)).toContain(id)
      expect(optionIds(item).length).toBeGreaterThanOrEqual(3)
      // Die Auflösung nennt das Wort und seine Erklärung, auch nach einer falschen Antwort.
      const wrong = optionIds(item).find((id) => id !== word)!
      const grade = item.grade({ kind: 'choice', id: wrong })
      expect(grade.headline).toBe(`${word}.`)
      expect(grade.explanation.startsWith(meaningOf(word))).toBe(true)
      expect(grade.explanation).toContain(`„${wrong}“`)
      // Frage nach der Bedeutung: Das Wort steht in der Frage, die Antworten sind Erklärungen (und umgekehrt).
      if (item.input.kind === 'choice' && !item.scene) {
        const labels = item.input.options.map((o) => o.label)
        if (item.prompt.startsWith('Was bedeutet')) expect(labels).toEqual(optionIds(item).map(meaningOf))
        else {
          expect(labels).toEqual(optionIds(item))
          expect(item.prompt).toContain(meaningOf(word))
        }
      }
    }
    expect(asked.size).toBeGreaterThan(pool.length / 2)
  })

  it('Stufe 1 fragt nach der Bedeutung, Stufe 2 nach dem Wort, Stufe 3 mischt', async () => {
    const forward = async (level: Difficulty): Promise<number> => {
      let n = 0
      for (const seed of SEEDS) if ((await makeItem('m6-vokabeln', seed, level)).prompt.startsWith('Was bedeutet')) n++
      return n
    }
    expect(await forward(1)).toBe(SEEDS.length)
    expect(await forward(2)).toBe(0)
    const mixed = await forward(3)
    expect(mixed).toBeGreaterThan(10)
    expect(mixed).toBeLessThan(SEEDS.length - 10)
  })

  it('Stufe 3: die falschen Antworten kommen zuerst aus derselben Wortgruppe', async () => {
    for (const seed of SEEDS) {
      const item = await makeItem('m7-vokabeln', seed, 3)
      const group = VOCAB[7].find((g) => g.words.includes(wordOf(item)))!
      const sameGroup = optionIds(item).filter((id) => group.words.includes(id)).length
      expect(sameGroup).toBe(Math.min(4, group.words.length))
    }
  })
})

describe('Bilder zu den Vokabeln', () => {
  it('fünf Karten bilden genau die genannte Kombination', () => {
    const names = [...CATEGORY_NAMES, 'Royal Flush']
    for (const name of names) {
      for (let seed = 1; seed <= 40; seed++) {
        const cards = fiveOf(mulberry32(seed * 31), name)
        const score = evaluate(cards)
        expect(new Set(cards).size, name).toBe(5)
        expect(name === 'Royal Flush' ? describeScore(score) : CATEGORY_NAMES[categoryOf(score)], name).toBe(name)
        if (name === 'Straight Flush') expect(describeScore(score)).not.toBe('Royal Flush')
      }
    }
  })

  const pictureOf = (word: string) => PICTURES.find((p) => p.words.includes(word))
  const check: Record<string, (item: Item, word: string) => void> = {
    'Was ist hier hervorgehoben?': (item, word) => {
      const [hand, middle] = item.scene!.hands!
      const expected: Record<string, Card[]> = {
        'Hole Cards': hand.cards,
        Board: middle.cards,
        Flop: middle.cards.slice(0, 3),
        Turn: [middle.cards[3]],
        River: [middle.cards[4]],
      }
      expect(hand.cards).toHaveLength(2)
      expect(middle.cards).toHaveLength(5)
      expect(new Set([...hand.cards, ...middle.cards]).size).toBe(7)
      expect(item.scene!.glow).toEqual(expected[word])
      // Das Wort „Board“ steht nicht schon als Beschriftung im Bild.
      expect(item.scene!.board).toBeUndefined()
    },
    'Wie heißt diese Kombination?': (item, word) => {
      const score = evaluate(item.scene!.hands![0].cards)
      expect(word === 'Royal Flush' ? describeScore(score) : CATEGORY_NAMES[categoryOf(score)]).toBe(word)
      // Zur Auswahl steht keine schwächere Kombination, die in den Karten ebenfalls steckt.
      const cards = item.scene!.hands![0].cards
      const counts = cards.map((c) => cards.filter((x) => rankOf(x) === rankOf(c)).length)
      const others = optionIds(item).filter((id) => id !== word)
      if (Math.max(...counts) >= 2) expect(others).not.toContain('One Pair')
      if (Math.max(...counts) >= 3) expect(others).not.toContain('Three of a Kind')
      if (categoryOf(score) === 8) for (const part of ['Straight Flush', 'Flush', 'Straight']) expect(others).not.toContain(part)
    },
    'Welches Wort passt zu dieser Starthand?': (item, word) => {
      const [a, b] = item.scene!.hands![0].cards
      const fits: Record<string, boolean> = {
        Suited: suitOf(a) === suitOf(b),
        Offsuit: suitOf(a) !== suitOf(b),
        'Pocket Pair': rankOf(a) === rankOf(b),
        Broadway: rankOf(a) >= 8 && rankOf(b) >= 8,
        Connector: Math.abs(rankOf(a) - rankOf(b)) === 1,
      }
      // Genau eine der angebotenen Antworten trifft zu.
      expect(optionIds(item).filter((id) => fits[id])).toEqual([word])
    },
    'Was hältst du hier am Flop?': (item, word) => {
      const hole = item.scene!.hands![0].cards
      const flop = item.scene!.board!
      expect(flop).toHaveLength(3)
      const d = drawOuts(hole, flop)
      const over = hole.every((h) => flop.every((f) => rankOf(h) > rankOf(f)))
      const pairs = categoryOf(evaluate([...hole, ...flop])) > HIGH_CARD
      const ranks = new Set([...hole, ...flop].map(rankOf))
      const has = (...rs: number[]): boolean => rs.every((r) => ranks.has(r))
      const draws: Record<string, () => void> = {
        'Flush Draw': () => {
          expect([d.flush.length, d.straight.length, over, pairs]).toEqual([9, 0, false, false])
          expect(suitOf(hole[0])).toBe(suitOf(hole[1]))
        },
        OESD: () => {
          expect([d.flush.length, d.straight.length, over, pairs]).toEqual([0, 8, false, false])
          // Vier Karten in Folge, kein doppelter Gutshot.
          expect([...ranks].some((r) => has(r, r + 1, r + 2, r + 3))).toBe(true)
        },
        Gutshot: () => {
          expect([d.flush.length, d.straight.length, over, pairs]).toEqual([0, 4, false, false])
          // Die Lücke liegt in der Mitte: Der fehlende Rang hat beide Nachbarn.
          const missing = rankOf(d.straight[0])
          expect(has(missing - 1, missing + 1)).toBe(true)
        },
        Overcards: () => expect([d.outs.length, over, pairs]).toEqual([0, true, false]),
      }
      if (draws[word]) {
        // Beide Hole Cards gehören zum Draw: Mit nur einer von ihnen bringt kein Out die Straight oder den Flush.
        for (const out of d.outs) for (const h of hole) expect(categoryOf(evaluate([h, ...flop, out]))).toBeLessThan(4)
        return draws[word]()
      }
      const label = handStrength(hole, flop).label
      if (word === 'Air') expect(label).toBe('nichts')
      else expect(label.startsWith(word)).toBe(true)
    },
  }

  it.each([1, 2, 3, 4] as ModuleId[])('Modul %i: jedes Bild zeigt das gefragte Wort, und jedes Bild-Wort kommt als Bild-Frage vor', async (m) => {
    const seen = new Set<string>()
    for (const level of LEVELS) {
      for (let seed = 1; seed <= 500; seed++) {
        const item = await makeItem(`m${m}-vokabeln`, seed * 3, level)
        const word = wordOf(item)
        const picture = pictureOf(word)
        if (item.scene) {
          expect(item.prompt).toBe(picture!.ask)
          for (const id of optionIds(item)) expect(picture!.words).toContain(id)
          check[item.prompt](item, word)
          seen.add(word)
        } else {
          // Text-Frage: Gibt es zum Wort ein Bild, steht es in der Auflösung.
          expect(item.grade(item.solution).reveal !== undefined).toBe(picture !== undefined)
        }
      }
    }
    const askable = PICTURES.filter((p) => p.ask).flatMap((p) => p.words)
    for (const { word } of wordsOf(m)) if (askable.includes(word)) expect(seen, word).toContain(word)
  })

  it('Positionen: die Auflösung zeigt den Platz am Tisch', async () => {
    const seat: Record<string, string> = { UTG: 'UTG', HJ: 'HJ', CO: 'CO', Button: 'BTN', 'Small Blind': 'SB', 'Big Blind': 'BB' }
    const found = new Set<string>()
    for (let seed = 1; seed <= 400; seed++) {
      const item = await makeItem('m1-vokabeln', seed, 3)
      const word = wordOf(item)
      if (!seat[word]) continue
      expect(item.scene).toBeUndefined()
      expect(item.grade(item.solution).reveal!.seats!.find((s) => s.hero)!.pos).toBe(seat[word])
      found.add(word)
    }
    expect(found.size).toBe(6)
  })
})
