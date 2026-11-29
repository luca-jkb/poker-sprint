import { describe, expect, it } from 'vitest'
import { type Card, fullDeck, parseCards, shuffledDeck } from './cards'
import {
  type Action, type HandState, applyAction, legalActions, positionsOf, potTotal, startHand,
} from './betting'
import { mulberry32, randInt } from './rng'

const BB = 100
const SB = 50

/** Deck, bei dem Sitz i die angegebenen Hole Cards bekommt und das Board feststeht. */
function riggedDeck(holes: string[], board: string): Card[] {
  const front = [...holes.flatMap((h) => parseCards(h)), ...parseCards(board)]
  return [...front, ...fullDeck().filter((c) => !front.includes(c))]
}

function play(s: HandState, ...actions: (Action | string)[]): HandState {
  for (const a of actions) {
    s = applyAction(s, typeof a === 'string' ? { type: a as Action['type'] } : a)
  }
  return s
}
const to = (n: number): Action => ({ type: 'raise', to: n })

const sixMax = (stacks = [10000, 10000, 10000, 10000, 10000, 10000], deck = fullDeck()): HandState =>
  startHand({ stacks, button: 0, sb: SB, bb: BB, deck })

describe('Wettlogik: Preflop', () => {
  it('Blinds, Positionen und Reihenfolge im 6-max', () => {
    const s = sixMax()
    expect(positionsOf(s)).toEqual(['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'])
    expect(s.committed).toEqual([0, 50, 100, 0, 0, 0])
    expect(s.toAct).toBe(3) // UTG zuerst
    expect(potTotal(s)).toBe(150)
    const la = legalActions(s)
    expect(la.canCheck).toBe(false)
    expect(la.callAmount).toBe(100)
    expect(la.minRaiseTo).toBe(200)
    expect(la.maxRaiseTo).toBe(10000)
  })

  it('Walk: alle folden, der BB gewinnt den SB', () => {
    const s = play(sixMax(), 'fold', 'fold', 'fold', 'fold', 'fold')
    expect(s.toAct).toBe(-1)
    expect(s.result!.showdown).toBe(false)
    expect(s.result!.net).toEqual([0, -50, 50, 0, 0, 0])
    expect(s.stacks).toEqual([10000, 9950, 10050, 10000, 10000, 10000])
  })

  it('BB hat nach Limps die Option (Check oder Raise)', () => {
    let s = play(sixMax(), 'call', 'fold', 'fold', 'fold', 'call')
    expect(s.toAct).toBe(2)
    expect(s.street).toBe('preflop')
    const la = legalActions(s)
    expect(la.canCheck).toBe(true)
    expect(la.canRaise).toBe(true)
    s = play(s, 'check')
    expect(s.street).toBe('flop')
    expect(s.board).toHaveLength(3)
    expect(s.toAct).toBe(1) // SB zuerst postflop
  })

  it('Min-Raise: Open auf 250 → 3-Bet mindestens auf 400', () => {
    const s = play(sixMax(), to(250))
    const la = legalActions(s)
    expect(la.minRaiseTo).toBe(400)
    expect(() => applyAction(s, to(399))).toThrow()
    expect(applyAction(s, to(400)).currentBet).toBe(400)
  })

  it('nach einem Raise sind alle noch einmal dran', () => {
    // UTG limpt, HJ raist, alle folden bis UTG → UTG muss reagieren.
    const s = play(sixMax(), 'call', to(400), 'fold', 'fold', 'fold', 'fold')
    expect(s.toAct).toBe(3)
    expect(legalActions(s).callAmount).toBe(300)
    expect(legalActions(s).canRaise).toBe(true)
  })

  it('ungültige Aktionen werfen', () => {
    const s = sixMax()
    expect(() => applyAction(s, { type: 'check' })).toThrow()
    expect(() => applyAction(s, { type: 'raise' })).toThrow()
    expect(() => applyAction(s, to(10001))).toThrow()
    const limped = play(s, 'call', 'fold', 'fold', 'fold', 'call')
    expect(() => applyAction(limped, { type: 'call' })).toThrow() // BB hat nichts zu callen
  })
})

