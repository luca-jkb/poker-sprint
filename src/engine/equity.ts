import { type Card, type Combo, deckWithout } from './cards'
import { evaluate } from './evaluator'
import { mulberry32 } from './rng'

export interface EquityResult {
  /** Gewinnanteil inkl. halber Splits, 0..1. */
  equity: number
  win: number
  tie: number
  /** true = exakte Enumeration, false = Monte Carlo. */
  exact: boolean
  /** Gewertete Vergleiche (Enumeration) bzw. Iterationen (Monte Carlo). */
  samples: number
}

export interface EquityOptions {
  /** Gewichte parallel zu den Villain-Combos (Standard: alle 1). */
  weights?: readonly number[]
  /** Monte-Carlo-Iterationen (Standard und Minimum 20.000). */
  iterations?: number
  seed?: number
  /** Bis zu dieser Zahl an Evaluationen wird exakt enumeriert. */
  maxExactEvals?: number
}

export const MIN_ITERATIONS = 20_000

function choose(n: number, k: number): number {
  let r = 1
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i
  return r
}

/**
 * Equity einer Hand gegen eine (gewichtete) Range auf beliebigem Board (0, 3, 4 oder 5 Karten).
 * Card Removal: Villain-Combos, die Hero- oder Board-Karten enthalten, fallen weg.
 * Liegt das Board (Flop/Turn/River), wird exakt enumeriert; preflop per Monte Carlo.
 */
export function handVsRange(
  hero: Combo,
  villain: readonly Combo[],
  board: readonly Card[],
  opts: EquityOptions = {},
): EquityResult {
  const dead = [hero[0], hero[1], ...board]
  const combos: Combo[] = []
  const weights: number[] = []
  for (let i = 0; i < villain.length; i++) {
    const [a, b] = villain[i]
    const w = opts.weights ? opts.weights[i] : 1
    if (w > 0 && !dead.includes(a) && !dead.includes(b)) {
      combos.push(villain[i])
      weights.push(w)
    }
  }
  if (combos.length === 0) throw new Error('Villain-Range ist nach Card Removal leer')

  const need = 5 - board.length
  const live = deckWithout(dead)
  const base = 2 + board.length
  const hs: Card[] = [hero[0], hero[1], ...board, ...new Array<Card>(need).fill(0)]
  const vs: Card[] = hs.slice()
  let win = 0
  let tie = 0
  let total = 0

  const exactCost = choose(live.length, need) * (1 + combos.length)
  if (exactCost <= (opts.maxExactEvals ?? 5_000_000)) {
    const visit = (start: number, depth: number): void => {
      if (depth === need) {
        const heroScore = evaluate(hs)
        for (let k = 0; k < combos.length; k++) {
          const a = combos[k][0]
          const b = combos[k][1]
          let clash = false
          for (let t = base; t < 7; t++) {
            if (hs[t] === a || hs[t] === b) {
              clash = true
              break
            }
          }
          if (clash) continue
          vs[0] = a
          vs[1] = b
          const v = evaluate(vs)
          const w = weights[k]
          total += w
          if (heroScore > v) win += w
          else if (heroScore === v) tie += w
        }
        return
      }
      for (let i = start; i <= live.length - (need - depth); i++) {
        hs[base + depth] = live[i]
        vs[base + depth] = live[i]
        visit(i + 1, depth + 1)
      }
    }
    visit(0, 0)
    return { equity: (win + tie / 2) / total, win: win / total, tie: tie / total, exact: true, samples: total }
  }

  // Monte Carlo
  const iterations = Math.max(MIN_ITERATIONS, opts.iterations ?? MIN_ITERATIONS)
  const rng = mulberry32(opts.seed ?? 1)
  const used = new Uint8Array(52)
  for (const c of dead) used[c] = 1
  const cum = new Float64Array(combos.length)
  let acc = 0
  for (let i = 0; i < combos.length; i++) {
    acc += weights[i]
    cum[i] = acc
  }
  for (let it = 0; it < iterations; it++) {
    // Villain-Combo gemäß Gewicht ziehen (binäre Suche über die kumulierten Gewichte).
    const x = rng() * acc
    let lo = 0
    let hi = combos.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (cum[mid] > x) hi = mid
      else lo = mid + 1
    }
    const a = combos[lo][0]
    const b = combos[lo][1]
    used[a] = 1
    used[b] = 1
    for (let t = base; t < 7; t++) {
      let c = (rng() * 52) | 0
      while (used[c]) c = (rng() * 52) | 0
      used[c] = 1
      hs[t] = c
      vs[t] = c
    }
    vs[0] = a
    vs[1] = b
    const h = evaluate(hs)
    const v = evaluate(vs)
    if (h > v) win++
    else if (h === v) tie++
    used[a] = 0
    used[b] = 0
    for (let t = base; t < 7; t++) used[hs[t]] = 0
  }
  return {
    equity: (win + tie / 2) / iterations,
    win: win / iterations,
    tie: tie / iterations,
    exact: false,
    samples: iterations,
  }
}

