import { type Card, type Combo, RANK_CHARS, makeCard, rankOf, suitOf } from './cards'

/**
 * Ranges auf Basis der 169 Handklassen ("AA", "AKs", "AKo").
 * Notation [MIT L4]: s = suited, o = offsuit, ohne Suffix = beides,
 * "+" = und besser (QQ+ = QQ, KK, AA; K9s+ = K9s bis KQs), "22-JJ" = Bereich.
 */
export type HandClass = string

export const TOTAL_COMBOS = 1326
/** Reihenfolge der Ränge im 13×13-Grid (Zeile/Spalte 0 = Ass). */
export const GRID_RANKS = 'AKQJT98765432'

/** Grid-Zelle → Handklasse. Oberhalb der Diagonale suited, unterhalb offsuit. */
export function classAt(row: number, col: number): HandClass {
  if (row === col) return GRID_RANKS[row] + GRID_RANKS[col]
  return row < col ? GRID_RANKS[row] + GRID_RANKS[col] + 's' : GRID_RANKS[col] + GRID_RANKS[row] + 'o'
}

/** Alle 169 Klassen in Grid-Reihenfolge (zeilenweise). */
export const ALL_CLASSES: readonly HandClass[] = Array.from({ length: 169 }, (_, i) =>
  classAt(Math.floor(i / 13), i % 13),
)

export function classOf(c1: Card, c2: Card): HandClass {
  const r1 = rankOf(c1)
  const r2 = rankOf(c2)
  const hi = Math.max(r1, r2)
  const lo = Math.min(r1, r2)
  if (hi === lo) return RANK_CHARS[hi] + RANK_CHARS[lo]
  return RANK_CHARS[hi] + RANK_CHARS[lo] + (suitOf(c1) === suitOf(c2) ? 's' : 'o')
}

export const isPair = (cls: HandClass): boolean => cls.length === 2
export const isSuited = (cls: HandClass): boolean => cls[2] === 's'
/** Ränge (0..12) einer Klasse: [hoch, niedrig]. */
export const classRanks = (cls: HandClass): [number, number] => [
  RANK_CHARS.indexOf(cls[0]),
  RANK_CHARS.indexOf(cls[1]),
]

/** Paar 6, suited 4, offsuit 12. */
export const comboCount = (cls: HandClass): number => (isPair(cls) ? 6 : isSuited(cls) ? 4 : 12)

export function classCombos(cls: HandClass): Combo[] {
  const [hi, lo] = classRanks(cls)
  const out: Combo[] = []
  for (let s1 = 0; s1 < 4; s1++) {
    for (let s2 = 0; s2 < 4; s2++) {
      if (isPair(cls)) {
        if (s1 < s2) out.push([makeCard(hi, s1), makeCard(lo, s2)])
      } else if (isSuited(cls) === (s1 === s2)) {
        out.push([makeCard(hi, s1), makeCard(lo, s2)])
      }
    }
  }
  return out
}

interface ParsedHand {
  hi: number
  lo: number
  kind: 's' | 'o' | ''
}

function parseHand(text: string): ParsedHand {
  const m = /^([2-9TJQKA])([2-9TJQKA])([so]?)$/i.exec(text)
  if (!m) throw new Error(`Ungültige Hand in Range: "${text}"`)
  const a = RANK_CHARS.indexOf(m[1].toUpperCase())
  const b = RANK_CHARS.indexOf(m[2].toUpperCase())
  const kind = m[3].toLowerCase() as ParsedHand['kind']
  if (a === b && kind) throw new Error(`Paar mit s/o-Suffix: "${text}"`)
  return { hi: Math.max(a, b), lo: Math.min(a, b), kind }
}

function addHand(out: Set<HandClass>, hi: number, lo: number, kind: ParsedHand['kind']): void {
  const base = RANK_CHARS[hi] + RANK_CHARS[lo]
  if (hi === lo) out.add(base)
  else if (kind) out.add(base + kind)
  else {
    out.add(base + 's')
    out.add(base + 'o')
  }
}

