import { describe, expect, it } from 'vitest'
import type { Card } from '../engine/cards'
import { HIGH_CARD, categoryOf, describeScore, evaluate } from '../engine/evaluator'
import { allCombos } from '../engine/equity'
import { RANKING_LADDER } from './rankings'
import { parseRange, rangeCombos } from '../engine/ranges'
import { ALL_DRILLS, ALL_LESSONS, makeItem } from './registry'
import type { Difficulty, Item, Scene } from './types'

/**
 * Die Bilder müssen zu den Aufgaben passen: hervorgehobene Karten bilden wirklich die genannte Hand,
 * gezeigte Outs sind wirklich Outs, und die Kartenzahl stimmt mit den Zahlen der Aufgabe überein.
 */
const SEEDS = Array.from({ length: 30 }, (_, i) => i * 104_729 + 3)
const LEVELS: Difficulty[] = [1, 2, 3]
const cardsOf = (scene: Scene | undefined): { hole: Card[]; board: Card[] } => ({ hole: scene?.hands?.[0].cards ?? [], board: scene?.board ?? [] })
const noDuplicates = (cards: readonly Card[]): boolean => new Set(cards).size === cards.length

describe('Lektionen in Modul 1', () => {
  it('die Rangfolge zeigt jede Kategorie mit einem passenden Beispiel, von stark nach schwach', () => {
    const categories = RANKING_LADDER.map((g) => categoryOf(evaluate(g.cards)))
    expect(categories).toEqual([8, 7, 6, 5, 4, 3, 2, 1, 0])
    for (const g of RANKING_LADDER) expect(noDuplicates(g.cards)).toBe(true)
  })

  it('hervorgehobene Karten sind immer fünf Karten aus Hand und Board', () => {
    let checked = 0
    for (const lesson of ALL_LESSONS) {
      for (const card of lesson.cards) {
        if (card.kind !== 'concept') continue
        for (const scene of [card.scene, card.question?.scene]) {
          if (!scene?.glow) continue
          const shown = [...(scene.hands ?? []).flatMap((h) => h.cards), ...(scene.board ?? [])]
          expect(scene.glow).toHaveLength(5)
          for (const c of scene.glow) expect(shown).toContain(c)
          checked++
        }
      }
    }
    expect(checked).toBeGreaterThanOrEqual(3)
  })
})

describe('Showdown-Speed und Nuts-Finder', () => {
  it.each(LEVELS)('Showdown Stufe %i: hervorgehoben sind die fünf Karten der Gewinnerhand', async (level) => {
    for (const seed of SEEDS) {
      const item = await makeItem('m1-showdown', seed, level)
      const [a, b] = item.scene!.hands!
      const board = item.scene!.board!
      const sa = evaluate([...a.cards, ...board])
      const sb = evaluate([...b.cards, ...board])
      const reveal = item.grade(item.solution).reveal!
      expect(reveal.glow).toHaveLength(5)
      expect(evaluate(reveal.glow!)).toBe(Math.max(sa, sb))
      const winner = sb > sa ? b.cards : a.cards
      for (const c of reveal.glow!) expect([...winner, ...board]).toContain(c)
      expect(reveal.hands!.map((h) => h.note)).toEqual([describeScore(sa), describeScore(sb)])
    }
  })

  it.each(LEVELS)('Nuts-Finder Stufe %i: Antworten sind Karten, die richtige Antwort ist die beste Hand', async (level) => {
    for (const seed of SEEDS.slice(0, 12)) {
      const item = await makeItem('m1-nuts', seed, level)
      if (item.input.kind !== 'choice' || item.solution.kind !== 'choice') throw new Error('Nuts-Finder ist eine Auswahl')
      const board = item.scene!.board!
      const best = Math.max(...allCombos(board).map((c) => evaluate([...c, ...board])))
      for (const o of item.input.options) {
        expect(o.cards).toHaveLength(2)
        expect(noDuplicates([...o.cards!, ...board])).toBe(true)
      }
      const right = item.input.options.find((o) => item.solution.kind === 'choice' && o.id === item.solution.id)!
      expect(evaluate([...right.cards!, ...board])).toBe(best)
      const reveal = item.grade(item.solution).reveal!
      expect(evaluate(reveal.glow!)).toBe(best)
    }
  })
})

