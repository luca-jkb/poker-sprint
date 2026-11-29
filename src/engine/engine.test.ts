import { describe, expect, it } from 'vitest'
import { type Action, applyAction, startHand } from './betting'
import { cardStr, cardsPretty, fullDeck, parseCard, parseCards, shuffledDeck } from './cards'
import {
  PREFLOP_ORDER, RFI_CHART, VS_3BET_CHART, VS_OPEN_CHART, chartDecision, isBorderline,
  isInPosition, spotRanges,
} from './charts'
import { allCombos, handVsRandom, handVsRange } from './equity'
import { hudFromHands, hudPct } from './hud'
import { icm } from './icm'
import { computeRanking, topPercentOf, topRange } from './ranking'
import { countCombos, parseRange, rangeCombos, rangePercent } from './ranges'
import { hashSeed, mulberry32, shuffle } from './rng'
import {
  akqGame, arenaBot, averageStrategy, bestResponseP1, bestResponseP2, dealToy, equilibrium,
  exploitability, initRegret, p1Value, roseColin, stepRegret, toyResult,
} from './toygames'

describe('RNG und Karten', () => {
  it('mulberry32 ist deterministisch und liegt in [0, 1)', () => {
    const a = mulberry32(42)
    const b = mulberry32(42)
    for (let i = 0; i < 1000; i++) {
      const x = a()
      expect(x).toBe(b())
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThan(1)
    }
    expect(mulberry32(1)()).not.toBe(mulberry32(2)())
  })

  it('hashSeed: gleiche Teile → gleicher Seed, andere Handnummer → anderes Deck', () => {
    expect(hashSeed('duell', 7)).toBe(hashSeed('duell', 7))
    const d1 = shuffledDeck(mulberry32(hashSeed('duell', 7)))
    const d2 = shuffledDeck(mulberry32(hashSeed('duell', 7)))
    const d3 = shuffledDeck(mulberry32(hashSeed('duell', 8)))
    expect(d1).toEqual(d2)
    expect(d1).not.toEqual(d3)
    expect([...d1].sort((x, y) => x - y)).toEqual(fullDeck())
  })

  it('shuffle ist gleichverteilt genug (jede Karte landet etwa gleich oft vorn)', () => {
    const rng = mulberry32(5)
    const first = new Array<number>(4).fill(0)
    for (let i = 0; i < 20000; i++) first[shuffle(rng, [0, 1, 2, 3])[0]]++
    for (const n of first) expect(Math.abs(n - 5000)).toBeLessThan(250)
  })

  it('Karten parsen und ausgeben', () => {
    expect(cardStr(parseCard('As'))).toBe('As')
    expect(parseCards('AsKd 10h 9♠')).toEqual(parseCards('As Kd Th 9s'))
    expect(cardsPretty(parseCards('9s 6h'))).toBe('9♠ 6♥')
    expect(() => parseCards('As As')).toThrow()
    expect(() => parseCards('Ax')).toThrow()
  })
})

