import { type Action, type HandState, applyAction, startHand } from './betting'
import { botDecide } from './botplay'
import { BOT_TYPES, type BotType, typePosterior } from './bots'
import { shuffledDeck } from './cards'
import { type HudStats, addHandToHud, emptyHud } from './hud'
import type { HandRanking } from './ranking'
import { hashSeed, mulberry32, shuffle } from './rng'
import type { Context } from './tags'

/**
 * Simulator-Tisch: 6-max, Hero auf Sitz 0 gegen fünf Bots. Reine Logik ohne UI:
 * Jede Funktion liefert einen neuen Zustand. Alles ist über den Seed reproduzierbar.
 */
export const HERO = 0
export const SEATS = 6

/** Cash Game: Blinds 0,50 $/1 $, Stack 100 $. Ein Chip ist ein Cent (ein Hundertstel Big Blind); jede Hand startet mit vollen Stacks. */
export const CASH = { sb: 50, bb: 100, stack: 10_000 } as const

/** Sit & Go: 1.500 Chips, die Blinds steigen alle sechs Hände. Auszahlung wie im ICM-Beispiel [MIT L5]: 50/30/20 %. */
export const SNG = {
  stack: 1500,
  handsPerLevel: 6,
  levels: [
    { sb: 10, bb: 20, ante: 0 },
    { sb: 15, bb: 30, ante: 0 },
    { sb: 25, bb: 50, ante: 0 },
    { sb: 50, bb: 100, ante: 10 },
    { sb: 75, bb: 150, ante: 15 },
    { sb: 100, bb: 200, ante: 25 },
    { sb: 150, bb: 300, ante: 25 },
    { sb: 200, bb: 400, ante: 50 },
  ],
  payouts: [0.5, 0.3, 0.2],
} as const

export interface TableConfig {
  mode: Context
  /** Typen der fünf Bots für die Sitze 1 bis 5. */
  bots: readonly BotType[]
  seed: number
}

/** Eine Aktion mit dem Zustand davor; der handelnde Sitz ist `before.toAct`. */
export interface Step {
  before: HandState
  action: Action
}

export interface PlayedHand {
  no: number
  /** Blind-Level (nur Sit & Go). */
  level: number
  start: HandState
  steps: Step[]
  end: HandState
}

export interface TableState {
  config: TableConfig
  /** Nummer der laufenden Hand, ab 1. */
  handNo: number
  button: number
  /** Stacks zu Beginn der laufenden Hand. */
  stacks: number[]
  start: HandState
  hand: HandState
  steps: Step[]
  /** HUD je Sitz über alle abgeschlossenen Hände dieser Session. */
  hud: HudStats[]
  played: PlayedHand[]
  /** Sit & Go: Platz je Sitz, sobald er feststeht (1 = Sieger). */
  places: (number | null)[]
  /** Sit & Go beendet (Hero ausgeschieden oder Sieger). */
  over: boolean
}

/** Verteilt den gewählten Bot-Mix zufällig auf die Sitze 1 bis 5. */
export function seatBots(mix: readonly BotType[], seed: number): BotType[] {
  return shuffle(mulberry32(hashSeed(seed, 'seats')), [...mix])
}

export const typeOfSeat = (config: TableConfig, seat: number): BotType | null => (seat === HERO ? null : config.bots[seat - 1])

export const levelIndex = (handNo: number): number => Math.min(SNG.levels.length - 1, Math.floor((handNo - 1) / SNG.handsPerLevel))

export function blindsFor(config: TableConfig, handNo: number): { sb: number; bb: number; ante: number } {
  return config.mode === 'cash' ? { sb: CASH.sb, bb: CASH.bb, ante: 0 } : SNG.levels[levelIndex(handNo)]
}

function deal(config: TableConfig, handNo: number, button: number, stacks: number[]): { start: HandState; button: number } {
  const deck = shuffledDeck(mulberry32(hashSeed(config.seed, 'deck', handNo)))
  const start = startHand({ stacks, button, ...blindsFor(config, handNo), deck })
  return { start, button: start.button }
}

export function newTable(config: TableConfig): TableState {
  if (config.bots.length !== SEATS - 1) throw new Error(`Fünf Bots nötig, nicht ${config.bots.length}`)
  const stacks = new Array<number>(SEATS).fill(config.mode === 'cash' ? CASH.stack : SNG.stack)
  const d = deal(config, 1, hashSeed(config.seed, 'button') % SEATS, stacks)
  return {
    config,
    handNo: 1,
    button: d.button,
    stacks,
    start: d.start,
    hand: d.start,
    steps: [],
    hud: Array.from({ length: SEATS }, emptyHud),
    played: [],
    places: new Array<number | null>(SEATS).fill(null),
    over: false,
  }
}