describe('Mathe-Quizzes in Modul 3 zeigen Hand und Board', () => {
  /** Jede als Out gezeigte Karte verbessert die Hand in eine höhere Kategorie. */
  function expectRealOuts(scene: Scene | undefined, reveal: Scene | undefined, stated: number): void {
    const { hole, board } = cardsOf(scene)
    expect(hole).toHaveLength(2)
    expect(noDuplicates([...hole, ...board])).toBe(true)
    const outs = (reveal?.groups ?? []).flatMap((g) => g.cards)
    expect(outs).toHaveLength(stated)
    expect(noDuplicates([...hole, ...board, ...outs])).toBe(true)
    const now = categoryOf(evaluate([...hole, ...board]))
    for (const c of outs) expect(categoryOf(evaluate([...hole, ...board, c]))).toBeGreaterThan(now)
    // Lehrbuch-Draws: Ohne Paar braucht jedes Out beide Hole Cards (kein Draw mit nur einer Karte).
    if (now === HIGH_CARD) {
      for (const c of outs) for (const h of hole) expect(categoryOf(evaluate([h, ...board, c]))).toBeLessThan(4)
    }
  }
  const statedOuts = (scene: Scene | undefined): number => Number.parseInt(scene!.facts!.find(([k]) => k === 'Outs')![1], 10)

  it.each(LEVELS)('Outs-Counter Stufe %i: die Auflösung zeigt genau die gezählten Karten', async (level) => {
    for (const seed of SEEDS) {
      const item = await makeItem('m3-outs', seed, level)
      if (item.solution.kind !== 'number') throw new Error('Outs-Counter ist eine Zahl')
      const shown = item.grade(item.solution).reveal!.groups!.flatMap((g) => g.cards)
      expect(shown).toHaveLength(item.solution.value)
      expect(noDuplicates(shown)).toBe(true)
    }
  })

  it.each(['m3-semibluff', 'm3-implied'].flatMap((id) => LEVELS.map((l) => [id, l] as const)))('%s Stufe %i: Karten und Outs passen zusammen', async (id, level) => {
    for (const seed of SEEDS) {
      const item = await makeItem(id, seed, level)
      expect(item.scene!.board).toHaveLength(4) // Turn
      expectRealOuts(item.scene, item.grade(item.solution).reveal, statedOuts(item.scene))
    }
  })

  it('Call-or-Fold Stufe 1: ein Draw ohne Paar, die Equity ist die Trefferchance', async () => {
    const answers = new Set<string>()
    for (const seed of SEEDS) {
      const item = await makeItem('m3-callfold', seed, 1)
      const { hole, board } = cardsOf(item.scene)
      expect(categoryOf(evaluate([...hole, ...board]))).toBe(HIGH_CARD)
      expectRealOuts(item.scene, item.grade(item.solution).reveal, statedOuts(item.scene))
      expect(item.prompt.startsWith(board.length === 3 ? 'Flop' : 'Turn')).toBe(true)
      if (item.solution.kind === 'choice') answers.add(item.solution.id)
    }
    expect([...answers].sort()).toEqual(['call', 'fold']) // beide Antworten kommen vor
  })

  it.each(LEVELS)('Fold-Equity-Rechner Stufe %i: eine River-Hand ohne Treffer', async (level) => {
    for (const seed of SEEDS) {
      const item = await makeItem('m3-foldequity', seed, level)
      const { hole, board } = cardsOf(item.scene)
      expect(board).toHaveLength(5)
      expect(categoryOf(evaluate([...hole, ...board]))).toBe(HIGH_CARD)
    }
  })
})