describe('Equity', () => {
  const combo = (s: string) => {
    const [a, b] = parseCards(s)
    return [a, b] as const
  }

  it('AA gegen KK preflop (gleiche Farben): exakt ≈ 82,6 %', () => {
    const r = handVsRange(combo('As Ah'), [combo('Ks Kh')], [])
    expect(r.exact).toBe(true)
    expect(r.equity).toBeCloseTo(0.8264, 3)
    expect(r.samples).toBe(1712304) // C(48, 5) Boards
  })

  it('Coinflip: QQ gegen AKs ≈ 54 %', () => {
    const r = handVsRange(combo('Qc Qd'), [combo('As Ks')], [])
    expect(r.equity).toBeGreaterThan(0.53)
    expect(r.equity).toBeLessThan(0.55)
  })

  it('Flush Draw am Flop gegen Top Pair: exakt', () => {
    // A♠K♠ auf Q♠7♠2♦ gegen Q♥J♥: 9 Flush-Outs + 6 Overcard-Outs (gekürzt um Redraws)
    const r = handVsRange(combo('As Ks'), [combo('Qh Jh')], parseCards('Qs 7s 2d'))
    expect(r.exact).toBe(true)
    expect(r.samples).toBe(990) // C(45, 2)
    expect(r.equity).toBeGreaterThan(0.5)
    expect(r.equity).toBeLessThan(0.58)
  })

  it('Turn: 9 Outs von 44 unbekannten Karten', () => {
    const r = handVsRange(combo('As 2s'), [combo('Kh Kd')], parseCards('Qs 7s 3d 8c'))
    // Outs: 9 Pik + 3 Asse = 12, aber K♠… kein Pik-König beim Gegner; A♠ hält Hero selbst.
    expect(r.samples).toBe(44)
    expect(r.equity).toBeCloseTo(12 / 44, 10)
  })

  it('River: Showdown ohne Zufall, Split zählt halb', () => {
    const board = parseCards('Ah Kh Qh Jh Th')
    const r = handVsRange(combo('2c 3d'), [combo('9s 9d')], board)
    expect(r.equity).toBe(0.5)
    expect(r.tie).toBe(1)
  })

  it('Card Removal: geblockte Combos zählen nicht', () => {
    // Hero hält A♠: Villains AA-Range hat nur noch 3 Combos.
    const r = handVsRange(combo('As Ks'), rangeCombos(parseRange('AA')), parseCards('2c 7d 9h Jc 3s'))
    expect(r.samples).toBe(3)
    expect(() => handVsRange(combo('As Ks'), [combo('As Ad')], [])).toThrow()
  })

  it('Gewichte: Range aus Nuts und Air im Verhältnis 1:3', () => {
    const board = parseCards('2c 7d 9h Jc 3s')
    const villain = [combo('Jd Js'), combo('4h 5h')] // Set vs. nichts
    const r = handVsRange(combo('Ad Ah'), villain, board, { weights: [1, 3] })
    expect(r.equity).toBeCloseTo(0.75, 10)
  })

  it('Monte Carlo trifft die exakte Enumeration (±0,5 %)', () => {
    const exact = handVsRange(combo('As Ah'), [combo('Ks Kh')], [])
    const mc = handVsRange(combo('As Ah'), [combo('Ks Kh')], [], { maxExactEvals: 0, iterations: 200_000, seed: 3 })
    expect(mc.exact).toBe(false)
    expect(Math.abs(mc.equity - exact.equity)).toBeLessThan(0.005)
  })

  it('Monte Carlo ist mit gleichem Seed reproduzierbar', () => {
    const range = rangeCombos(parseRange('55+, AT+'))
    const a = handVsRange(combo('9s 6h'), range, [], { seed: 11 })
    const b = handVsRange(combo('9s 6h'), range, [], { seed: 11 })
    expect(a.equity).toBe(b.equity)
    expect(a.samples).toBeGreaterThanOrEqual(20000)
  })

  it('gegen Zufallshand: AA ≈ 85 %, 72o ≈ 35 %', () => {
    expect(allCombos(parseCards('As Ah'))).toHaveLength(1225)
    expect(handVsRandom(combo('As Ah'), [], { iterations: 60_000 }).equity).toBeCloseTo(0.852, 1)
    expect(handVsRandom(combo('7s 2h'), [], { iterations: 60_000 }).equity).toBeCloseTo(0.346, 1)
  })
})

describe('Starthand-Ranking (zur Laufzeit berechnet)', () => {
  const ranking = computeRanking(4000, 12)

  it('AA ist die beste, 32o die schlechteste Hand gegen eine Zufallshand', () => {
    expect(ranking.order).toHaveLength(169)
    expect(ranking.order[0]).toBe('AA')
    expect(ranking.order.slice(0, 5)).toContain('KK')
    expect(ranking.order.slice(-4)).toContain('32o')
  })

  it('topRange trifft den Ziel-Prozentsatz bis auf eine Handklasse', () => {
    for (const pct of [5, 10, 20, 30, 50, 75]) {
      expect(Math.abs(rangePercent(topRange(ranking, pct)) - pct)).toBeLessThan(0.5)
    }
    expect(countCombos(topRange(ranking, 100))).toBe(1326)
  })

  it('topPercentOf: AA liegt in den Top 0,5 %', () => {
    expect(topPercentOf(ranking, 'AA')).toBeCloseTo((6 / 1326) * 100, 6)
    expect(topPercentOf(ranking, ranking.order[168])).toBeCloseTo(100, 6)
  })
})

