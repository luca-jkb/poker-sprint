import type { Position } from '../engine/betting'
import type { Card } from '../engine/cards'
import type { equityAsync, getRanking, rangeEquityAsync } from '../engine/compute'
import type { HandClass } from '../engine/ranges'
import type { Rng } from '../engine/rng'
import type { Context, Rating, SourceTag } from '../engine/tags'

/** Datenmodell für Inhalte: SourceTag, Concept, Module, Lesson, DrillType, Item. */
export type { Context, Rating, SourceTag }
export type Difficulty = 1 | 2 | 3
export type ModuleId = 1 | 2 | 3 | 4 | 5 | 6 | 7
/** Pastellfarben des Design-Systems; jedes Modul hat eine feste Farbe. */
export type Pastel = 'lavender' | 'pink' | 'mint' | 'yellow' | 'rose'

export interface Concept {
  id: string
  moduleId: ModuleId
  title: string
}

// ---------- Darstellung eines Spots ----------

export interface SceneHand {
  label: string
  cards: Card[]
  /** Kleine Zeile unter den Karten, z. B. der Name der Hand. */
  note?: string
}

/** Beschriftete Karten-Reihe, z. B. eine Handkategorie oder die Outs eines Draws. */
export interface CardGroup {
  label: string
  cards: Card[]
  note?: string
  /** Die Karten paarweise zeigen: jede Combo als zwei Karten nebeneinander. */
  pairs?: boolean
  /** Bei `pairs`: Nummern der Combos, die gestrichen sind (z. B. durch Card Removal). */
  crossed?: number[]
}

export interface SceneSeat {
  pos: Position
  hero?: boolean
  /** Kurztext der Aktion, z. B. "Raise 2,50 $", "Fold". */
  action?: string
  folded?: boolean
  /** Anzeige unter dem Sitz, z. B. "100 $" oder "M 6". */
  info?: string
  /** Eigene Beschriftung statt der Position, z. B. "Spieler 2". */
  label?: string
}

export interface Scene {
  hands?: SceneHand[]
  board?: Card[]
  /** Karten, die hervorgehoben werden (z. B. die fünf Karten der Gewinnerhand); die übrigen treten zurück. */
  glow?: Card[]
  /** Karten-Reihen untereinander, z. B. die Handrankings oder die Outs. */
  groups?: CardGroup[]
  seats?: SceneSeat[]
  /** Text in der Tischmitte, z. B. "Pot 12 $". */
  center?: string
  /** Kennzahlen als Label → Wert (Pot, Bet, Stack …). */
  facts?: [string, string][]
  /**
   * Range-Grid zum Anzeigen: `classes` = Raise (lila), `call` = Call (blau), `compare` = gemalte Range.
   * `hideStats` blendet Combos und Prozent aus, für Aufgaben, in denen genau das gefragt ist.
   */
  grid?: { title: string; classes: HandClass[]; call?: HandClass[]; compare?: HandClass[]; hideStats?: boolean }
}

// ---------- Antwort-Eingaben ----------

export interface Option {
  id: string
  label: string
  /** Fester Shortcut (F, C, R …); sonst gelten die Ziffern 1 bis n. */
  hotkey?: string
  /** Die Antwort als Karten zeigen statt als Text (das Label bleibt für Screenreader und Auswertung). */
  cards?: Card[]
}

export interface PickItem {
  id: string
  label: string
  cards?: Card[]
}

export type Input =
  | { kind: 'choice'; options: Option[] }
  | { kind: 'number'; unit: string; hint?: string }
  | { kind: 'grid'; hint: string }
  | { kind: 'order'; items: PickItem[]; hint: string }
  | { kind: 'assign'; items: PickItem[]; buckets: Option[] }

export type Answer =
  | { kind: 'choice'; id: string }
  | { kind: 'number'; value: number }
  | { kind: 'grid'; classes: HandClass[] }
  | { kind: 'order'; ids: string[] }
  | { kind: 'assign'; map: Record<string, string> }
  /** "Weiß ich nicht" oder Zeit abgelaufen. */
  | { kind: 'skip' }

/** Faustregel-Check [MIT L1]: Faustregel vs. exakter Wert. Kippt die Entscheidung? */
export interface RuleCheck {
  rule: string
  ruleValue: string
  exactValue: string
  /** Kippt die Entscheidung? Fehlt, wenn die Aufgabe keine Entscheidung verlangt. */
  flips?: boolean
  note?: string
}

export interface Grade {
  correct: boolean
  rating: Rating
  /** 0..1, Teilpunkte bei Grid/Sortieren/Zuordnen. */
  score: number
  /** Kurz und direkt, z. B. "Fold." */
  headline: string
  /** 1 bis 3 Sätze mit Zahlen. */
  explanation: string
  /** Fehler in Big Blinds, wo berechenbar. Im Cash Game ist ein Big Blind ein Dollar. */
  evLossBb?: number
  ruleCheck?: RuleCheck
  /** Fehlertyp für den Leak-Tracker (z. B. aus dem Fehler-Katalog MIT L3). */
  leak?: string
  /** Zusätzliche Darstellung im Feedback (z. B. die korrekte Range). */
  reveal?: Scene
}

