import type { HandClass } from '../engine/ranges'
import { comboCount } from '../engine/ranges'
import { type Rng, shuffle } from '../engine/rng'
import { num, usd } from './format'
import type { Answer, Grade, ItemBody, Option, PickItem, Rating, RuleCheck, Scene, SourceTag } from './types'

/** Baukasten für Items: jede Antwortart mit einheitlicher Bewertung. */
interface Common {
  prompt: string
  plainPrompt?: boolean
  scene?: Scene
  concepts?: string[]
  sources?: SourceTag[]
  ruleCheck?: RuleCheck
  reveal?: Scene
}

function body(c: Common, input: ItemBody['input'], solution: Answer, grade: ItemBody['grade']): ItemBody {
  return { prompt: c.prompt, plainPrompt: c.plainPrompt, scene: c.scene, input, grade, solution, concepts: c.concepts, sources: c.sources }
}

const rate = (correct: boolean, near = false): Rating => (correct ? 'green' : near ? 'yellow' : 'red')

export interface ChoiceSpec extends Common {
  options: Option[]
  /** Richtige Option(en); die erste ist die beste und steht in der Überschrift. */
  correct: string | string[]
  /** Vertretbare Antworten: gelb, halbe Punkte. */
  acceptable?: string[]
  /** Überschrift der Lösung; Standard: Label der besten Option. */
  headline?: string
  explain: string | ((chosen: string | null, correct: boolean) => string)
  /** EV-Verlust in Big Blinds (= Dollar) je gewählter Option (nur für falsche/vertretbare Antworten). */
  evLoss?: (chosen: string | null) => number | undefined
  leak?: (chosen: string | null) => string | undefined
}

export function choice(spec: ChoiceSpec): ItemBody {
  const correctIds = Array.isArray(spec.correct) ? spec.correct : [spec.correct]
  const best = spec.options.find((o) => o.id === correctIds[0])
  if (!best) throw new Error(`Lösung "${correctIds[0]}" ist keine Option: ${spec.prompt}`)
  return body(spec, { kind: 'choice', options: spec.options }, { kind: 'choice', id: correctIds[0] }, (answer: Answer): Grade => {
    const chosen = answer.kind === 'choice' ? answer.id : null
    const correct = chosen !== null && correctIds.includes(chosen)
    const near = chosen !== null && (spec.acceptable?.includes(chosen) ?? false)
    return {
      correct,
      rating: rate(correct, near),
      score: correct ? 1 : near ? 0.5 : 0,
      headline: `${spec.headline ?? best.label}.`,
      explanation: typeof spec.explain === 'string' ? spec.explain : spec.explain(chosen, correct),
      evLossBb: correct ? undefined : spec.evLoss?.(chosen),
      ruleCheck: spec.ruleCheck,
      leak: correct ? undefined : spec.leak?.(chosen),
      reveal: spec.reveal,
    }
  })
}

export interface NumericSpec extends Common {
  unit: string
  hint?: string
  answer: number
  /** Erlaubte absolute Abweichung für "richtig". */
  tolerance: number
  /** Bis hierhin "knapp daneben" (gelb). */
  nearTolerance?: number
  /** Anzeige der Lösung; Standard: Zahl + Einheit. */
  format?: (x: number) => string
  explain: string | ((value: number | null, correct: boolean) => string)
  evLoss?: (value: number | null) => number | undefined
  leak?: (value: number | null) => string | undefined
}

export function numeric(spec: NumericSpec): ItemBody {
  const show = spec.format ?? ((x: number) => (spec.unit === '$' ? usd(x) : `${num(x, Number.isInteger(x) ? 0 : 1)} ${spec.unit}`.trim()))
  return body(spec, { kind: 'number', unit: spec.unit, hint: spec.hint }, { kind: 'number', value: spec.answer }, (answer: Answer): Grade => {
    const value = answer.kind === 'number' && Number.isFinite(answer.value) ? answer.value : null
    const diff = value === null ? Infinity : Math.abs(value - spec.answer)
    const correct = diff <= spec.tolerance + 1e-9
    const near = !correct && diff <= (spec.nearTolerance ?? 0) + 1e-9
    return {
      correct,
      rating: rate(correct, near),
      score: correct ? 1 : near ? 0.5 : 0,
      headline: `${show(spec.answer)}.`,
      explanation: typeof spec.explain === 'string' ? spec.explain : spec.explain(value, correct),
      evLossBb: correct ? undefined : spec.evLoss?.(value),
      ruleCheck: spec.ruleCheck,
      leak: correct ? undefined : spec.leak?.(value),
      reveal: spec.reveal,
    }
  })
}

export interface GridSpec extends Common {
  hint: string
  /** Ziel-Range. */
  target: ReadonlySet<HandClass>
  title: string
  explain: string
  /** Ab diesem combo-gewichteten Score gilt die Antwort als richtig (Standard 0,9). */
  passScore?: number
}

