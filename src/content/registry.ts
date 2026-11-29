import { equityAsync, getRanking, rangeEquityAsync } from '../engine/compute'
import { hashSeed, mulberry32 } from '../engine/rng'
import * as m1 from './modules/m1'
import * as m2 from './modules/m2'
import * as m3 from './modules/m3'
import * as m4 from './modules/m4'
import * as m5 from './modules/m5'
import * as m6 from './modules/m6'
import * as m7 from './modules/m7'
import { META } from './modules/meta'
import type { Concept, Difficulty, DrillType, Env, Item, Lesson, ModuleDef } from './types'
import { vocabConcept, vocabDrill } from './vocab'

const PARTS = [m1, m2, m3, m4, m5, m6, m7]

export const MODULES: ModuleDef[] = META.map((meta, i) => ({
  ...meta,
  // Jedes Modul beginnt mit seinen Vokabeln.
  concepts: [vocabConcept(meta.id), ...PARTS[i].concepts],
  lessons: PARTS[i].lessons,
  drills: [vocabDrill(meta.id, meta.context), ...PARTS[i].drills],
  tools: PARTS[i].tools,
}))

export const ALL_DRILLS: DrillType[] = MODULES.flatMap((m) => m.drills)
export const ALL_LESSONS: Lesson[] = MODULES.flatMap((m) => m.lessons)
export const ALL_CONCEPTS: Concept[] = MODULES.flatMap((m) => m.concepts)

export const getModule = (id: number): ModuleDef | undefined => MODULES.find((m) => m.id === id)
export const getDrill = (id: string): DrillType | undefined => ALL_DRILLS.find((d) => d.id === id)
export const getLesson = (id: string): Lesson | undefined => ALL_LESSONS.find((l) => l.id === id)
export const conceptTitle = (id: string): string => ALL_CONCEPTS.find((c) => c.id === id)?.title ?? id

export const ENV: Env = { equity: equityAsync, rangeEquity: rangeEquityAsync, ranking: getRanking }

export const DEFAULT_TEST_TIME_MS = 45_000

/**
 * Wie makeItem, aber das Item soll eines der gewünschten Konzepte trainieren (Drills mischen
 * teils mehrere Konzepte). Probiert deterministisch weitere Seeds und notfalls höhere Stufen.
 */
export async function makeFocusedItem(drillId: string, seed: number, difficulty: Difficulty, wanted?: readonly string[]): Promise<Item> {
  const first = await makeItem(drillId, seed, difficulty)
  if (!wanted || first.concepts.some((c) => wanted.includes(c))) return first
  for (let level = difficulty; level <= 3; level++) {
    for (let k = 1; k <= 8; k++) {
      const item = await makeItem(drillId, hashSeed(seed, 'fokus', k), level as Difficulty)
      if (item.concepts.some((c) => wanted.includes(c))) return item
    }
  }
  return first
}

/** Erzeugt ein Item deterministisch aus Drill, Stufe und Seed. */
export async function makeItem(drillId: string, seed: number, difficulty: Difficulty): Promise<Item> {
  const drill = getDrill(drillId)
  if (!drill) throw new Error(`Unbekannter Drill: ${drillId}`)
  const rng = mulberry32(hashSeed(drillId, difficulty, seed))
  const body = await drill.generate(rng, difficulty, ENV)
  return {
    ...body,
    id: `${drillId}:${difficulty}:${seed}`,
    drillId,
    moduleId: drill.moduleId,
    seed,
    difficulty,
    concepts: body.concepts ?? drill.concepts,
    context: drill.context,
    sources: body.sources ?? drill.sources,
    timeLimitMs: drill.testTimeMs ?? DEFAULT_TEST_TIME_MS,
  }
}
