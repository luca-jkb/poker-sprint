/** Seedbarer Zufall. Alle Zufallselemente der App laufen über diese Funktionen. */
export type Rng = () => number

/** mulberry32: liefert Zahlen in [0, 1). */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Deterministischer 32-Bit-Hash (FNV-1a + Avalanche) aus beliebigen Teilen → Seed. */
export function hashSeed(...parts: (string | number)[]): number {
  const s = parts.join('|')
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}

/** Ganzzahl in [0, n). */
export const randInt = (rng: Rng, n: number): number => Math.floor(rng() * n)

/** Ganzzahl in [lo, hi] (beide inklusive). */
export const randRange = (rng: Rng, lo: number, hi: number): number => lo + randInt(rng, hi - lo + 1)

export const chance = (rng: Rng, p: number): boolean => rng() < p

export const pick = <T>(rng: Rng, arr: readonly T[]): T => arr[randInt(rng, arr.length)]

/** Fisher-Yates, in place. */
export function shuffle<T>(rng: Rng, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1)
    const t = arr[i]
    arr[i] = arr[j]
    arr[j] = t
  }
  return arr
}

/** k verschiedene Elemente (Reihenfolge zufällig). */
export function sample<T>(rng: Rng, arr: readonly T[], k: number): T[] {
  return shuffle(rng, arr.slice()).slice(0, k)
}

/** Index gemäß Gewichten (müssen nicht normiert sein). */
export function weightedIndex(rng: Rng, weights: readonly number[]): number {
  let total = 0
  for (const w of weights) total += w
  let x = rng() * total
  for (let i = 0; i < weights.length; i++) {
    x -= weights[i]
    if (x < 0) return i
  }
  return weights.length - 1
}