describe('Alle Bilder sind in sich stimmig', () => {
  const shownCards = (scene: Scene): Card[] => [...(scene.hands ?? []).flatMap((h) => h.cards), ...(scene.board ?? [])]
  function checkScene(scene: Scene | undefined, where: string): void {
    if (!scene) return
    // Hände und Board eines Bildes teilen sich ein Deck; nur Bilder mit mehreren unabhängigen Beispielen sind ausgenommen.
    if (scene.board) expect(noDuplicates(shownCards(scene)), `doppelte Karte: ${where}`).toBe(true)
    for (const c of scene.glow ?? []) expect(shownCards(scene), `hervorgehobene Karte fehlt: ${where}`).toContain(c)
    for (const g of scene.groups ?? []) {
      expect(g.cards.length, `leere Gruppe: ${where}`).toBeGreaterThan(0)
      if (g.pairs) {
        expect(g.cards.length % 2).toBe(0)
        for (const i of g.crossed ?? []) expect(i).toBeLessThan(g.cards.length / 2)
      }
    }
    if (scene.seats) expect(scene.seats.filter((x) => x.hero).length, `genau ein hervorgehobener Sitz: ${where}`).toBe(1)
  }

  it.each(ALL_DRILLS.map((d) => d.id))('%s', async (id) => {
    for (const level of LEVELS) {
      for (const seed of SEEDS.slice(0, 12)) {
        const item: Item = await makeItem(id, seed, level)
        checkScene(item.scene, `${item.id} Frage`)
        checkScene(item.grade(item.solution).reveal, `${item.id} Auflösung`)
        if (item.input.kind === 'choice') for (const o of item.input.options) if (o.cards) expect(noDuplicates(o.cards)).toBe(true)
      }
    }
  })

  it('Lektionen: Bilder ohne doppelte Karten, hervorgehobene Karten sind sichtbar', () => {
    let pictures = 0
    for (const lesson of ALL_LESSONS) {
      for (const card of lesson.cards) {
        const scenes = card.kind === 'concept' ? [card.scene, card.question?.scene] : card.kind === 'worked' ? [card.scene] : []
        for (const scene of scenes) {
          if (!scene) continue
          pictures++
          checkScene(scene, `${lesson.id} · ${card.title}`)
        }
      }
    }
    expect(pictures).toBeGreaterThanOrEqual(30)
  })
})

describe('Combos, Blocker und Ranges als Bild', () => {
  const left = (scene: Scene | undefined): number => (scene?.groups ?? []).reduce((a, g) => a + g.cards.length / 2 - (g.crossed?.length ?? 0), 0)

  it.each([1, 2] as Difficulty[])('Combo-Counter Stufe %i: Beispiel-Combo in der Frage, alle Combos in der Auflösung', async (level) => {
    for (const seed of SEEDS) {
      const item = await makeItem('m2-combos', seed, level)
      if (item.solution.kind !== 'number') throw new Error('Zahl erwartet')
      const text = /„(.+)“/.exec(item.prompt)![1]
      const range = parseRange(text)
      const example = item.scene!.hands![0].cards
      expect(rangeCombos(range).some((c) => example.includes(c[0]) && example.includes(c[1]))).toBe(true)
      const reveal = item.grade(item.solution).reveal!
      if (reveal.groups) expect(left(reveal)).toBe(item.solution.value)
      else expect([...reveal.grid!.classes].sort()).toEqual([...range].sort())
    }
  })

  it('Combo-Counter Stufe 3 und Blocker-Quiz Stufe 1: gestrichene Combos passen zur Lösung', async () => {
    for (const seed of SEEDS) {
      const blocker = await makeItem('m5-blocker', seed, 1)
      if (blocker.solution.kind !== 'number') throw new Error('Zahl erwartet')
      expect(left(blocker.grade(blocker.solution).reveal)).toBe(blocker.solution.value)

      const combos = await makeItem('m2-combos', seed, 3)
      const reveal = combos.grade(combos.solution).reveal!
      // Gezeigt werden nur die betroffenen Hände, jede hat mindestens eine gestrichene Combo.
      expect(reveal.groups!.length).toBeGreaterThan(0)
      for (const g of reveal.groups!) expect(g.crossed!.length).toBeGreaterThan(0)
    }
  })

  it('Blocker-Quiz Stufe 2 und 3: Antworten sind Karten', async () => {
    for (const level of [2, 3] as Difficulty[]) {
      for (const seed of SEEDS.slice(0, 12)) {
        const item = await makeItem('m5-blocker', seed, level)
        if (item.input.kind !== 'choice') throw new Error('Auswahl erwartet')
        // Die Antworten sind Alternativen: Jede für sich muss mit dem Board ein gültiges Blatt ergeben.
        for (const o of item.input.options) {
          expect(o.cards).toHaveLength(2)
          expect(noDuplicates([...o.cards!, ...item.scene!.board!])).toBe(true)
        }
      }
    }
  })

  it('Range-%-Schätzer: das Raster in der Frage verrät die Lösung nicht', async () => {
    for (const level of LEVELS) {
      for (const seed of SEEDS.slice(0, 15)) {
        const item = await makeItem('m2-percent', seed, level)
        if (item.scene?.grid) expect(item.scene.grid.hideStats).toBe(true)
        const picture = item.scene?.grid ?? item.grade(item.solution).reveal?.grid
        expect(picture, `Raster fehlt: ${item.id}`).toBeDefined()
      }
    }
  })
})