/**
 * Range-Painter: Score = Combo-Schnittmenge / Combo-Vereinigung (combo-gewichtet).
 * Fehlende und zu viel gemalte Combos kosten gleich viel.
 */
export function gridScore(target: ReadonlySet<HandClass>, painted: Iterable<HandClass>): number {
  const mine = new Set(painted)
  let inter = 0
  let union = 0
  for (const cls of new Set([...target, ...mine])) {
    const n = comboCount(cls)
    union += n
    if (target.has(cls) && mine.has(cls)) inter += n
  }
  return union === 0 ? 1 : inter / union
}

export function grid(spec: GridSpec): ItemBody {
  const pass = spec.passScore ?? 0.9
  return body(spec, { kind: 'grid', hint: spec.hint }, { kind: 'grid', classes: [...spec.target] }, (answer: Answer): Grade => {
    const painted = answer.kind === 'grid' ? answer.classes : []
    const score = gridScore(spec.target, painted)
    const correct = score >= pass
    return {
      correct,
      rating: rate(correct, score >= pass - 0.15),
      score,
      headline: `${num(score * 100)} % Übereinstimmung.`,
      explanation: spec.explain,
      reveal: { grid: { title: spec.title, classes: [...spec.target], compare: painted } },
    }
  })
}

export interface OrderSpec extends Common {
  /** Items in der richtigen Reihenfolge; angezeigt werden sie gemischt. */
  ordered: PickItem[]
  hint: string
  explain: string
  rng: Rng
}

export function order(spec: OrderSpec): ItemBody {
  const shown = shuffle(spec.rng, spec.ordered.slice())
  const solution = spec.ordered.map((i) => i.label).join(' > ')
  return body(spec, { kind: 'order', items: shown, hint: spec.hint }, { kind: 'order', ids: spec.ordered.map((i) => i.id) }, (answer: Answer): Grade => {
    const ids = answer.kind === 'order' ? answer.ids : []
    let hits = 0
    spec.ordered.forEach((it, i) => {
      if (ids[i] === it.id) hits++
    })
    const score = hits / spec.ordered.length
    const correct = score === 1
    return {
      correct,
      rating: rate(correct, score >= 0.6),
      score,
      headline: `${solution}.`,
      explanation: spec.explain,
    }
  })
}

export interface AssignSpec extends Common {
  items: (PickItem & { bucket: string; why?: string })[]
  buckets: Option[]
  explain: string
}

export function assign(spec: AssignSpec): ItemBody {
  const items: PickItem[] = spec.items.map(({ id, label, cards }) => ({ id, label, cards }))
  const solution: Answer = { kind: 'assign', map: Object.fromEntries(spec.items.map((it) => [it.id, it.bucket])) }
  return body(spec, { kind: 'assign', items, buckets: spec.buckets }, solution, (answer: Answer): Grade => {
    const map = answer.kind === 'assign' ? answer.map : {}
    const wrong = spec.items.filter((it) => map[it.id] !== it.bucket)
    const score = 1 - wrong.length / spec.items.length
    const correct = wrong.length === 0
    const label = (id: string): string => spec.buckets.find((b) => b.id === id)?.label ?? id
    const fixes = wrong.map((it) => `${it.label} → ${label(it.bucket)}${it.why ? ` (${it.why})` : ''}`).join('; ')
    return {
      correct,
      rating: rate(correct, wrong.length === 1),
      score,
      headline: correct ? 'Alles richtig zugeordnet.' : `${spec.items.length - wrong.length} von ${spec.items.length} richtig.`,
      explanation: correct ? spec.explain : `${fixes}. ${spec.explain}`,
    }
  })
}

/** Optionen mit festen IDs aus Labels bauen. */
export function options(labels: readonly string[]): Option[] {
  return labels.map((label, i) => ({ id: String(i), label }))
}

/** Mischt Antwortoptionen und merkt sich, wo die richtige (Index 0 der Eingabe) landet. */
export function shuffledOptions(rng: Rng, correctLabel: string, wrongLabels: readonly string[]): { options: Option[]; correct: string } {
  const all = [{ id: 'ok', label: correctLabel }, ...wrongLabels.map((label, i) => ({ id: `w${i}`, label }))]
  return { options: shuffle(rng, all), correct: 'ok' }
}

/** Numerische Antwortoptionen sortiert anzeigen (kleinste zuerst). */
export function numericOptions(values: readonly number[], correct: number, show: (x: number) => string): { options: Option[]; correct: string } {
  const uniq = [...new Set(values)].sort((a, b) => a - b)
  return { options: uniq.map((v) => ({ id: String(v), label: show(v) })), correct: String(correct) }
}
