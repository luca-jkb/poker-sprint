import type { Card, Combo } from './cards'
import { evaluate } from './evaluator'
import { type Pot, buildPots, distributePots } from './pots'

/**
 * No-Limit-Hold'em-Wettlogik als reine State-Machine (2 bis 6 Spieler, UI-unabhängig).
 * Beträge sind ganze Chips. applyAction liefert einen neuen State, der alte bleibt unverändert.
 */
export type Street = 'preflop' | 'flop' | 'turn' | 'river'
export const STREETS: readonly Street[] = ['preflop', 'flop', 'turn', 'river']
export type ActionType = 'fold' | 'check' | 'call' | 'bet' | 'raise'
export type Position = 'UTG' | 'HJ' | 'CO' | 'BTN' | 'SB' | 'BB'

export interface Action {
  type: ActionType
  /** Bei bet/raise: Gesamteinsatz auf dieser Straße nach der Aktion ("Raise to"). */
  to?: number
}

export interface ActionRecord {
  seat: number
  street: Street
  type: ActionType | 'post'
  /** Chips, die mit dieser Aktion in den Pot gehen. */
  amount: number
  /** Einsatz des Sitzes auf dieser Straße nach der Aktion. */
  to: number
  allIn: boolean
  /** Pot vor der Aktion. */
  potBefore: number
  /** Betrag, den der Spieler vor der Aktion nachzahlen musste. */
  toCall: number
}

export interface HandConfig {
  /** Stack je Sitz; 0 = Sitz spielt nicht mit. */
  stacks: readonly number[]
  button: number
  sb: number
  bb: number
  ante?: number
  /** Gemischtes Deck. Sitz i bekommt deck[2i] und deck[2i+1], das Board ist deck[2n..2n+4]. */
  deck: readonly Card[]
}

export interface HandResult {
  pots: Pot[]
  /** Auszahlung je Sitz. */
  won: number[]
  /** Netto je Sitz (Auszahlung − Einsatz). */
  net: number[]
  showdown: boolean
  /** Hand-Score der Spieler im Showdown, sonst null. */
  scores: (number | null)[]
}

export interface HandState {
  seats: number
  button: number
  sbSeat: number
  bbSeat: number
  sb: number
  bb: number
  ante: number
  stacks: number[]
  startStacks: number[]
  /** Gesamteinsatz je Sitz in dieser Hand. */
  committed: number[]
  /** Einsatz je Sitz auf der aktuellen Straße. */
  streetBet: number[]
  inHand: boolean[]
  folded: boolean[]
  allIn: boolean[]
  hole: (Combo | null)[]
  fullBoard: Card[]
  board: Card[]
  street: Street
  /** Sitz am Zug, -1 = Hand beendet. */
  toAct: number
  currentBet: number
  /** Größe der letzten vollen Erhöhung (Mindest-Raise). */
  lastRaiseSize: number
  /** Bet-Level, bei dem der Sitz zuletzt gehandelt hat; -1 = auf dieser Straße noch nicht. */
  actedAtBet: number[]
  history: ActionRecord[]
  result: HandResult | null
}

export interface LegalActions {
  canCheck: boolean
  /** Betrag zum Callen (0 = nichts zu callen). Kann ein All-in für weniger sein. */
  callAmount: number
  canRaise: boolean
  /** Kleinster/größter erlaubter Gesamteinsatz bei bet/raise. maxRaiseTo = All-in. */
  minRaiseTo: number
  maxRaiseTo: number
}

const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0)

export const potTotal = (s: HandState): number => sum(s.committed)

const alive = (s: HandState, i: number): boolean => s.inHand[i] && !s.folded[i]
const canBet = (s: HandState, i: number): boolean => alive(s, i) && !s.allIn[i]

function nextSeat(s: Pick<HandState, 'seats' | 'inHand'>, from: number): number {
  for (let k = 1; k <= s.seats; k++) {
    const i = (from + k) % s.seats
    if (s.inHand[i]) return i
  }
  return from
}

/** Sitze im Uhrzeigersinn ab dem Sitz links vom Button (Reihenfolge postflop). */
export function seatsFromButton(s: Pick<HandState, 'seats' | 'inHand' | 'button'>): number[] {
  const out: number[] = []
  for (let k = 1; k <= s.seats; k++) {
    const i = (s.button + k) % s.seats
    if (s.inHand[i]) out.push(i)
  }
  return out
}

