import { describe, expect, it } from 'vitest'
import type { DrillType, ModuleDef } from '../content/types'
import {
  BOSS_ITEMS, EXAM_ITEMS, EXAM_WEIGHTS, type ItemResult, MIXED_LENGTH, type SessionConfig, type SessionState, type Slot,
  adaptLevel, advance, allocate, bossSession, drillSession, examSession, finishSession, mixedSession, startSession, summarize,
  weaknessSession,
} from './session'

const cfg = (over: Partial<SessionConfig> = {}): SessionConfig => ({
  title: 'Test', kind: 'training', drillIds: ['a', 'b', 'c'], difficulty: 2, mode: 'accuracy', length: 10, seed: 42, backTo: '/', ...over,
})

interface Seen {
  slot: Slot
  repeat: boolean
  phase: SessionState['phase']
}

/** Spielt eine Session durch; `answer(i)` liefert das Ergebnis für das i-te ausgegebene Item. */
function play(config: SessionConfig, answer: (i: number, seen: Seen) => { correct: boolean; sure: boolean | null }, max = 500) {
  let s = startSession(config)
  const seen: Seen[] = []
  while (s.current && seen.length < max) {
    const cur: Seen = { ...s.current, phase: s.phase }
    seen.push(cur)
    s = advance(s, answer(seen.length - 1, cur))
  }
  return { seen, state: s }
}

const right = { correct: true, sure: true }
const wrong = { correct: false, sure: true }

describe('Session: Fehler-Wiederholung', () => {
  it('ein falsches Item kommt nach 3 bis 5 weiteren Items und am Session-Ende noch einmal', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { seen, state } = play(cfg({ seed }), (i) => (i === 0 ? wrong : right))
      const first = seen[0].slot
      const again = seen.findIndex((x, k) => k > 0 && x.slot === first)
      const between = again - 1
      expect(between).toBeGreaterThanOrEqual(3)
      expect(between).toBeLessThanOrEqual(5)
      expect(seen[again]).toMatchObject({ repeat: true, phase: 'main' })
      expect(seen.at(-1)).toMatchObject({ slot: first, repeat: true, phase: 'end' })
      expect(seen).toHaveLength(10 + 2)
      expect(state.phase).toBe('done')
    }
  })

  it('falsch trotz „sicher“ hat Vorrang: nach genau 3 Items und am Ende vor allen anderen', () => {
    for (let seed = 1; seed <= 30; seed++) {
      // Item 0: richtig, aber unsicher. Item 1: falsch, aber sicher. Item 2: falsch und unsicher. Item 3: wieder falsch, aber sicher.
      const { seen } = play(cfg({ seed, length: 12 }), (i) =>
        i === 0 ? { correct: true, sure: false } : i === 1 || i === 3 ? wrong : i === 2 ? { correct: false, sure: false } : right,
      )
      const urgent = seen[1].slot
      const again = seen.findIndex((x, k) => k > 1 && x.slot === urgent)
      expect(again - 2).toBe(3)
      const end = seen.filter((x) => x.phase === 'end').map((x) => x.slot)
      // Am Ende zuerst die beiden „sicher, aber falsch“ in ihrer Reihenfolge, dann der Rest.
      expect(end).toEqual([seen[1].slot, seen[3].slot, seen[0].slot, seen[2].slot])
    }
  })

  it('auch richtige, aber unsichere Antworten werden wiederholt', () => {
    const { seen } = play(cfg(), (i) => (i === 2 ? { correct: true, sure: false } : right))
    expect(seen.filter((x) => x.slot === seen[2].slot)).toHaveLength(3)
  })

  it('ohne Fehler gibt es keine Wiederholungen', () => {
    const { seen } = play(cfg(), () => right)
    expect(seen).toHaveLength(10)
    expect(seen.every((x) => !x.repeat)).toBe(true)
  })

  it('Fehler kurz vor Schluss: nur noch die Wiederholung am Ende', () => {
    const { seen } = play(cfg(), (i) => (i === 9 ? wrong : right))
    expect(seen).toHaveLength(11)
    expect(seen[10]).toMatchObject({ slot: seen[9].slot, repeat: true, phase: 'end' })
  })

  it('eine erneut falsche Wiederholung wird nicht endlos neu eingeplant', () => {
    const { seen, state } = play(cfg(), () => wrong)
    // 10 neue Items; jedes kommt höchstens einmal zwischendurch und genau einmal am Ende.
    expect(seen.filter((x) => !x.repeat)).toHaveLength(10)
    expect(seen.filter((x) => x.phase === 'end')).toHaveLength(10)
    expect(seen.length).toBeLessThanOrEqual(30)
    expect(state.phase).toBe('done')
  })

  it('Speed-Modus ohne Confidence: nur falsche Antworten werden wiederholt', () => {
    const { seen } = play(cfg({ mode: 'speed' }), (i) => ({ correct: i !== 1, sure: null }))
    expect(seen).toHaveLength(12)
  })

  it('Tests (Boss-Test, Prüfung) wiederholen nichts', () => {
    const slots: Slot[] = Array.from({ length: 6 }, (_, i) => ({ drillId: 'a', seed: i, difficulty: 3 }))
    const { seen } = play(cfg({ kind: 'test', slots, length: 6 }), () => wrong)
    expect(seen.map((x) => x.slot)).toEqual(slots)
  })
})