describe('Beispielhände zu abstrakten Begriffen', () => {
  it.each(LEVELS)('River-Entscheider Stufe %i: Hand und Board passen zum Begriff', async (level) => {
    for (const seed of SEEDS) {
      const item = await makeItem('m5-river', seed, level)
      const { hole, board } = cardsOf(item.scene)
      expect(board).toHaveLength(5)
      const cat = categoryOf(evaluate([...hole, ...board]))
      if (/du hast nichts/i.test(item.prompt)) expect(cat).toBe(HIGH_CARD)
      else expect(cat).toBe(1) // Bluff-Catcher und mittelstarke Hand: genau ein Paar
    }
  })

  it('Exploit-Quiz: Nuts sind wirklich die Nuts, ein Full House ist eines', async () => {
    const seen = new Set<string>()
    for (const level of [2, 3] as Difficulty[]) {
      for (const seed of SEEDS) {
        const item = await makeItem('m7-exploit', seed, level)
        const { hole, board } = cardsOf(item.scene)
        expect(board).toHaveLength(5)
        const score = evaluate([...hole, ...board])
        if (item.prompt.includes('die Nuts')) {
          expect(score).toBe(Math.max(...allCombos(board).map((c) => evaluate([...c, ...board]))))
          seen.add('nuts')
        } else if (item.prompt.includes('Full House')) {
          expect(categoryOf(score)).toBe(6)
          seen.add('fullhouse')
        } else if (item.prompt.includes('du hast nichts') || item.prompt.includes('zweitschlechteste')) {
          expect(categoryOf(score)).toBe(HIGH_CARD)
          seen.add('air')
        } else {
          expect(categoryOf(score)).toBe(1)
          seen.add('pair')
        }
      }
    }
    expect([...seen].sort()).toEqual(['air', 'fullhouse', 'nuts', 'pair'])
  })
})

describe('Tische mit Pot und Stacks', () => {
  it.each(LEVELS)('Pot-Odds-Sprint Stufe %i: Pot und Bet stehen auf dem Tisch', async (level) => {
    for (const seed of SEEDS.slice(0, 12)) {
      const item = await makeItem('m3-potodds', seed, level)
      expect(item.scene!.center).toMatch(/^Pot /)
      expect(item.scene!.seats!.some((x) => x.action?.startsWith('Bet '))).toBe(true)
    }
  })

  it('M-Rechner und ICM-Spots: jeder Spieler der Aufgabe sitzt am Tisch', async () => {
    for (const seed of SEEDS.slice(0, 12)) {
      for (const level of [1, 3] as Difficulty[]) {
        const m = await makeItem('m6-m', seed, level)
        expect(m.scene!.seats).toHaveLength(3) // du und die beiden Blinds
      }
      for (const level of LEVELS) {
        const icm = await makeItem('m6-icm', seed, level)
        const stacks = icm.scene!.facts!.find(([k]) => k.startsWith('Stacks'))![1].split(' / ')
        expect(icm.scene!.seats!.map((x) => x.info).sort()).toEqual([...stacks].sort())
      }
    }
  })
})