describe('Wettlogik: All-in und Reopen-Regel', () => {
  it('unvollständiges All-in öffnet die Runde nicht neu', () => {
    // Sitz 3 (UTG) raist auf 300, Sitz 4 (HJ) geht für 450 all-in (+150 < voller Raise 200),
    // Sitz 5 callt. Zurück bei UTG: nur Call oder Fold.
    const s = play(sixMax([10000, 10000, 10000, 10000, 450, 10000]), to(300), to(450), 'call', 'fold', 'fold', 'fold')
    expect(s.toAct).toBe(3)
    const la = legalActions(s)
    expect(la.callAmount).toBe(150)
    expect(la.canRaise).toBe(false)
    expect(() => applyAction(s, to(1000))).toThrow()
  })

  it('wer noch nicht gehandelt hat, darf nach dem kurzen All-in voll erhöhen', () => {
    const s = play(sixMax([10000, 10000, 10000, 10000, 450, 10000]), to(300), to(450))
    expect(s.toAct).toBe(5)
    const la = legalActions(s)
    expect(la.canRaise).toBe(true)
    expect(la.minRaiseTo).toBe(650) // 450 + letzter voller Raise (200)
  })

  it('volles All-in öffnet die Runde wieder', () => {
    const s = play(sixMax([10000, 10000, 10000, 10000, 700, 10000]), to(300), to(700), 'call', 'fold', 'fold', 'fold')
    expect(s.toAct).toBe(3)
    expect(legalActions(s).canRaise).toBe(true)
    expect(legalActions(s).minRaiseTo).toBe(1100)
  })

  it('kein Raise möglich, wenn alle übrigen Gegner schon all-in sind', () => {
    const s = play(sixMax([10000, 10000, 10000, 10000, 700, 10000]), to(300), to(700), 'fold', 'fold', 'fold', 'fold')
    expect(s.toAct).toBe(3)
    expect(legalActions(s).canRaise).toBe(false)
    expect(legalActions(s).callAmount).toBe(400)
  })

  it('All-in preflop mit einem Caller: Board läuft durch, Showdown', () => {
    const deck = riggedDeck(['2c 3d', '4c 5d', '7c 8d', 'As Ah', 'Ks Kh', '9c Td'], 'Qd 7s 2h 3c 9s')
    const s = play(sixMax(undefined, deck), to(10000), 'call', 'fold', 'fold', 'fold', 'fold')
    expect(s.toAct).toBe(-1)
    expect(s.result!.showdown).toBe(true)
    expect(s.board).toHaveLength(5)
    expect(s.result!.net).toEqual([0, -50, -100, 10150, -10000, 0])
  })

  it('Call für weniger: der Überschuss geht an den Setzer zurück', () => {
    const deck = riggedDeck(['2c 3d', '4c 5d', '7c 8d', 'Ks Kh', 'As Ah', '9c Td'], 'Qd 7s 2h 3c 9s')
    // UTG (KK) pusht 10.000, HJ (AA) callt mit 3.000 all-in.
    const s = play(sixMax([10000, 10000, 10000, 10000, 3000, 10000], deck), to(10000), 'call', 'fold', 'fold', 'fold', 'fold')
    expect(s.result!.pots).toEqual([
      { amount: 6150, eligible: [3, 4] },
      { amount: 7000, eligible: [3] },
    ])
    expect(s.result!.net).toEqual([0, -50, -100, -3000, 3150, 0])
  })

  it('Side Pot im Spiel: kleinster Stack gewinnt den Main Pot, der mittlere den Side Pot', () => {
    // BTN AA (1.000), SB KK (3.000), BB QQ (10.000); der Rest foldet.
    const deck = riggedDeck(['As Ah', 'Ks Kh', 'Qs Qh', '2c 7d', '3c 8d', '4c 9d'], 'Jd 6s 2h 3d 9s')
    const s = play(
      sixMax([1000, 3000, 10000, 10000, 10000, 10000], deck),
      'fold', 'fold', 'fold', to(1000), to(3000), 'call',
    )
    expect(s.result!.showdown).toBe(true)
    expect(s.result!.pots).toEqual([
      { amount: 3000, eligible: [0, 1, 2] },
      { amount: 4000, eligible: [1, 2] },
    ])
    expect(s.result!.won).toEqual([3000, 4000, 0, 0, 0, 0])
    expect(s.stacks).toEqual([3000, 4000, 7000, 10000, 10000, 10000])
  })

  it('Split Pot: Board spielt', () => {
    const deck = riggedDeck(['2c 3d', '2d 3c', '4c 5d', '7c 8d', '9c 9d', 'Tc Td'], 'Ah Kh Qh Jh Th')
    const s = play(sixMax(undefined, deck), 'fold', 'fold', 'fold', to(250), 'call', 'fold',
      'check', 'check', 'check', 'check', 'check', 'check')
    expect(s.result!.showdown).toBe(true)
    expect(s.result!.net).toEqual([50, 50, -100, 0, 0, 0])
  })
})