describe('Session: Ablauf', () => {
  it('gleicher Seed → gleiche Items, anderer Seed → andere', () => {
    const a = play(cfg({ seed: 7 }), () => right).seen.map((x) => x.slot)
    const b = play(cfg({ seed: 7 }), () => right).seen.map((x) => x.slot)
    const c = play(cfg({ seed: 8 }), () => right).seen.map((x) => x.slot)
    expect(a).toEqual(b)
    expect(a).not.toEqual(c)
  })

  it('mischt die gewählten Drills gleichmäßig und nie zweimal direkt hintereinander', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const ids = play(cfg({ seed, length: 12 }), () => right).seen.map((x) => x.slot.drillId)
      for (const id of ['a', 'b', 'c']) expect(ids.filter((x) => x === id)).toHaveLength(4)
      for (let i = 1; i < ids.length; i++) expect(ids[i]).not.toBe(ids[i - 1])
    }
  })

  it('endlos läuft weiter, bis „Beenden“ gedrückt wird', () => {
    const { seen, state } = play(cfg({ length: null }), () => right, 120)
    expect(seen).toHaveLength(120)
    expect(state.phase).toBe('main')
    const done = finishSession(state)
    expect(done.phase).toBe('done')
    expect(done.current).toBeNull()
  })

  it('wirft bei einer Session ohne Drills', () => {
    expect(() => startSession(cfg({ drillIds: [] }))).toThrow()
  })
})

describe('Session: adaptive Schwierigkeit (Ziel ~85 %)', () => {
  it('fünf Treffer in Folge → eine Stufe rauf; 3 von 5 → eine Stufe runter', () => {
    let a = { level: 1 as 1 | 2 | 3, window: [] as boolean[], change: 0 as -1 | 0 | 1 }
    for (let i = 0; i < 5; i++) a = adaptLevel(a.level, a.window, true)
    expect(a).toMatchObject({ level: 2, change: 1, window: [] })
    for (const ok of [true, false, true, false, true]) a = adaptLevel(a.level, a.window, ok)
    expect(a).toMatchObject({ level: 1, change: -1 })
  })

  it('im Zielbereich (z. B. 4 von 5, 6 von 7) bleibt die Stufe', () => {
    let a = { level: 2 as 1 | 2 | 3, window: [] as boolean[], change: 0 as -1 | 0 | 1 }
    for (const ok of [true, true, false, true, true, true, true]) a = adaptLevel(a.level, a.window, ok)
    expect(a.level).toBe(2)
  })

  it('Stufe 3 ist die Obergrenze, Stufe 1 die Untergrenze', () => {
    expect(adaptLevel(3, [true, true, true, true], true).level).toBe(3)
    expect(adaptLevel(1, [false, false, false, false], false).level).toBe(1)
  })

  it('adaptive Session startet leicht und zieht bei Treffern an', () => {
    const { seen } = play(cfg({ difficulty: 'adaptive', length: 12 }), () => right)
    expect(seen.map((x) => x.slot.difficulty)).toEqual([1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3])
  })

  it('feste Schwierigkeit bleibt fest', () => {
    const { seen } = play(cfg({ difficulty: 3 }), (i) => (i % 2 ? right : wrong))
    expect(seen.every((x) => x.slot.difficulty === 3)).toBe(true)
  })
})

const res = (over: Partial<ItemResult>): ItemResult => ({
  itemId: 'x', drillId: 'a', moduleId: 1, concepts: ['k1'], prompt: '', headline: '', explanation: '', sources: [],
  correct: true, score: 1, rating: 'green', ms: 2000, confidence: 'sure', repeat: false, skipped: false, ...over,
})

