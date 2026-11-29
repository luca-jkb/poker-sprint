import type { LeakId } from '../engine/coach'
import { DRILL_LENGTH, type SessionConfig, newSeed } from './session'

/** Welche Drills zu welchem Leak aus dem Simulator passen ("wiederholen" im Leak-Loop [MIT L2]). */
export const LEAK_DRILLS: Record<LeakId, string[]> = {
  'pre-open': ['m2-rapid', 'm2-painter'],
  'pre-defend': ['m2-rapid'],
  'pre-3bet': ['m2-rapid'],
  'push-fold': ['m6-pushfold', 'm6-bbcall'],
  'post-callfold': ['m3-callfold', 'm3-potodds'],
  'post-cbet': ['m4-cbet', 'm4-textur'],
  'post-value': ['m4-kategorie', 'm5-river'],
  'post-bluff': ['m3-foldequity', 'm3-semibluff', 'm5-indiff'],
}

/** Trainings-Session zu den Leaks einer Simulator-Session. */
export function leakSession(leaks: readonly LeakId[]): SessionConfig {
  return {
    title: 'Leaks üben',
    subtitle: 'Drills zu den Schwächen aus deiner Simulator-Session',
    kind: 'training',
    drillIds: [...new Set(leaks.flatMap((l) => LEAK_DRILLS[l]))],
    difficulty: 'adaptive',
    mode: 'accuracy',
    length: DRILL_LENGTH,
    seed: newSeed(),
    backTo: '/simulator',
  }
}