/** Alle Zwei-Karten-Kombinationen aus dem Rest-Deck (Zufallshand). */
export function allCombos(dead: readonly Card[] = []): Combo[] {
  const live = deckWithout(dead)
  const out: Combo[] = []
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) out.push([live[i], live[j]])
  return out
}

/** Equity gegen eine Zufallshand. */
export function handVsRandom(hero: Combo, board: readonly Card[] = [], opts: EquityOptions = {}): EquityResult {
  return handVsRange(hero, allCombos([hero[0], hero[1], ...board]), board, opts)
}

/**
 * Equity einer Range gegen eine andere auf gegebenem Board (Monte Carlo).
 * Zieht je Iteration eine Combo aus jeder Range (ohne Kartenkonflikt) und die fehlenden Board-Karten.
 */
export function rangeVsRange(
  rangeA: readonly Combo[],
  rangeB: readonly Combo[],
  board: readonly Card[],
  opts: { iterations?: number; seed?: number; weightsA?: readonly number[]; weightsB?: readonly number[] } = {},
): EquityResult {
  // Mit Gewichten: Combos gemäß Gewicht ziehen (kumulierte Gewichte, binäre Suche).
  const prepare = (range: readonly Combo[], weights?: readonly number[]): { combos: Combo[]; cum: number[] | null } => {
    const combos: Combo[] = []
    const cum: number[] = []
    let acc = 0
    range.forEach((c, i) => {
      const w = weights ? weights[i] : 1
      if (w > 0 && !board.includes(c[0]) && !board.includes(c[1])) {
        combos.push(c)
        acc += w
        cum.push(acc)
      }
    })
    return { combos, cum: weights ? cum : null }
  }
  const draw = (r: { combos: Combo[]; cum: number[] | null }, x: number): Combo => {
    if (!r.cum) return r.combos[(x * r.combos.length) | 0]
    const target = x * r.cum[r.cum.length - 1]
    let lo = 0
    let hi = r.combos.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (r.cum[mid] > target) hi = mid
      else lo = mid + 1
    }
    return r.combos[lo]
  }
  const ra = prepare(rangeA, opts.weightsA)
  const rb = prepare(rangeB, opts.weightsB)
  const a = ra.combos
  const b = rb.combos
  if (a.length === 0 || b.length === 0) throw new Error('Leere Range')
  const iterations = Math.max(MIN_ITERATIONS, opts.iterations ?? MIN_ITERATIONS)
  const rng = mulberry32(opts.seed ?? 1)
  const used = new Uint8Array(52)
  for (const c of board) used[c] = 1
  const base = 2 + board.length
  const as: Card[] = [0, 0, ...board, ...new Array<Card>(5 - board.length).fill(0)]
  const bs: Card[] = as.slice()
  let win = 0
  let tie = 0
  let done = 0
  let guard = 0
  while (done < iterations && guard++ < iterations * 50) {
    const ca = draw(ra, rng())
    const cb = draw(rb, rng())
    if (ca[0] === cb[0] || ca[0] === cb[1] || ca[1] === cb[0] || ca[1] === cb[1]) continue
    used[ca[0]] = used[ca[1]] = used[cb[0]] = used[cb[1]] = 1
    for (let t = base; t < 7; t++) {
      let c = (rng() * 52) | 0
      while (used[c]) c = (rng() * 52) | 0
      used[c] = 1
      as[t] = c
      bs[t] = c
    }
    as[0] = ca[0]
    as[1] = ca[1]
    bs[0] = cb[0]
    bs[1] = cb[1]
    const sa = evaluate(as)
    const sb = evaluate(bs)
    if (sa > sb) win++
    else if (sa === sb) tie++
    used[ca[0]] = used[ca[1]] = used[cb[0]] = used[cb[1]] = 0
    for (let t = base; t < 7; t++) used[as[t]] = 0
    done++
  }
  if (done === 0) throw new Error('Ranges überschneiden sich vollständig')
  return { equity: (win + tie / 2) / done, win: win / done, tie: tie / done, exact: false, samples: done }
}

