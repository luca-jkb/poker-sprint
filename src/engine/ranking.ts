import { handVsRandom } from './equity'
import { ALL_CLASSES, type HandClass, TOTAL_COMBOS, classCombos, comboCount } from './ranges'

/**
 * Starthand-Ranking für "Top-x %": wird zur Laufzeit berechnet (nicht hartcodiert),
 * als All-in-Equity jeder Handklasse gegen eine Zufallshand.
 */
export interface HandRanking {
  /** Handklassen von stark nach schwach. */
  order: HandClass[]
  /** Equity gegen Zufallshand, 0..1. */
  equity: Record<HandClass, number>
}

export function computeRanking(iterationsPerClass = 20_000, seed = 12): HandRanking {
  const equity: Record<HandClass, number> = {}
  // Gleicher Seed für alle Klassen (Common Random Numbers): das Rauschen ist korreliert,
  // die Reihenfolge ähnlicher Hände wird dadurch stabiler.
  for (const cls of ALL_CLASSES) {
    equity[cls] = handVsRandom(classCombos(cls)[0], [], { iterations: iterationsPerClass, seed }).equity
  }
  const order = [...ALL_CLASSES].sort((a, b) => equity[b] - equity[a])
  return { order, equity }
}

/** Die stärksten Klassen, deren Combo-Anteil dem Ziel-Prozentsatz am nächsten kommt. */
export function topRange(ranking: HandRanking, percent: number): Set<HandClass> {
  const target = (percent / 100) * TOTAL_COMBOS
  const out = new Set<HandClass>()
  let combos = 0
  for (const cls of ranking.order) {
    const next = combos + comboCount(cls)
    if (Math.abs(next - target) > Math.abs(combos - target)) break
    out.add(cls)
    combos = next
  }
  return out
}

/** Bei welchem Top-x % (kumuliert, inkl. der Klasse selbst) eine Hand liegt. */
export function topPercentOf(ranking: HandRanking, cls: HandClass): number {
  let combos = 0
  for (const c of ranking.order) {
    combos += comboCount(c)
    if (c === cls) break
  }
  return (combos / TOTAL_COMBOS) * 100
}