describe('Session: Zusammenfassung', () => {
  const results: ItemResult[] = [
    res({ ms: 1000 }),
    res({ ms: 3000, correct: false, score: 0, rating: 'red', concepts: ['k2'], drillId: 'b', evLossBb: 1.5 }),
    res({ ms: 2000, correct: false, score: 0, rating: 'red', concepts: ['k2', 'k3'], drillId: 'b', confidence: 'unsure', moduleId: 2 }),
    res({ ms: 5000, concepts: ['k3'], drillId: 'c', confidence: 'unsure', moduleId: 2 }),
    res({ ms: 900, repeat: true, drillId: 'b' }),
    res({ ms: 900, repeat: true, drillId: 'b', correct: false, score: 0 }),
  ]
  const s = summarize(results)

  it('Trefferquote und Tempo zählen nur erste Versuche', () => {
    expect(s.items).toBe(4)
    expect(s.correct).toBe(2)
    expect(s.accuracy).toBe(0.5)
    expect(s.medianMs).toBe(3000)
    expect(s.evLossBb).toBe(1.5)
  })

  it('schwächste Konzepte und Drills mit Fehlern', () => {
    expect(s.weakest.map((w) => w.concept)).toEqual(['k2', 'k3'])
    expect(s.weakest[0]).toEqual({ concept: 'k2', attempts: 2, errors: 2 })
    expect(s.weakDrillIds).toEqual(['b'])
  })

  it('Wiederholungen, Kalibrierung, Module', () => {
    expect(s.repeats).toEqual({ fixed: 1, total: 2 })
    expect(s.calibration).toEqual({ sureN: 2, sureAcc: 0.5, unsureN: 2, unsureAcc: 0.5 })
    expect(s.perModule).toEqual([
      { moduleId: 1, items: 2, points: 1 },
      { moduleId: 2, items: 2, points: 1 },
    ])
  })

  it('Speed: richtige Antworten im Zeitziel', () => {
    const speed = summarize([res({ ms: 2000, targetMs: 3000 }), res({ ms: 4000, targetMs: 3000 }), res({ ms: 1000, targetMs: 3000, correct: false })])
    expect(speed.inTarget).toEqual({ hit: 1, total: 3 })
    expect(s.inTarget).toBeNull()
  })

  it('leere Session', () => {
    expect(summarize([])).toMatchObject({ items: 0, accuracy: null, medianMs: null, weakest: [], weakDrillIds: [] })
  })
})

const drill = (id: string, moduleId: number, inTests?: boolean): DrillType =>
  ({ id, moduleId, title: id, goal: `Ziel ${id}`, inTests }) as unknown as DrillType

describe('Session-Bausteine', () => {
  const drills = [1, 2, 3, 4, 5, 6, 7].flatMap((m) => [drill(`m${m}-a`, m), drill(`m${m}-b`, m), drill(`m${m}-tool`, m, false)])

  it('allocate verteilt exakt und proportional', () => {
    expect(allocate(40, EXAM_WEIGHTS)).toEqual({ 1: 4, 2: 7, 3: 6, 4: 7, 5: 7, 6: 5, 7: 4 })
    expect(Object.values(allocate(7, { 1: 1, 2: 1, 3: 1 })).reduce((a, b) => a + b, 0)).toBe(7)
  })

  it('Prüfung: 40 gemischte Items aus allen Modulen, gewichtet nach Modulumfang', () => {
    const exam = examSession(drills)
    expect(exam.kind).toBe('test')
    expect(exam.slots).toHaveLength(EXAM_ITEMS)
    const perModule: Record<number, number> = {}
    for (const slot of exam.slots!) {
      const m = Number(slot.drillId[1])
      perModule[m] = (perModule[m] ?? 0) + 1
      expect(slot.drillId.endsWith('tool')).toBe(false)
    }
    expect(perModule).toEqual({ 1: 4, 2: 7, 3: 6, 4: 7, 5: 7, 6: 5, 7: 4 })
    expect(new Set(exam.slots!.map((x) => x.seed)).size).toBe(EXAM_ITEMS)
  })

  it('Boss-Test: 15 Items auf Stufe 3 aus den Drills des Moduls', () => {
    const module = { id: 3, title: 'Mathe', drills: drills.filter((d) => d.moduleId === 3) } as unknown as ModuleDef
    const boss = bossSession(module)
    expect(boss.slots).toHaveLength(BOSS_ITEMS)
    expect(boss.passMark).toBe(0.8)
    expect(boss.slots!.every((x) => x.difficulty === 3 && (x.drillId === 'm3-a' || x.drillId === 'm3-b'))).toBe(true)
    expect(boss.backTo).toBe('/modul/3/boss')
  })

  it('Gemischter Drill: alle Drills dieses und der vorherigen Module (Interleaving)', () => {
    const modules = [1, 2, 3, 4, 5, 6, 7].map((id) => ({ id, drills: drills.filter((d) => d.moduleId === id) })) as unknown as ModuleDef[]
    const mixed = mixedSession(modules, 3)
    expect(mixed).toMatchObject({ kind: 'training', difficulty: 'adaptive', length: MIXED_LENGTH, backTo: '/modul/3/drills', title: 'Gemischter Drill: Module 1 bis 3' })
    expect(new Set(mixed.drillIds.map((id) => id.slice(0, 2)))).toEqual(new Set(['m1', 'm2', 'm3']))
    expect(mixed.drillIds).toHaveLength(9)
    expect(mixedSession(modules, 1).title).toBe('Gemischter Drill: Modul 1')
  })

  it('Drill-Session und „Schwächen nochmal üben“', () => {
    const d = drillSession(drills[0], 'speed', '/modul/1/drills')
    expect(d).toMatchObject({ kind: 'training', drillIds: ['m1-a'], difficulty: 'adaptive', mode: 'speed', length: 10 })
    const w = weaknessSession(d, ['m1-a'])
    expect(w).toMatchObject({ kind: 'training', drillIds: ['m1-a'], mode: 'speed', difficulty: 'adaptive' })
    expect(w.seed).not.toBe(d.seed)
  })
})
