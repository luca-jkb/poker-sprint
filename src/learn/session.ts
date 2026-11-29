import type { Difficulty, DrillType, ModuleDef, Rating, SourceTag } from '../content/types'
import { hashSeed, mulberry32, randRange, shuffle } from '../engine/rng'

/**
 * Session-Logik (rein, ohne UI, ohne Speicherung):
 * - Reihenfolge der Items aus den gewählten Drills (gemischt = Interleaving)
 * - adaptive Schwierigkeit innerhalb der Session, Ziel-Trefferquote ~85 %
 *   (Wilson et al. 2019, „The Eighty Five Percent Rule for optimal learning“)
 * - Fehler-Wiederholung: falsche oder unsichere Items kommen nach 3 bis 5 weiteren Items
 *   und am Session-Ende noch einmal
 * - Zusammenfassung: Trefferquote, Tempo, schwächste Konzepte
 */
export interface Slot {
  drillId: string
  seed: number
  difficulty: Difficulty
}

export interface SessionConfig {
  title: string
  subtitle?: string
  /** training = mit Feedback und Wiederholung; test = Boss-Test/Prüfung ohne Hilfe, mit Zeitlimit. */
  kind: 'training' | 'test'
  drillIds: string[]
  difficulty: Difficulty | 'adaptive'
  mode: 'accuracy' | 'speed'
  /** Anzahl neuer Items; null = endlos. */
  length: number | null
  /** Zufalls-Seed der Session; alle Items leiten sich daraus ab. */
  seed: number
  backTo: string
  /** Fester Ablauf (Boss-Test, Prüfung). */
  slots?: Slot[]
  /** Freies Training mit einzelnen Konzepten: je Drill die gewünschten Konzepte. */
  focus?: Record<string, string[]>
  /** Ab diesem Anteil gilt ein Test als bestanden. */
  passMark?: number
}

export const newSeed = (): number => Math.floor(Math.random() * 2 ** 31)

// ---------- Adaptive Schwierigkeit ----------

export const TARGET_ACCURACY = 0.85
/** Zielbereich um 85 %: darüber wird es schwerer, darunter leichter. */
export const ZONE = { low: 0.7, high: 0.9 }
const MIN_SAMPLE = 5
const WINDOW = 8

export function adaptLevel(level: Difficulty, window: readonly boolean[], correct: boolean): { level: Difficulty; window: boolean[]; change: -1 | 0 | 1 } {
  const w = [...window, correct].slice(-WINDOW)
  if (w.length >= MIN_SAMPLE) {
    const acc = w.filter(Boolean).length / w.length
    if (acc >= ZONE.high && level < 3) return { level: (level + 1) as Difficulty, window: [], change: 1 }
    if (acc < ZONE.low && level > 1) return { level: (level - 1) as Difficulty, window: [], change: -1 }
  }
  return { level, window: w, change: 0 }
}

// ---------- Ablauf ----------

export interface Outcome {
  correct: boolean
  /** true = „sicher“, false = „unsicher“, null = nicht abgefragt. */
  sure: boolean | null
}

export interface SessionState {
  config: SessionConfig
  /** Ausgegebene neue Items. */
  served: number
  /** Ausgegebene Items insgesamt (inkl. Wiederholungen). */
  step: number
  level: Difficulty
  window: boolean[]
  /** Letzte Stufen-Änderung (für den Hinweis im Feedback). */
  levelChange: -1 | 0 | 1
  /** Wiederholungen mitten in der Session; `urgent` = „sicher, aber falsch“, kommt bei Gleichstand zuerst. */
  pending: { slot: Slot; dueStep: number; urgent?: boolean }[]
  /** Wiederholungen am Session-Ende. */
  endQueue: Slot[]
  /** So viele Einträge vorn in `endQueue` waren „sicher, aber falsch“; sie kommen am Ende zuerst dran. */
  urgent: number
  phase: 'main' | 'end' | 'done'
  current: { slot: Slot; repeat: boolean } | null
}

const lengthOf = (c: SessionConfig): number | null => (c.slots ? c.slots.length : c.length)

function newSlot(config: SessionConfig, index: number, level: Difficulty): Slot {
  if (config.slots) return config.slots[index]
  const n = config.drillIds.length
  const orderOf = (cycle: number): string[] => shuffle(mulberry32(hashSeed(config.seed, 'order', cycle)), config.drillIds.slice())
  const cycle = Math.floor(index / n)
  const order = orderOf(cycle)
  // Nicht zweimal derselbe Drill an der Nahtstelle zweier Durchläufe.
  if (n > 1 && cycle > 0 && orderOf(cycle - 1)[n - 1] === order[0]) [order[0], order[1]] = [order[1], order[0]]
  return {
    drillId: order[index % n],
    seed: hashSeed(config.seed, 'item', index),
    difficulty: config.difficulty === 'adaptive' ? level : config.difficulty,
  }
}