/** "55+, A2s+, K9s+, 22-JJ, AK, Broadway" → Menge der Handklassen. */
export function parseRange(text: string): Set<HandClass> {
  const out = new Set<HandClass>()
  for (const raw of text.split(/[,;]/)) {
    const tok = raw.trim().replace(/[\u2013\u2014]/g, '-')
    if (!tok) continue
    if (/^broadway$/i.test(tok)) {
      // Beide Karten Zehn oder höher.
      for (let hi = 8; hi <= 12; hi++) for (let lo = 8; lo <= hi; lo++) addHand(out, hi, lo, '')
      continue
    }
    const parts = tok.split('-')
    if (parts.length === 2) {
      const a = parseHand(parts[0].trim())
      const b = parseHand(parts[1].trim())
      const aPair = a.hi === a.lo
      const bPair = b.hi === b.lo
      if (aPair && bPair) {
        for (let r = Math.min(a.hi, b.hi); r <= Math.max(a.hi, b.hi); r++) addHand(out, r, r, '')
      } else if (!aPair && !bPair && a.hi === b.hi && a.kind === b.kind) {
        for (let lo = Math.min(a.lo, b.lo); lo <= Math.max(a.lo, b.lo); lo++) addHand(out, a.hi, lo, a.kind)
      } else {
        throw new Error(`Ungültiger Bereich in Range: "${tok}"`)
      }
    } else if (parts.length === 1) {
      const plus = tok.endsWith('+')
      const h = parseHand(plus ? tok.slice(0, -1) : tok)
      if (!plus) addHand(out, h.hi, h.lo, h.kind)
      else if (h.hi === h.lo) for (let r = h.hi; r <= 12; r++) addHand(out, r, r, '')
      else for (let lo = h.lo; lo < h.hi; lo++) addHand(out, h.hi, lo, h.kind)
    } else {
      throw new Error(`Ungültiges Range-Token: "${tok}"`)
    }
  }
  return out
}

export function countCombos(range: Iterable<HandClass>): number {
  let n = 0
  for (const cls of range) n += comboCount(cls)
  return n
}

/** Anteil aller 1.326 Starthände in Prozent. */
export const rangePercent = (range: Iterable<HandClass>): number => (countCombos(range) / TOTAL_COMBOS) * 100

/** Alle konkreten Combos der Range, ohne tote Karten (Card Removal). */
export function rangeCombos(range: Iterable<HandClass>, dead: readonly Card[] = []): Combo[] {
  const out: Combo[] = []
  for (const cls of range) {
    for (const combo of classCombos(cls)) {
      if (!dead.includes(combo[0]) && !dead.includes(combo[1])) out.push(combo)
    }
  }
  return out
}

/** Kompakte Notation einer Range, z. B. "55+, A2s+, K9s+, AJo+, KQo". */
export function formatRange(range: ReadonlySet<HandClass>): string {
  const parts: string[] = []
  // Paare: Läufe von oben nach unten.
  let r = 12
  while (r >= 0) {
    if (!range.has(RANK_CHARS[r] + RANK_CHARS[r])) {
      r--
      continue
    }
    let end = r
    while (end - 1 >= 0 && range.has(RANK_CHARS[end - 1] + RANK_CHARS[end - 1])) end--
    const lo = RANK_CHARS[end] + RANK_CHARS[end]
    const hi = RANK_CHARS[r] + RANK_CHARS[r]
    parts.push(r === 12 ? (end === 12 ? 'AA' : `${lo}+`) : end === r ? hi : `${lo}-${hi}`)
    r = end - 1
  }
  for (const kind of ['s', 'o'] as const) {
    for (let hi = 12; hi >= 1; hi--) {
      let lo = hi - 1
      while (lo >= 0) {
        if (!range.has(RANK_CHARS[hi] + RANK_CHARS[lo] + kind)) {
          lo--
          continue
        }
        let end = lo
        while (end - 1 >= 0 && range.has(RANK_CHARS[hi] + RANK_CHARS[end - 1] + kind)) end--
        const top = RANK_CHARS[hi] + RANK_CHARS[lo] + kind
        const bottom = RANK_CHARS[hi] + RANK_CHARS[end] + kind
        parts.push(lo === hi - 1 ? (end === lo ? top : `${bottom}+`) : end === lo ? top : `${bottom}-${top}`)
        lo = end - 1
      }
    }
  }
  return parts.join(', ')
}