describe('ICM', () => {
  it('Summe der $EVs = Preisgeld, mehr Chips = mehr $EV, aber unterproportional', () => {
    const stacks = [6000, 3000, 1000]
    const v = icm(stacks, [500, 300, 200])
    expect(v.reduce((a, b) => a + b, 0)).toBeCloseTo(1000, 9)
    expect(v[0]).toBeGreaterThan(v[1])
    expect(v[1]).toBeGreaterThan(v[2])
    expect(v[0] / v[2]).toBeLessThan(6) // 6× Chips sind weniger als 6× $EV
  })

  it('Winner takes all: $EV proportional zu den Chips', () => {
    const v = icm([6000, 3000, 1000], [1000])
    expect(v[0]).toBeCloseTo(600, 9)
    expect(v[2]).toBeCloseTo(100, 9)
  })

  it('Heads-up und Spieler ohne Chips', () => {
    expect(icm([3000, 1000], [700, 300])).toEqual([0.75 * 700 + 0.25 * 300, 0.25 * 700 + 0.75 * 300])
    expect(icm([4000, 0], [700, 300])[1]).toBe(0)
  })
})

describe('Preflop-Charts [Coach]', () => {
  it('alle Chart-Texte sind parsebar; Combo-Zahlen stimmen mit Handzählung', () => {
    for (const text of [...Object.values(RFI_CHART), ...Object.values(VS_OPEN_CHART), ...Object.values(VS_3BET_CHART)]) {
      expect(parseRange(text).size).toBeGreaterThan(0)
    }
    expect(countCombos(parseRange(RFI_CHART.UTG))).toBe(192)
    expect(countCombos(parseRange(RFI_CHART.HJ))).toBe(250)
    expect(countCombos(parseRange(RFI_CHART.BTN))).toBe(554)
  })

  it('je später die Position, desto weiter die Open-Range (UTG < HJ < CO < BTN)', () => {
    const pct = (['UTG', 'HJ', 'CO', 'BTN'] as const).map((p) => rangePercent(parseRange(RFI_CHART[p])))
    expect(pct[0]).toBeLessThan(pct[1])
    expect(pct[1]).toBeLessThan(pct[2])
    expect(pct[2]).toBeLessThan(pct[3])
    expect(PREFLOP_ORDER).toEqual(['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'])
  })

  it('RFI: Stichproben', () => {
    expect(chartDecision({ kind: 'rfi', hero: 'UTG' }, 'AJo').action).toBe('raise')
    expect(chartDecision({ kind: 'rfi', hero: 'UTG' }, 'ATo').action).toBe('fold')
    expect(chartDecision({ kind: 'rfi', hero: 'UTG' }, '44').action).toBe('fold')
    expect(chartDecision({ kind: 'rfi', hero: 'HJ' }, '44').action).toBe('raise')
    expect(chartDecision({ kind: 'rfi', hero: 'BTN' }, 'K2s').label).toBe('Open-Raise')
    expect(chartDecision({ kind: 'rfi', hero: 'SB' }, 'K3s').action).toBe('fold')
    expect(chartDecision({ kind: 'rfi', hero: 'SB' }, 'A4o').action).toBe('raise')
  })

  it('gegen ein Open: 3-Bet hat Vorrang, Call nur am BTN oder im BB', () => {
    const btn = { kind: 'vsOpen', hero: 'BTN', opener: 'CO' } as const
    expect(chartDecision(btn, 'QQ')).toMatchObject({ action: 'raise', label: '3-Bet', kind: 'value' })
    expect(chartDecision(btn, 'A5s')).toMatchObject({ action: 'raise', kind: 'bluff' })
    expect(chartDecision(btn, 'JJ').action).toBe('call')
    expect(chartDecision(btn, 'AQo').action).toBe('call')
    expect(chartDecision(btn, 'AJo').action).toBe('fold')
    // HJ, CO und SB: nur 3-Bet oder Fold
    expect(chartDecision({ kind: 'vsOpen', hero: 'CO', opener: 'UTG' }, 'JJ').action).toBe('fold')
    expect(chartDecision({ kind: 'vsOpen', hero: 'SB', opener: 'BTN' }, 'AQs').action).toBe('fold')
    expect(chartDecision({ kind: 'vsOpen', hero: 'SB', opener: 'BTN' }, 'AKo').action).toBe('raise')
  })

  it('BB verteidigt gegen BTN/SB weiter als gegen frühe Positionen', () => {
    const vsBtn = { kind: 'vsOpen', hero: 'BB', opener: 'BTN' } as const
    const vsUtg = { kind: 'vsOpen', hero: 'BB', opener: 'UTG' } as const
    expect(chartDecision(vsBtn, 'K2s').action).toBe('call')
    expect(chartDecision(vsUtg, 'K2s').action).toBe('fold')
    expect(chartDecision(vsBtn, 'A4s').action).toBe('raise') // bleibt 3-Bet-Bluff
    expect(chartDecision(vsBtn, 'AKs').action).toBe('raise')
    expect(chartDecision(vsUtg, '22').action).toBe('call')
    expect(spotRanges(vsBtn).call.has('QQ')).toBe(false)
    expect(countCombos(spotRanges(vsBtn).call)).toBeGreaterThan(countCombos(spotRanges(vsUtg).call))
  })

  it('gegen eine 3-Bet: 4-Bet QQ+/AK, Call nur in Position', () => {
    expect(isInPosition('CO', 'BB')).toBe(true)
    expect(isInPosition('CO', 'BTN')).toBe(false)
    expect(isInPosition('SB', 'BB')).toBe(false)
    expect(chartDecision({ kind: 'vs3bet', hero: 'CO', threeBettor: 'BB' }, 'JJ').action).toBe('call')
    expect(chartDecision({ kind: 'vs3bet', hero: 'CO', threeBettor: 'BTN' }, 'JJ').action).toBe('fold')
    expect(chartDecision({ kind: 'vs3bet', hero: 'CO', threeBettor: 'BTN' }, 'AKo')).toMatchObject({ action: 'raise', label: '4-Bet' })
    expect(chartDecision({ kind: 'vs3bet', hero: 'SB', threeBettor: 'BB' }, 'AQs').action).toBe('fold')
  })

  it('Grenzhände liegen an der Kante der Range', () => {
    const utg = { kind: 'rfi', hero: 'UTG' } as const
    expect(isBorderline(utg, '55')).toBe(true) // schwächstes gespieltes Paar
    expect(isBorderline(utg, '44')).toBe(true) // knapp draußen
    expect(isBorderline(utg, '33')).toBe(false)
    expect(isBorderline(utg, 'AA')).toBe(false)
    expect(isBorderline(utg, 'K9s')).toBe(true)
    expect(isBorderline(utg, 'K8s')).toBe(true)
    expect(isBorderline(utg, 'A2s')).toBe(false) // nichts Schwächeres auf der Linie
    expect(isBorderline(utg, '87s')).toBe(true) // nächster Connector unter 98s
    expect(isBorderline(utg, '72o')).toBe(false)
  })
})