function next(s: SessionState): SessionState {
  if (s.phase === 'main') {
    const due = s.pending.filter((p) => p.dueStep <= s.step).sort((a, b) => Number(b.urgent ?? false) - Number(a.urgent ?? false) || a.dueStep - b.dueStep)[0]
    if (due) {
      return { ...s, pending: s.pending.filter((p) => p !== due), current: { slot: due.slot, repeat: true } }
    }
    const length = lengthOf(s.config)
    if (length === null || s.served < length) {
      return { ...s, served: s.served + 1, current: { slot: newSlot(s.config, s.served, s.level), repeat: false } }
    }
    // Neue Items sind durch: offene Zwischen-Wiederholungen entfallen, alles Falsche kommt jetzt am Ende.
    return next({ ...s, phase: 'end', pending: [] })
  }
  if (s.phase === 'end' && s.endQueue.length > 0) {
    return { ...s, endQueue: s.endQueue.slice(1), current: { slot: s.endQueue[0], repeat: true } }
  }
  return { ...s, phase: 'done', current: null }
}

export function startSession(config: SessionConfig): SessionState {
  if (!config.slots && config.drillIds.length === 0) throw new Error('Session ohne Drills')
  return next({
    config,
    served: 0,
    step: 0,
    level: config.difficulty === 'adaptive' ? 1 : config.difficulty,
    window: [],
    levelChange: 0,
    pending: [],
    endQueue: [],
    urgent: 0,
    phase: 'main',
    current: null,
  })
}

/** Falsche oder unsichere Items kommen nach so vielen weiteren Items noch einmal. */
export const REPEAT_GAP = { min: 3, max: 5 } as const

/** Verarbeitet die Antwort auf das aktuelle Item und liefert den Zustand mit dem nächsten Item. */
export function advance(s: SessionState, outcome: Outcome): SessionState {
  if (!s.current) return s
  let { level, window } = s
  let levelChange: -1 | 0 | 1 = 0
  const pending = s.pending.slice()
  const endQueue = s.endQueue.slice()
  const firstTry = s.phase === 'main' && !s.current.repeat
  if (firstTry && s.config.difficulty === 'adaptive') {
    const res = adaptLevel(level, window, outcome.correct)
    level = res.level
    window = res.window
    levelChange = res.change
  }
  let urgent = s.urgent
  if (firstTry && s.config.kind === 'training' && (!outcome.correct || outcome.sure === false)) {
    // Falsch, obwohl „sicher“: Dieser Irrtum sitzt am festesten. Er kommt so früh wie möglich wieder (nach 3 Items)
    // und am Session-Ende vor allen anderen Wiederholungen.
    const priority = !outcome.correct && outcome.sure === true
    const gap = priority ? REPEAT_GAP.min : randRange(mulberry32(hashSeed(s.config.seed, 'gap', s.step)), REPEAT_GAP.min, REPEAT_GAP.max)
    pending.push({ slot: s.current.slot, dueStep: s.step + 1 + gap, urgent: priority })
    if (priority) endQueue.splice(urgent++, 0, s.current.slot)
    else endQueue.push(s.current.slot)
  }
  return next({ ...s, step: s.step + 1, level, window, levelChange, pending, endQueue, urgent })
}

/** „Beenden“: sofort zur Zusammenfassung. */
export const finishSession = (s: SessionState): SessionState => ({ ...s, phase: 'done', current: null })

// ---------- Zusammenfassung ----------

export interface ItemResult {
  itemId: string
  drillId: string
  moduleId: number
  concepts: string[]
  prompt: string
  headline: string
  explanation: string
  sources: SourceTag[]
  correct: boolean
  score: number
  rating: Rating
  evLossBb?: number
  ms: number
  confidence: 'sure' | 'unsure' | null
  /** Wiederholung eines zuvor falschen oder unsicheren Items. */
  repeat: boolean
  skipped: boolean
  /** Ziel-Antwortzeit des Drills (Speed-Modus). */
  targetMs?: number
}

export interface Summary {
  /** Erste Versuche (ohne Wiederholungen). */
  items: number
  correct: number
  /** Punkte inkl. Teilpunkte. */
  points: number
  accuracy: number | null
  medianMs: number | null
  /** Speed: wie viele richtige Antworten lagen im Zeitziel? */
  inTarget: { hit: number; total: number } | null
  weakest: { concept: string; attempts: number; errors: number }[]
  /** Drills mit Fehlern, die meisten zuerst (für „Schwächen nochmal üben“). */
  weakDrillIds: string[]
  /** Wiederholungen: wie viele saßen beim zweiten Anlauf? */
  repeats: { fixed: number; total: number }
  calibration: { sureN: number; sureAcc: number | null; unsureN: number; unsureAcc: number | null }
  perModule: { moduleId: number; items: number; points: number }[]
  evLossBb: number
}

