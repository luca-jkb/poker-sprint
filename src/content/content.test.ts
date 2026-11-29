import { describe, expect, it } from 'vitest'
import { ALL_CONCEPTS, ALL_DRILLS, ALL_LESSONS, MODULES, makeItem } from './registry'
import { SOURCES } from './sources'
import type { Difficulty, Item } from './types'

/**
 * Schreibweise der App: keine Gedankenstriche, und Geld steht in Dollar statt in BB.
 * Die Striche stehen hier als Unicode-Nummern (Halbgeviert- und Geviertstrich), damit diese Datei selbst sauber bleibt.
 */
const DASH = /[\u2013\u2014]/
/** BB als Betrag: "12 BB", "+3,5 BB", "BB/100", "in BB". Als Position ("im BB", "BB 250") bleibt BB erlaubt. */
const BB_AMOUNT = /[\d}] ?BB\b|BB ?\/ ?(100|h\b)|BB pro |\bin BB\b|viele BB/

function expectStyle(value: unknown, where: string): void {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  expect(DASH.test(text), `Gedankenstrich: ${where}`).toBe(false)
  expect(BB_AMOUNT.exec(text)?.[0], `BB als Betrag: ${where}`).toBeUndefined()
}

/**
 * Inhalts-Prüfung für alle Module: jeder Drill erzeugt auf allen drei Stufen gültige Items,
 * die Musterlösung wird als richtig gewertet, und jede Lektion trägt Quellen-Tags.
 */
const SEEDS = Array.from({ length: 25 }, (_, i) => i * 7919 + 1)
const LEVELS: Difficulty[] = [1, 2, 3]