describe('HUD-Stats', () => {
  const stacks = [10000, 10000, 10000, 10000, 10000, 10000]
  const hand = (...actions: Action[]) => {
    let s = startHand({ stacks, button: 0, sb: 50, bb: 100, deck: fullDeck() })
    for (const a of actions) {
      if (s.toAct < 0) break
      s = applyAction(s, a)
    }
    while (s.toAct >= 0) s = applyAction(s, { type: 'fold' })
    return s
  }
  const fold: Action = { type: 'fold' }
  const call: Action = { type: 'call' }
  const open: Action = { type: 'raise', to: 250 }

  it('VPIP und RFI aus den Preflop-Aktionen', () => {
    const hands = [
      hand(open, fold, fold, fold, fold, fold), // UTG öffnet, alle folden
      hand(fold, fold, open, call, fold, fold), // CO öffnet, BTN callt
      hand(fold, fold, fold, fold, fold), // Walk für den BB
      hand(call, fold, fold, fold, fold, { type: 'check' }), // UTG limpt
    ]
    const utg = hudFromHands(hands, 3)
    expect(utg.hands).toBe(4)
    expect(utg.vpip).toEqual({ count: 2, opportunities: 4 })
    expect(utg.rfi).toEqual({ count: 1, opportunities: 4 })
    expect(hudPct(utg.vpip)).toBe(50)

    const btn = hudFromHands(hands, 0)
    expect(btn.vpip).toEqual({ count: 1, opportunities: 4 })
    // Nur in Hand 3 wurde bis zum BTN gefoldet; ein Raise oder Limp davor ist keine RFI-Gelegenheit.
    expect(btn.rfi).toEqual({ count: 0, opportunities: 1 })

    const bb = hudFromHands(hands, 2)
    expect(bb.hands).toBe(4)
    // Walk zählt nicht als Gelegenheit; ein Check im BB ist kein VPIP
    expect(bb.vpip).toEqual({ count: 0, opportunities: 3 })
    expect(bb.rfi.opportunities).toBe(0)
  })
})