describe('Wettlogik: Postflop und Heads-up', () => {
  it('Straßenwechsel, Bet/Raise-Benennung und Showdown', () => {
    const deck = riggedDeck(['As Ad', 'Kc Kd', '7c 2d', '3c 4d', '5c 6d', '8c 9d'], 'Ah 7s 2h Tc Jd')
    let s = play(sixMax(undefined, deck), 'fold', 'fold', 'fold', to(250), 'call', 'fold')
    expect(s.street).toBe('flop')
    expect(potTotal(s)).toBe(600)
    expect(s.toAct).toBe(1) // SB vor BTN
    expect(legalActions(s).minRaiseTo).toBe(BB) // Mindest-Bet = ein Big Blind
    s = play(s, 'check', { type: 'bet', to: 300 })
    expect(s.history.at(-1)!.type).toBe('bet')
    s = play(s, to(900))
    expect(s.history.at(-1)!.type).toBe('raise')
    expect(legalActions(s).minRaiseTo).toBe(1500)
    s = play(s, 'call')
    expect(s.street).toBe('turn')
    s = play(s, 'check', 'check')
    expect(s.street).toBe('river')
    s = play(s, 'check', 'check')
    expect(s.result!.showdown).toBe(true)
    expect(s.result!.net).toEqual([1250, -1150, -100, 0, 0, 0])
    expect(s.history.find((a) => a.type === 'raise' && a.street === 'flop')!.potBefore).toBe(900)
  })

  it('Heads-up: Button ist SB, handelt preflop zuerst und postflop zuletzt', () => {
    let s = startHand({ stacks: [5000, 5000], button: 0, sb: SB, bb: BB, deck: fullDeck() })
    expect(positionsOf(s)).toEqual(['SB', 'BB'])
    expect(s.committed).toEqual([50, 100])
    expect(s.toAct).toBe(0)
    s = play(s, 'call')
    expect(s.toAct).toBe(1)
    s = play(s, 'check')
    expect(s.street).toBe('flop')
    expect(s.toAct).toBe(1)
  })

  it('ausgeschiedene Sitze (Stack 0) werden übersprungen', () => {
    const s = startHand({ stacks: [3000, 0, 3000, 3000, 0, 0], button: 0, sb: SB, bb: BB, deck: fullDeck() })
    expect(positionsOf(s)).toEqual(['BTN', null, 'SB', 'BB', null, null])
    expect(s.toAct).toBe(0)
    expect(s.hole[1]).toBeNull()
  })

  it('Ante und zu kleiner Blind: Short Stack ist durch den BB all-in', () => {
    const s = startHand({ stacks: [3000, 3000, 80, 3000], button: 0, sb: SB, bb: BB, ante: 10, deck: fullDeck() })
    expect(s.committed).toEqual([10, 60, 80, 10])
    expect(s.allIn[2]).toBe(true)
    expect(s.currentBet).toBe(BB)
    expect(legalActions(s).callAmount).toBe(BB)
  })
})

describe('Wettlogik: Zufallspartien', () => {
  it('2.000 Hände mit zufälligen legalen Aktionen: Chips bleiben erhalten, jede Hand endet', () => {
    const rng = mulberry32(99)
    for (let h = 0; h < 2000; h++) {
      const seats = 2 + randInt(rng, 5)
      const stacks = Array.from({ length: seats }, () => 50 + randInt(rng, 20000))
      const total = stacks.reduce((a, b) => a + b, 0)
      let s = startHand({ stacks, button: randInt(rng, seats), sb: SB, bb: BB, ante: randInt(rng, 2) * 10, deck: shuffledDeck(rng) })
      let steps = 0
      while (s.toAct >= 0) {
        const la = legalActions(s)
        const options: Action[] = [{ type: 'fold' }]
        if (la.canCheck) options.push({ type: 'check' }, { type: 'check' })
        if (la.callAmount > 0) options.push({ type: 'call' }, { type: 'call' })
        if (la.canRaise) {
          options.push({ type: 'raise', to: la.minRaiseTo })
          options.push({ type: 'raise', to: la.maxRaiseTo })
          options.push({ type: 'raise', to: la.minRaiseTo + randInt(rng, la.maxRaiseTo - la.minRaiseTo + 1) })
        }
        s = applyAction(s, options[randInt(rng, options.length)])
        expect(++steps).toBeLessThan(200)
      }
      expect(s.stacks.reduce((a, b) => a + b, 0)).toBe(total)
      expect(s.result!.net.reduce((a, b) => a + b, 0)).toBe(0)
      expect(s.stacks.every((x) => x >= 0)).toBe(true)
      expect(s.result!.pots.reduce((a, p) => a + p.amount, 0)).toBe(potTotal(s))
    }
  })
})