function checkItem(item: Item): void {
  expect(item.prompt.length).toBeGreaterThan(5)
  expect(item.sources.length).toBeGreaterThan(0)
  expect(item.concepts.length).toBeGreaterThan(0)
  const good = item.grade(item.solution)
  expect(good.correct, `Musterlösung falsch gewertet: ${item.id}`).toBe(true)
  expect(good.rating).toBe('green')
  expect(good.score).toBe(1)
  expect(good.headline.length).toBeGreaterThan(1)
  expect(good.explanation.length).toBeGreaterThan(10)
  expect(good.explanation).not.toMatch(/undefined|NaN|\[object/)
  expect(good.headline).not.toMatch(/undefined|NaN|\[object/)
  expect(item.prompt).not.toMatch(/undefined|NaN|\[object/)
  const skipped = item.grade({ kind: 'skip' })
  expect(skipped.correct).toBe(false)
  expect(skipped.score).toBe(0)
  expect(skipped.explanation).not.toMatch(/undefined|NaN|\[object/)

  if (item.input.kind === 'choice') {
    const opts = item.input.options
    expect(opts.length).toBeGreaterThanOrEqual(2)
    expect(new Set(opts.map((o) => o.id)).size, `doppelte Options-ID: ${item.id}`).toBe(opts.length)
    expect(new Set(opts.map((o) => o.label)).size, `doppeltes Options-Label: ${item.id}`).toBe(opts.length)
    const grades = opts.map((o) => item.grade({ kind: 'choice', id: o.id }))
    expect(grades.filter((g) => g.correct).length).toBeGreaterThanOrEqual(1)
    expect(grades.filter((g) => !g.correct).length, `alle Optionen richtig: ${item.id}`).toBeGreaterThanOrEqual(1)
    for (const g of grades) {
      expectStyle(g, item.id)
      expect(g.explanation).not.toMatch(/undefined|NaN|\[object/)
      if (g.evLossBb !== undefined) expect(g.evLossBb).toBeGreaterThanOrEqual(0)
    }
  }
  if (item.input.kind === 'number' && item.solution.kind === 'number') {
    expect(Number.isFinite(item.solution.value)).toBe(true)
    expect(item.grade({ kind: 'number', value: item.solution.value + 1e6 }).correct).toBe(false)
  }
  for (const [, v] of item.scene?.facts ?? []) expect(v).not.toMatch(/undefined|NaN/)
  expectStyle([item.prompt, item.scene, item.input, good, skipped], item.id)
}

describe('Module', () => {
  it('sieben Module mit eindeutigen IDs', () => {
    expect(MODULES.map((m) => m.id)).toEqual([1, 2, 3, 4, 5, 6, 7])
    for (const m of MODULES) {
      expect(m.summary.length).toBeGreaterThan(20)
      expect(m.sources.length).toBeGreaterThan(0)
    }
  })

  it('IDs von Konzepten, Lektionen und Drills sind eindeutig', () => {
    for (const ids of [ALL_CONCEPTS.map((c) => c.id), ALL_LESSONS.map((l) => l.id), ALL_DRILLS.map((d) => d.id)]) {
      expect(new Set(ids).size).toBe(ids.length)
    }
  })
})

describe('Lektionen', () => {
  it.each(ALL_LESSONS.map((l) => [l.id, l] as const))('%s: höchstens 7 Minuten, Quellen und Merksatz auf jeder Karte', (_id, lesson) => {
    expect(lesson.minutes).toBeLessThanOrEqual(7)
    expect(lesson.cards.length).toBeGreaterThan(0)
    for (const card of lesson.cards) {
      expect(card.sources.length, `Karte ohne Quelle: ${card.title}`).toBeGreaterThan(0)
      for (const tag of card.sources) expect(SOURCES[tag]).toBeDefined()
      if (card.kind !== 'teachback') expect(card.rule.length).toBeGreaterThan(10)
      if (card.kind === 'concept') {
        expect(card.body.length).toBeGreaterThan(0)
        if (card.question) {
          expect(card.question.correct).toBeGreaterThanOrEqual(0)
          expect(card.question.correct).toBeLessThan(card.question.options.length)
          expect(new Set(card.question.options).size).toBe(card.question.options.length)
        }
        for (const p of card.body) expect(p).not.toMatch(/undefined|NaN/)
      }
      if (card.kind === 'worked') {
        expect(card.steps.length).toBeGreaterThan(0)
        for (const st of card.steps) expect(`${st.label}${st.calc}${st.result}`).not.toMatch(/undefined|NaN/)
      }
      if (card.kind === 'teachback') expect(card.checklist.length).toBeGreaterThanOrEqual(3)
    }
  })

  it('MIT-Tags verlinken auf die OCW-Seiten', () => {
    for (const [tag, info] of Object.entries(SOURCES)) {
      if (tag.startsWith('MIT')) expect(info.url).toMatch(/^https:\/\/ocw\.mit\.edu\/courses\/15-s50-poker-theory-and-analytics-january-iap-2015\/resources\/[a-z-]+\/$/)
    }
  })
})

describe('Drills', () => {
  it.each(ALL_DRILLS.map((d) => [d.id, d] as const))('%s: Lernziel, drei Stufen, Feedback-Template, Konzept-Tags, Kontext', (_id, drill) => {
    const module = MODULES.find((m) => m.id === drill.moduleId)!
    expect(drill.goal.length).toBeGreaterThan(10)
    expect(drill.levels).toHaveLength(3)
    for (const l of drill.levels) expect(l.length).toBeGreaterThan(5)
    expect(drill.feedbackTemplate.length).toBeGreaterThan(5)
    expect(drill.sources.length).toBeGreaterThan(0)
    expect(['cash', 'tournament']).toContain(drill.context)
    for (const c of drill.concepts) expect(module.concepts.some((x) => x.id === c), `unbekanntes Konzept ${c}`).toBe(true)
  })

  it.each(ALL_DRILLS.flatMap((d) => LEVELS.map((l) => [d.id, l] as const)))('%s Stufe %i: gültige, reproduzierbare Items', async (drillId, level) => {
    const prompts = new Set<string>()
    for (const seed of SEEDS) {
      const item = await makeItem(drillId, seed, level)
      checkItem(item)
      prompts.add(item.prompt + JSON.stringify(item.scene ?? '') + JSON.stringify(item.input))
      const again = await makeItem(drillId, seed, level)
      expect(again.prompt).toBe(item.prompt)
      expect(again.solution).toEqual(item.solution)
      expect(item.id).toBe(`${drillId}:${level}:${seed}`)
    }
    // Abwechslung: nie immer dieselbe Aufgabe (kleine Pools wie die fünf Open-Ranges sind gewollt).
    expect(prompts.size).toBeGreaterThanOrEqual(2)
  })
})

describe('Schreibweise', () => {
  // Alles, was zur App gehört. Außen vor bleiben docs/SPEC.md (der Auftrag im Wortlaut) und docs/QUELLEN-CHECK.md
  // (zitiert die MIT-Folien wörtlich, samt deren Strichen und BB-Angaben).
  const files = import.meta.glob(['../**/*.{ts,tsx,css}', '../../index.html', '../../README.md'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>
  const linesWith = (pattern: RegExp, skip: (path: string) => boolean): string[] =>
    Object.entries(files).flatMap(([path, text]) => (skip(path) ? [] : text.split('\n').flatMap((line, i) => (pattern.test(line) ? [`${path}:${i + 1}`] : []))))

  it('nirgends ein Gedankenstrich: Quelltext, Texte und README', () => {
    expect(Object.keys(files).length).toBeGreaterThan(80)
    expect(linesWith(DASH, () => false)).toEqual([])
  })

  it('kein BB als Betrag im App-Code und in der README', () => {
    // Die Engine-Tests rechnen abstrakt in Big Blinds.
    expect(linesWith(BB_AMOUNT, (path) => path.endsWith('.test.ts'))).toEqual([])
  })

  it('Lektionen, Glossar und Modul-Texte: keine Gedankenstriche, Geld in Dollar', () => {
    expectStyle(ALL_LESSONS, 'Lektionen')
    expectStyle(MODULES.map((m) => ({ ...m, lessons: [], drills: m.drills.map((d) => ({ ...d, generate: undefined })) })), 'Module und Drills')
  })
})