const POSITION_NAMES: Record<number, Position[]> = {
  // im Uhrzeigersinn ab dem Button
  2: ['SB', 'BB'],
  3: ['BTN', 'SB', 'BB'],
  4: ['BTN', 'SB', 'BB', 'CO'],
  5: ['BTN', 'SB', 'BB', 'HJ', 'CO'],
  6: ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'],
}

/** Position je Sitz (null = Sitz spielt nicht mit). Heads-up ist der Button der SB. */
export function positionsOf(s: Pick<HandState, 'seats' | 'inHand' | 'button'>): (Position | null)[] {
  const order = [s.button, ...seatsFromButton(s).filter((i) => i !== s.button)]
  const names = POSITION_NAMES[order.length]
  const out = new Array<Position | null>(s.seats).fill(null)
  order.forEach((seat, k) => (out[seat] = names[k]))
  return out
}

function put(s: HandState, i: number, amount: number, onStreet: boolean): void {
  s.stacks[i] -= amount
  s.committed[i] += amount
  if (onStreet) s.streetBet[i] += amount
  if (s.stacks[i] === 0) s.allIn[i] = true
}

export function startHand(cfg: HandConfig): HandState {
  const seats = cfg.stacks.length
  const inHand = cfg.stacks.map((x) => x > 0)
  const players = inHand.filter(Boolean).length
  if (players < 2 || players > 6) throw new Error(`2 bis 6 Spieler nötig, nicht ${players}`)
  let button = cfg.button % seats
  if (!inHand[button]) button = nextSeat({ seats, inHand }, button)
  const sbSeat = players === 2 ? button : nextSeat({ seats, inHand }, button)
  const bbSeat = nextSeat({ seats, inHand }, sbSeat)
  const s: HandState = {
    seats,
    button,
    sbSeat,
    bbSeat,
    sb: cfg.sb,
    bb: cfg.bb,
    ante: cfg.ante ?? 0,
    stacks: [...cfg.stacks],
    startStacks: [...cfg.stacks],
    committed: new Array<number>(seats).fill(0),
    streetBet: new Array<number>(seats).fill(0),
    inHand,
    folded: new Array<boolean>(seats).fill(false),
    allIn: new Array<boolean>(seats).fill(false),
    hole: inHand.map((x, i) => (x ? ([cfg.deck[2 * i], cfg.deck[2 * i + 1]] as const) : null)),
    fullBoard: cfg.deck.slice(2 * seats, 2 * seats + 5),
    board: [],
    street: 'preflop',
    toAct: -1,
    currentBet: cfg.bb,
    lastRaiseSize: cfg.bb,
    actedAtBet: new Array<number>(seats).fill(-1),
    history: [],
    result: null,
  }
  const post = (i: number, want: number, onStreet: boolean): void => {
    const amount = Math.min(want, s.stacks[i])
    if (amount <= 0) return
    const potBefore = potTotal(s)
    put(s, i, amount, onStreet)
    s.history.push({
      seat: i, street: 'preflop', type: 'post', amount, to: s.streetBet[i],
      allIn: s.allIn[i], potBefore, toCall: 0,
    })
  }
  if (s.ante > 0) for (let i = 0; i < seats; i++) if (inHand[i]) post(i, s.ante, false)
  post(sbSeat, cfg.sb, true)
  post(bbSeat, cfg.bb, true)
  advance(s, bbSeat)
  return s
}

function needsToAct(s: HandState, i: number): boolean {
  if (!canBet(s, i)) return false
  if (s.streetBet[i] < s.currentBet) return true
  if (s.actedAtBet[i] >= 0) return false
  // Noch nicht gehandelt, nichts zu callen: nur relevant, wenn noch jemand reagieren kann.
  for (let j = 0; j < s.seats; j++) if (j !== i && canBet(s, j)) return true
  return false
}

/** Setzt toAct auf den nächsten Spieler, wechselt die Straße oder beendet die Hand. */
function advance(s: HandState, from: number): void {
  const aliveSeats: number[] = []
  for (let i = 0; i < s.seats; i++) if (alive(s, i)) aliveSeats.push(i)
  if (aliveSeats.length === 1) return finish(s, false)

  for (let k = 1; k <= s.seats; k++) {
    const i = (from + k) % s.seats
    if (needsToAct(s, i)) {
      s.toAct = i
      return
    }
  }
  // Setzrunde beendet.
  const bettors = aliveSeats.filter((i) => !s.allIn[i]).length
  if (s.street === 'river' || bettors <= 1) return finish(s, true)
  s.street = STREETS[STREETS.indexOf(s.street) + 1]
  s.board = s.fullBoard.slice(0, s.street === 'flop' ? 3 : s.street === 'turn' ? 4 : 5)
  s.streetBet.fill(0)
  s.actedAtBet.fill(-1)
  s.currentBet = 0
  s.lastRaiseSize = s.bb
  advance(s, s.button)
}