const share = (xs: readonly ItemResult[]): number | null => (xs.length === 0 ? null : xs.filter((r) => r.correct).length / xs.length)

export function summarize(results: readonly ItemResult[]): Summary {
  const first = results.filter((r) => !r.repeat)
  const repeats = results.filter((r) => r.repeat)
  const times = first.filter((r) => !r.skipped).map((r) => r.ms).sort((a, b) => a - b)
  const timed = first.filter((r) => r.targetMs !== undefined)

  const byConcept = new Map<string, { concept: string; attempts: number; errors: number }>()
  const byDrill = new Map<string, number>()
  const byModule = new Map<number, { moduleId: number; items: number; points: number }>()
  for (const r of first) {
    for (const concept of r.concepts) {
      const c = byConcept.get(concept) ?? { concept, attempts: 0, errors: 0 }
      c.attempts++
      if (!r.correct) c.errors++
      byConcept.set(concept, c)
    }
    if (!r.correct) byDrill.set(r.drillId, (byDrill.get(r.drillId) ?? 0) + 1)
    const m = byModule.get(r.moduleId) ?? { moduleId: r.moduleId, items: 0, points: 0 }
    m.items++
    m.points += r.score
    byModule.set(r.moduleId, m)
  }
  const sure = first.filter((r) => r.confidence === 'sure')
  const unsure = first.filter((r) => r.confidence === 'unsure')

  return {
    items: first.length,
    correct: first.filter((r) => r.correct).length,
    points: first.reduce((a, r) => a + r.score, 0),
    accuracy: share(first),
    medianMs: times.length ? times[Math.floor(times.length / 2)] : null,
    inTarget: timed.length ? { hit: timed.filter((r) => r.correct && r.ms <= r.targetMs!).length, total: timed.length } : null,
    weakest: [...byConcept.values()]
      .filter((c) => c.errors > 0)
      .sort((a, b) => b.errors - a.errors || b.errors / b.attempts - a.errors / a.attempts)
      .slice(0, 3),
    weakDrillIds: [...byDrill.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id),
    repeats: { fixed: repeats.filter((r) => r.correct).length, total: repeats.length },
    calibration: { sureN: sure.length, sureAcc: share(sure), unsureN: unsure.length, unsureAcc: share(unsure) },
    perModule: [...byModule.values()].sort((a, b) => a.moduleId - b.moduleId),
    evLossBb: first.reduce((a, r) => a + (r.evLossBb ?? 0), 0),
  }
}

// ---------- Session-Bausteine ----------

export const DRILL_LENGTH = 10
export const BOSS_ITEMS = 15
export const BOSS_PASS = 0.8
export const EXAM_ITEMS = 40

/** Ein einzelner Drill: in der Regel 10 Items, adaptiv. */
export function drillSession(drill: DrillType, mode: SessionConfig['mode'], backTo: string): SessionConfig {
  return {
    title: drill.title,
    subtitle: mode === 'speed' ? 'Speed-Modus' : drill.goal,
    kind: 'training',
    drillIds: [drill.id],
    difficulty: 'adaptive',
    mode,
    length: drill.sessionLength ?? DRILL_LENGTH,
    seed: newSeed(),
    backTo,
  }
}

const testable = (drills: readonly DrillType[]): DrillType[] => drills.filter((d) => d.inTests !== false)

export const MIXED_LENGTH = 20

/** Interleaving: ein gemischter Drill über ein Modul und alle Module davor. */
export function mixedSession(modules: readonly Pick<ModuleDef, 'id' | 'drills'>[], upTo: number): SessionConfig {
  const drills = modules.filter((m) => m.id <= upTo).flatMap((m) => m.drills)
  return {
    title: upTo === 1 ? 'Gemischter Drill: Modul 1' : `Gemischter Drill: Module 1 bis ${upTo}`,
    subtitle: `${MIXED_LENGTH} Aufgaben quer durch ${drills.length} Drills`,
    kind: 'training',
    drillIds: drills.map((d) => d.id),
    difficulty: 'adaptive',
    mode: 'accuracy',
    length: MIXED_LENGTH,
    seed: newSeed(),
    backTo: `/modul/${upTo}/drills`,
  }
}