export interface WeightedRange {
  combos: readonly Combo[]
  /** Gewichte parallel zu den Combos (Standard: alle 1). */
  weights?: readonly number[]
}

/**
 * Equity einer Hand gegen mehrere (gewichtete) Gegner-Ranges. Hero gewinnt nur, wenn er alle schlägt;
 * Splits zählen anteilig. Ein einzelner Gegner wird wie in handVsRange gerechnet (exakt, sobald das Board liegt),
 * mehrere Gegner per Monte Carlo.
 */
export function handVsRanges(
  hero: Combo,
  villains: readonly WeightedRange[],
  board: readonly Card[],
  opts: { iterations?: number; seed?: number } = {},
): EquityResult {
  if (villains.length === 0) throw new Error('Mindestens eine Gegner-Range nötig')
  if (villains.length === 1) return handVsRange(hero, villains[0].combos, board, { weights: villains[0].weights, ...opts })

  const dead = [hero[0], hero[1], ...board]
  const ranges = villains.map((v) => {
    const combos: Combo[] = []
    const cum: number[] = []
    let acc = 0
    for (let i = 0; i < v.combos.length; i++) {
      const [a, b] = v.combos[i]
      const w = v.weights ? v.weights[i] : 1
      if (w > 0 && !dead.includes(a) && !dead.includes(b)) {
        combos.push(v.combos[i])
        acc += w
        cum.push(acc)
      }
    }
    if (combos.length === 0) throw new Error('Villain-Range ist nach Card Removal leer')
    return { combos, cum, total: acc }
  })

  const iterations = Math.max(MIN_ITERATIONS, opts.iterations ?? MIN_ITERATIONS)
  const rng = mulberry32(opts.seed ?? 1)
  const used = new Uint8Array(52)
  for (const c of dead) used[c] = 1
  const base = 2 + board.length
  const hs: Card[] = [hero[0], hero[1], ...board, ...new Array<Card>(5 - board.length).fill(0)]
  const vs: Card[] = hs.slice()
  const picked = new Array<Combo>(ranges.length)
  let win = 0
  let tie = 0
  let share = 0
  let done = 0
  for (let guard = 0; done < iterations && guard < iterations * 20; guard++) {
    // Je Gegner eine Combo gemäß Gewicht ziehen; bei Kartenkonflikt neu ziehen.
    let n = 0
    for (; n < ranges.length; n++) {
      const r = ranges[n]
      let found: Combo | null = null
      for (let attempt = 0; attempt < 12 && !found; attempt++) {
        const x = rng() * r.total
        let lo = 0
        let hi = r.combos.length - 1
        while (lo < hi) {
          const mid = (lo + hi) >> 1
          if (r.cum[mid] > x) hi = mid
          else lo = mid + 1
        }
        const c = r.combos[lo]
        if (!used[c[0]] && !used[c[1]]) found = c
      }
      if (!found) break
      picked[n] = found
      used[found[0]] = 1
      used[found[1]] = 1
    }
    if (n === ranges.length) {
      for (let t = base; t < 7; t++) {
        let c = (rng() * 52) | 0
        while (used[c]) c = (rng() * 52) | 0
        used[c] = 1
        hs[t] = c
        vs[t] = c
      }
      const h = evaluate(hs)
      let best = -1
      let bestCount = 0
      for (let k = 0; k < n; k++) {
        vs[0] = picked[k][0]
        vs[1] = picked[k][1]
        const v = evaluate(vs)
        if (v > best) {
          best = v
          bestCount = 1
        } else if (v === best) bestCount++
      }
      if (h > best) {
        win++
        share++
      } else if (h === best) {
        tie++
        share += 1 / (bestCount + 1)
      }
      for (let t = base; t < 7; t++) used[hs[t]] = 0
      done++
    }
    for (let k = 0; k < n; k++) {
      used[picked[k][0]] = 0
      used[picked[k][1]] = 0
    }
  }
  if (done === 0) throw new Error('Ranges lassen sich nicht ohne Kartenkonflikt kombinieren')
  return { equity: share / done, win: win / done, tie: tie / done, exact: false, samples: done }
}