/** Was ein Generator liefert. */
export interface ItemBody {
  prompt: string
  /** Keine Glossar-Tooltips in der Frage, denn bei Vokabeln würden sie die Antwort verraten. */
  plainPrompt?: boolean
  scene?: Scene
  input: Input
  grade: (answer: Answer) => Grade
  /** Musterlösung: wird von `grade` als richtig gewertet. */
  solution: Answer
  /** Überschreibt die Konzept-Tags bzw. Quellen des Drills für dieses Item. */
  concepts?: string[]
  sources?: SourceTag[]
}

export interface Item extends ItemBody {
  /** drillId:difficulty:seed; daraus lässt sich das Item jederzeit neu erzeugen. */
  id: string
  drillId: string
  moduleId: ModuleId
  seed: number
  difficulty: Difficulty
  concepts: string[]
  context: Context
  sources: SourceTag[]
  /** Zeitlimit in Boss-Test und Prüfung (ms). */
  timeLimitMs: number
}

/** Dienste für Generatoren (im Browser per Web Worker). */
export interface Env {
  equity: typeof equityAsync
  rangeEquity: typeof rangeEquityAsync
  ranking: typeof getRanking
}

export interface DrillType {
  id: string
  moduleId: ModuleId
  title: string
  /** Lernziel in einem Satz. */
  goal: string
  /** Beschreibung der drei Schwierigkeitsstufen. */
  levels: [string, string, string]
  concepts: string[]
  context: Context
  sources: SourceTag[]
  /** Muster der Rückmeldung, z. B. "Fold. Du brauchst X % Equity, hast Y %. −Z $." */
  feedbackTemplate: string
  /** Ziel-Antwortzeit im Speed-Modus (ms). */
  speedTargetMs?: number
  /** Aufgaben pro Drill-Session, wenn es nicht die üblichen 10 sein sollen. */
  sessionLength?: number
  /** Zeitlimit pro Item in Boss-Test und Prüfung (ms), Standard 45 s. */
  testTimeMs?: number
  /** Gehört in den A-Teil (Advanced) des Moduls: exploitative Varianten. */
  advanced?: boolean
  /** false = kommt nicht in Boss-Test und Prüfung vor. */
  inTests?: boolean
  generate: (rng: Rng, difficulty: Difficulty, env: Env) => ItemBody | Promise<ItemBody>
}

// ---------- Lektionen ----------

/** Retrieval vor Erklärung: erst raten, dann aufdecken. */
export interface PreQuestion {
  prompt: string
  options: string[]
  /** Index der richtigen Option. */
  correct: number
  /** Karten oder Tisch zur Frage, schon vor dem Raten sichtbar. */
  scene?: Scene
}

/** MIT-Rat und Coach-Rat weichen ab → beide zeigen und den Kontext erklären. */
export interface Contrast {
  mit: string
  mitSource: SourceTag
  coach: string
  context: string
}

export interface WorkedStep {
  label: string
  calc: string
  result: string
  /** Faded Example: diese Lücke füllt der Lernende selbst. */
  blank?: { answer: number; tolerance: number; unit: string }
}

export type LessonCard =
  | {
      kind: 'concept'
      title: string
      question?: PreQuestion
      /** Absätze; **fett** wird hervorgehoben. */
      body: string[]
      /** Merksatz: eine Kernregel pro Karte. */
      rule: string
      sources: SourceTag[]
      contrast?: Contrast
      scene?: Scene
    }
  | {
      /** Worked Example (alle Schritte gezeigt) oder Faded Example (Schritte mit blank). */
      kind: 'worked'
      title: string
      intro: string
      /** Hand, Board oder Tisch zum Beispiel, steht über der Rechnung. */
      scene?: Scene
      steps: WorkedStep[]
      rule: string
      sources: SourceTag[]
      /** Nur wenn das Beispiel aus einem anderen Kontext stammt als das Modul. */
      context?: Context
    }
  | {
      /** Teach-back: in 60 s laut erklären, danach per Checkliste selbst bewerten. */
      kind: 'teachback'
      title: string
      task: string
      checklist: string[]
      sources: SourceTag[]
    }

export interface Lesson {
  id: string
  moduleId: ModuleId
  title: string
  /** Geschätzte Dauer, höchstens 7 Minuten. */
  minutes: number
  cards: LessonCard[]
  /** Optional und nicht prüfungsrelevant (Bonus-Story). */
  optional?: boolean
}

export interface ModuleDef {
  id: ModuleId
  title: string
  subtitle: string
  /** Lernziel in einem Satz (Modulkarte). */
  summary: string
  color: Pastel
  context: Context
  /** Lernziele. */
  goals: string[]
  concepts: Concept[]
  /** C = Concepts. */
  lessons: Lesson[]
  /** P = Practice und A = Advanced (drill.advanced). */
  drills: DrillType[]
  /** Eigene Seiten des Moduls (Arena, Visualizer, Rechner). */
  tools?: { title: string; description: string; route: string }[]
  sources: SourceTag[]
}