/** Boss-Test: 15 Items quer durch die Drills eines Moduls, höchste Stufe, ab 80 % bestanden. */
export function bossSession(module: Pick<ModuleDef, 'id' | 'title' | 'drills'>): SessionConfig {
  const seed = newSeed()
  const pool = shuffle(mulberry32(hashSeed(seed, 'boss')), testable(module.drills))
  const slots: Slot[] = pool.length
    ? Array.from({ length: BOSS_ITEMS }, (_, i) => ({ drillId: pool[i % pool.length].id, difficulty: 3 as Difficulty, seed: hashSeed(seed, 'boss', i) }))
    : []
  return {
    title: `Boss-Test: ${module.title}`,
    subtitle: `${BOSS_ITEMS} Aufgaben auf höchster Stufe`,
    kind: 'test',
    drillIds: pool.map((d) => d.id),
    difficulty: 3,
    mode: 'accuracy',
    length: BOSS_ITEMS,
    seed,
    backTo: `/modul/${module.id}/boss`,
    slots,
    passMark: BOSS_PASS,
  }
}

/** Verteilt `total` Plätze proportional zu den Gewichten (Verfahren der größten Reste). */
export function allocate(total: number, weights: Record<number, number>): Record<number, number> {
  const keys = Object.keys(weights).map(Number)
  const sum = keys.reduce((a, k) => a + weights[k], 0)
  const exact = keys.map((k) => (total * weights[k]) / sum)
  const out: Record<number, number> = {}
  keys.forEach((k, i) => (out[k] = Math.floor(exact[i])))
  let rest = total - keys.reduce((a, k) => a + out[k], 0)
  const byFraction = keys.map((k, i) => ({ k, frac: exact[i] - Math.floor(exact[i]) })).sort((a, b) => b.frac - a.frac || a.k - b.k)
  for (const { k } of byFraction) {
    if (rest <= 0) break
    out[k]++
    rest--
  }
  return out
}

/** Gewicht der Module in der Prüfung = ihr Umfang im Curriculum (Minuten). */
export const EXAM_WEIGHTS: Record<number, number> = { 1: 50, 2: 75, 3: 70, 4: 75, 5: 75, 6: 60, 7: 50 }
const DIFFICULTY_CYCLE: Difficulty[] = [2, 1, 3, 2, 2, 3, 1, 2]

/** Prüfung: 40 gemischte Items aus allen Modulen, gewichtet nach Modulumfang. */
export function examSession(drills: readonly DrillType[], total = EXAM_ITEMS): SessionConfig {
  const seed = newSeed()
  const rng = mulberry32(hashSeed(seed, 'exam'))
  const eligible = testable(drills)
  const weights: Record<number, number> = {}
  for (const d of eligible) weights[d.moduleId] = EXAM_WEIGHTS[d.moduleId]
  const perModule = eligible.length ? allocate(total, weights) : {}
  const slots: Slot[] = []
  for (const moduleId of Object.keys(perModule).map(Number)) {
    const pool = shuffle(rng, eligible.filter((d) => d.moduleId === moduleId))
    for (let i = 0; i < perModule[moduleId]; i++) {
      slots.push({
        drillId: pool[i % pool.length].id,
        difficulty: DIFFICULTY_CYCLE[(i + moduleId) % DIFFICULTY_CYCLE.length],
        seed: hashSeed(seed, 'exam', moduleId, i),
      })
    }
  }
  return {
    title: 'Prüfung',
    subtitle: `${slots.length} gemischte Aufgaben aus allen Modulen`,
    kind: 'test',
    drillIds: eligible.map((d) => d.id),
    difficulty: 2,
    mode: 'accuracy',
    length: slots.length,
    seed,
    backTo: '/pruefung',
    slots: shuffle(rng, slots),
  }
}

/** „Schwächen nochmal üben“: gleiche Einstellungen, nur die Drills mit Fehlern. */
export function weaknessSession(prev: SessionConfig, weakDrillIds: string[]): SessionConfig {
  return {
    title: 'Schwächen üben',
    subtitle: 'Die Drills, in denen eben Fehler passiert sind',
    kind: 'training',
    drillIds: weakDrillIds,
    difficulty: prev.kind === 'test' ? 'adaptive' : prev.difficulty,
    mode: prev.mode,
    length: DRILL_LENGTH,
    seed: newSeed(),
    backTo: prev.backTo,
  }
}

/** Dieselbe Session noch einmal mit neuen Items. */
export function againSession(prev: SessionConfig, drills: readonly DrillType[], modules: readonly ModuleDef[]): SessionConfig {
  if (prev.kind === 'test') {
    const boss = modules.find((m) => prev.backTo === `/modul/${m.id}/boss`)
    return boss ? bossSession(boss) : examSession(drills)
  }
  return { ...prev, seed: newSeed() }
}