/** Ist die laufende Hand zu Ende? */
export const handOver = (t: TableState): boolean => t.hand.toAct < 0

/** Führt die Aktion des Sitzes am Zug aus. Endet die Hand, werden HUD, Verlauf und Plätze fortgeschrieben. */
export function act(t: TableState, action: Action): TableState {
  if (handOver(t)) throw new Error('Die Hand ist beendet')
  const hand = applyAction(t.hand, action)
  const steps = [...t.steps, { before: t.hand, action }]
  if (hand.toAct >= 0) return { ...t, hand, steps }

  const hud = t.hud.map((h, seat) => addHandToHud({ hands: h.hands, vpip: { ...h.vpip }, rfi: { ...h.rfi } }, hand, seat))
  const played = [...t.played, { no: t.handNo, level: levelIndex(t.handNo), start: t.start, steps, end: hand }]
  const places = [...t.places]
  let over = false
  if (t.config.mode === 'tournament') {
    // Wer in dieser Hand ausscheidet, belegt die letzten freien Plätze, der kleinere Start-Stack den schlechteren.
    const alive = t.stacks.filter((x) => x > 0).length
    const busted = hand.stacks
      .map((x, seat) => ({ seat, out: t.stacks[seat] > 0 && x === 0 }))
      .filter((b) => b.out)
      .sort((a, b) => t.stacks[a.seat] - t.stacks[b.seat])
    busted.forEach((b, i) => (places[b.seat] = alive - i))
    const left = hand.stacks.filter((x) => x > 0).length
    if (left === 1) places[hand.stacks.findIndex((x) => x > 0)] = 1
    over = hand.stacks[HERO] === 0 || left === 1
  }
  return { ...t, hand, steps, hud, played, places, over }
}

/** Der Bot am Zug handelt nach der Strategie seines Typs. */
export function botAct(t: TableState, ranking: HandRanking): TableState {
  const type = typeOfSeat(t.config, t.hand.toAct)
  if (type === null) throw new Error('Hero ist am Zug')
  const rng = mulberry32(hashSeed(t.config.seed, 'bot', t.handNo, t.steps.length))
  return act(t, botDecide(type, t.hand, ranking, rng, t.config.mode))
}

/** Lässt die Bots handeln, bis Hero am Zug ist oder die Hand endet. */
export function runBots(t: TableState, ranking: HandRanking): TableState {
  let cur = t
  while (!handOver(cur) && cur.hand.toAct !== HERO) cur = botAct(cur, ranking)
  return cur
}

/** Teilt die nächste Hand aus: Der Button wandert weiter; im Cash Game starten alle wieder mit 100 $. */
export function nextHand(t: TableState): TableState {
  if (!handOver(t)) throw new Error('Die laufende Hand ist noch nicht beendet')
  if (t.over) throw new Error('Das Sit & Go ist beendet')
  const stacks = t.config.mode === 'cash' ? new Array<number>(SEATS).fill(CASH.stack) : [...t.hand.stacks]
  const handNo = t.handNo + 1
  let button = (t.button + 1) % SEATS
  while (stacks[button] === 0) button = (button + 1) % SEATS
  const d = deal(t.config, handNo, button, stacks)
  return { ...t, handNo, button: d.button, stacks, start: d.start, hand: d.start, steps: [] }
}

/** Vorwissen über einen unbekannten Sitz: der gewählte Bot-Mix. */
export function mixPrior(config: TableConfig): Record<BotType, number> {
  const prior = {} as Record<BotType, number>
  for (const t of BOT_TYPES) prior[t] = config.bots.filter((b) => b === t).length / config.bots.length
  return prior
}

/**
 * Geschätzter Spielertyp je Bot-Sitz aus dem HUD [MIT L2]: Start mit dem Default-Modell (Bot-Mix),
 * angepasst mit VPIP und Raise First In. Hero-Sitz: null.
 */
export function typeEstimates(t: TableState): (Record<BotType, number> | null)[] {
  const prior = mixPrior(t.config)
  return t.hud.map((h, seat) => (seat === HERO ? null : typePosterior({ vpip: h.vpip, rfi: h.rfi }, prior)))
}

/** Heros Ergebnis einer Hand in Chips. */
export const heroNet = (h: PlayedHand): number => h.end.result!.net[HERO]

/** Winrate im Cash Game in Big Blinds (= Dollar) pro 100 Hände. */
export function winrate(played: readonly PlayedHand[]): number {
  if (played.length === 0) return 0
  const bb = played.reduce((sum, h) => sum + heroNet(h) / h.start.bb, 0)
  return (bb / played.length) * 100
}