function finish(s: HandState, showdown: boolean): void {
  const out = s.inHand.map((x, i) => !x || s.folded[i])
  const pots = buildPots(s.committed, out)
  const scores: (number | null)[] = new Array<number | null>(s.seats).fill(null)
  if (showdown) {
    s.board = s.fullBoard.slice()
    for (let i = 0; i < s.seats; i++) if (!out[i]) scores[i] = evaluate([...s.hole[i]!, ...s.fullBoard])
  }
  const won = distributePots(pots, scores.map((x, i) => (out[i] ? -1 : (x ?? 0))), s.seats, seatsFromButton(s))
  for (let i = 0; i < s.seats; i++) s.stacks[i] += won[i]
  s.toAct = -1
  s.result = { pots, won, net: won.map((w, i) => w - s.committed[i]), showdown, scores }
}

export function legalActions(s: HandState): LegalActions {
  const i = s.toAct
  if (i < 0) throw new Error('Hand ist beendet')
  const owed = s.currentBet - s.streetBet[i]
  const callAmount = Math.min(owed, s.stacks[i])
  const maxRaiseTo = s.streetBet[i] + s.stacks[i]
  let othersCanBet = false
  for (let j = 0; j < s.seats; j++) if (j !== i && canBet(s, j)) othersCanBet = true
  // Eine unvollständige All-in-Erhöhung öffnet die Runde nicht neu für Spieler, die schon gehandelt haben.
  const reopened = s.actedAtBet[i] < 0 || s.currentBet - s.actedAtBet[i] >= s.lastRaiseSize
  const canRaise = othersCanBet && reopened && maxRaiseTo > s.currentBet
  const minRaiseTo = Math.min(s.currentBet + s.lastRaiseSize, maxRaiseTo)
  return { canCheck: owed <= 0, callAmount: Math.max(0, callAmount), canRaise, minRaiseTo, maxRaiseTo }
}

export function applyAction(prev: HandState, action: Action): HandState {
  const la = legalActions(prev)
  const s: HandState = {
    ...prev,
    stacks: [...prev.stacks],
    committed: [...prev.committed],
    streetBet: [...prev.streetBet],
    folded: [...prev.folded],
    allIn: [...prev.allIn],
    actedAtBet: [...prev.actedAtBet],
    history: [...prev.history],
  }
  const i = s.toAct
  const potBefore = potTotal(s)
  const toCall = la.callAmount
  let type: ActionType = action.type
  let amount = 0
  switch (action.type) {
    case 'fold':
      s.folded[i] = true
      break
    case 'check':
      if (!la.canCheck) throw new Error('Check nicht möglich: es ist ein Einsatz offen')
      break
    case 'call':
      if (toCall <= 0) throw new Error('Nichts zu callen')
      amount = toCall
      put(s, i, amount, true)
      break
    case 'bet':
    case 'raise': {
      const to = action.to
      if (to === undefined) throw new Error('bet/raise braucht "to"')
      if (!la.canRaise) throw new Error('Erhöhen ist hier nicht erlaubt')
      if (to > la.maxRaiseTo || (to < la.minRaiseTo && to !== la.maxRaiseTo) || to <= s.currentBet) {
        throw new Error(`Ungültige Erhöhung auf ${to} (erlaubt ${la.minRaiseTo} bis ${la.maxRaiseTo})`)
      }
      type = s.currentBet === 0 ? 'bet' : 'raise'
      amount = to - s.streetBet[i]
      put(s, i, amount, true)
      const raiseSize = to - s.currentBet
      if (raiseSize >= s.lastRaiseSize) s.lastRaiseSize = raiseSize
      s.currentBet = to
      break
    }
  }
  s.actedAtBet[i] = s.currentBet
  s.history.push({ seat: i, street: s.street, type, amount, to: s.streetBet[i], allIn: s.allIn[i], potBefore, toCall })
  advance(s, i)
  return s
}