describe('Toy Games', () => {
  it('AKQ-Game (Pot 2, Bet 1): Q blufft 1/3, K callt 1/3', () => {
    const eq = equilibrium(akqGame(2, 1))
    expect(eq.bet).toEqual([1, 0, 1 / 3])
    expect(eq.call[0]).toBe(1)
    expect(eq.call[1]).toBeCloseTo(1 / 3, 12)
    expect(eq.call[2]).toBe(0)
  })

  it('im Gleichgewicht ist niemand exploitbar', () => {
    for (const g of [roseColin(1, 1), roseColin(1, 0.5), roseColin(1, 2), akqGame(2, 1), akqGame(4, 1), akqGame(1, 1)]) {
      const ex = exploitability(g, equilibrium(g))
      expect(ex.total).toBeCloseTo(0, 9)
    }
  })

  it('Indifferenz: im Gleichgewicht sind Bluff und Bluff-Catch jeweils egal', () => {
    const g = akqGame(2, 1)
    const eq = equilibrium(g)
    // Egal, ob Q immer oder nie blufft bzw. K immer oder nie callt: der Wert bleibt gleich.
    const base = p1Value(g, eq)
    expect(p1Value(g, { bet: [1, 0, 1], call: eq.call })).toBeCloseTo(base, 12)
    expect(p1Value(g, { bet: [1, 0, 0], call: eq.call })).toBeCloseTo(base, 12)
    expect(p1Value(g, { bet: eq.bet, call: [1, 1, 0] })).toBeCloseTo(base, 12)
    expect(p1Value(g, { bet: eq.bet, call: [1, 0, 0] })).toBeCloseTo(base, 12)
  })

  it('Nie-Bluffen, Immer-Bluffen, Nie-Callen und Immer-Callen sind exploitbar', () => {
    const g = roseColin(1, 1)
    const eq = equilibrium(g)
    expect(exploitability(g, { bet: [1, 1], call: eq.call }).p1).toBeGreaterThan(0.05)
    expect(exploitability(g, { bet: [1, 0], call: eq.call }).p1).toBeGreaterThan(0.05)
    expect(exploitability(g, { bet: eq.bet, call: [1] }).p2).toBeGreaterThan(0.05)
    expect(exploitability(g, { bet: eq.bet, call: [0] }).p2).toBeGreaterThan(0.05)
    // Best Response: gegen Dauerbluffer immer callen, gegen Nie-Bluffer immer folden
    expect(bestResponseP2(g, [1, 1])).toEqual([1])
    expect(bestResponseP2(g, [1, 0])).toEqual([0])
    // gegen Immer-Caller nie bluffen, gegen Nie-Caller immer bluffen
    expect(bestResponseP1(g, [1])).toEqual([1, 0])
    expect(bestResponseP1(g, [0], [1, 1])).toEqual([1, 1])
  })

  it.each([
    ['Rose & Colin', roseColin(1, 1)],
    ['AKQ', akqGame(2, 1)],
  ])('Regret Matching konvergiert zum Gleichgewicht: %s', (_name, g) => {
    const st = stepRegret(g, initRegret(g), 20000)
    const avg = averageStrategy(st)
    const eq = equilibrium(g)
    avg.bet.forEach((x, i) => expect(Math.abs(x - eq.bet[i])).toBeLessThan(0.02))
    avg.call.forEach((x, i) => expect(Math.abs(x - eq.call[i])).toBeLessThan(0.02))
    expect(exploitability(g, avg).total).toBeLessThan(0.01 * g.pot)
    // und sie wird über die Zeit besser
    const early = averageStrategy(stepRegret(g, initRegret(g), 20))
    expect(exploitability(g, early).total).toBeGreaterThan(exploitability(g, avg).total)
  })

  it('Austeilen folgt der Verteilung, und jede Runde ist ein Nullsummenspiel', () => {
    const rc = roseColin(100, 100)
    const rng = mulberry32(8)
    let spades = 0
    for (let i = 0; i < 20000; i++) if (dealToy(rc, rng())[0] === 0) spades++
    expect(Math.abs(spades / 20000 - 0.25)).toBeLessThan(0.01)
    const akq = akqGame(2, 1)
    for (let i = 0; i < 200; i++) {
      const [h1, h2] = dealToy(akq, rng())
      expect(h1).not.toBe(h2)
      for (const [bets, calls] of [[false, false], [true, false], [true, true]]) {
        const r = toyResult(akq, h1, h2, bets, calls)
        expect(r.p1 + r.p2).toBe(0)
      }
    }
    // Rose bettet ein Pik und wird gecallt: +150 netto; Bluff gecallt: −150.
    expect(toyResult(rc, 0, 0, true, true)).toEqual({ p1: 150, p2: -150 })
    expect(toyResult(rc, 1, 0, true, true)).toEqual({ p1: -150, p2: 150 })
    expect(toyResult(rc, 1, 0, true, false)).toEqual({ p1: 50, p2: -50 })
  })

  it('Rose & Colin im Gleichgewicht: Rose verliert 12,50 pro Hand (Folie)', () => {
    const rc = roseColin(100, 100)
    expect(p1Value(rc, equilibrium(rc)) - rc.pot / 2).toBeCloseTo(-12.5, 9)
  })

  it('Arena-Bot: erst GTO, dann Best Response auf unbalancierte Spieler', () => {
    const g = roseColin(1, 1)
    const eq = equilibrium(g)
    const overBluffer = { count: [10, 20], opportunities: [10, 30] } // blufft 2 von 3 Nicht-Pik
    expect(arenaBot(g, 'p2', overBluffer, 5)).toEqual({ strategy: eq.call, exploiting: false })
    expect(arenaBot(g, 'p2', overBluffer, 30)).toEqual({ strategy: [1], exploiting: true })
    const nit = { count: [10, 0], opportunities: [10, 30] }
    expect(arenaBot(g, 'p2', nit, 30)).toEqual({ strategy: [0], exploiting: true })
    const station = { count: [28], opportunities: [30] } // callt fast immer
    expect(arenaBot(g, 'p1', station, 30)).toEqual({ strategy: [1, 0], exploiting: true })
    const balanced = { count: [15], opportunities: [30] }
    expect(arenaBot(g, 'p1', balanced, 30)).toEqual({ strategy: eq.bet, exploiting: false })
  })
})
