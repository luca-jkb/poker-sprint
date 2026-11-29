import { type Action, type HandState, applyAction, startHand } from './betting'
import { botDecide } from './botplay'
import type { BotType } from './bots'
import { type Card, parseCards } from './cards'
import type { HandRanking } from './ranking'
import { hashSeed, mulberry32 } from './rng'
import { HERO, type Step, type TableState, act, handOver, newTable, nextHand } from './table'
import type { Context } from './tags'

/** Hilfen für Tests: präparierte Decks, vorgespielte Hände, Simulationen ganz ohne Mensch. */

/** Deck mit festen Karten: Sitz i bekommt `holes[i]`, das Board liegt wie angegeben; der Rest wird aufgefüllt. */
export function stackedDeck(holes: Record<number, string>, board = '', seats = 6): Card[] {
  const deck = new Array<Card>(52).fill(-1)
  const used = new Set<Card>()
  const place = (at: number, text: string): void =>
    parseCards(text).forEach((c, k) => {
      deck[at + k] = c
      used.add(c)
    })
  for (const [seat, text] of Object.entries(holes)) place(2 * Number(seat), text)
  place(2 * seats, board)
  let next = 0
  for (let i = 0; i < 52; i++) {
    if (deck[i] >= 0) continue
    while (used.has(next)) next++
    deck[i] = next
    used.add(next)
  }
  return deck
}

/** Spielt eine Folge von Aktionen und merkt sich jeden Schritt. */
export function playActions(start: HandState, actions: readonly Action[]): { state: HandState; steps: Step[] } {
  let state = start
  const steps: Step[] = []
  for (const action of actions) {
    steps.push({ before: state, action })
    state = applyAction(state, action)
  }
  return { state, steps }
}

/** Cash-Hand (Blinds 0,50 $/1 $, Stack 100 $) mit dem Button auf Sitz 0: Sitz 1 = SB, 2 = BB, 3 = UTG, 4 = HJ, 5 = CO. */
export const cashHand = (holes: Record<number, string>, board = ''): HandState =>
  startHand({ stacks: new Array<number>(6).fill(10_000), button: 0, sb: 50, bb: 100, deck: stackedDeck(holes, board) })

export const F: Action = { type: 'fold' }
export const X: Action = { type: 'check' }
export const C: Action = { type: 'call' }
export const R = (to: number): Action => ({ type: 'raise', to })
export const B = (to: number): Action => ({ type: 'bet', to })

/** Simuliert `hands` Hände; auf dem Hero-Sitz spielt ein Bot des Typs `heroType`. */
export function simulate(bots: BotType[], heroType: BotType, hands: number, seed: number, ranking: HandRanking, mode: Context = 'cash'): TableState {
  let t = newTable({ mode, bots, seed })
  for (let h = 1; ; h++) {
    while (!handOver(t)) {
      const seat = t.hand.toAct
      const type = seat === HERO ? heroType : bots[seat - 1]
      t = act(t, botDecide(type, t.hand, ranking, mulberry32(hashSeed(seed, 'sim', t.handNo, t.steps.length)), mode))
    }
    if (h >= hands || t.over) return t
    t = nextHand(t)
  }
}
