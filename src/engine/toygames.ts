/**
 * Toy Games [MIT L7, MIT L8]: Spieler 1 sieht seine Karte und wählt Bet oder Check,
 * Spieler 2 antwortet auf eine Bet mit Call oder Fold. Deckt Rose & Colin und das AKQ-Game ab.
 * Enthält analytisches Gleichgewicht, Best Response, Exploitability und Regret Matching.
 */
export interface ToyGame {
  id: 'rose-colin' | 'akq'
  pot: number
  bet: number
  /** Private Zustände von Spieler 1 (Bettor) und Spieler 2 (Caller). */
  p1Labels: string[]
  p2Labels: string[]
  /** Gemeinsame Wahrscheinlichkeit joint[h1][h2], Summe 1. */
  joint: number[][]
  /** Gewinnt Spieler 1 den Showdown? */
  p1Wins: boolean[][]
}

export interface ToyStrategy {
  /** Bet-Wahrscheinlichkeit von Spieler 1 je Zustand. */
  bet: number[]
  /** Call-Wahrscheinlichkeit von Spieler 2 je Zustand. */
  call: number[]
}

/** [MIT L7] Rose sieht eine Karte und gewinnt den Showdown nur mit Pik. Colin hat keine Information. */
export function roseColin(pot = 1, bet = 1): ToyGame {
  return {
    id: 'rose-colin',
    pot,
    bet,
    p1Labels: ['Pik', 'kein Pik'],
    p2Labels: ['Colin'],
    joint: [[13 / 52], [39 / 52]],
    p1Wins: [[true], [false]],
  }
}

/** [MIT L8] AKQ-Game: je eine Karte aus A/K/Q, die höhere gewinnt. */
export function akqGame(pot = 2, bet = 1): ToyGame {
  const joint: number[][] = []
  const p1Wins: boolean[][] = []
  for (let h1 = 0; h1 < 3; h1++) {
    joint.push([0, 1, 2].map((h2) => (h1 === h2 ? 0 : 1 / 6)))
    p1Wins.push([0, 1, 2].map((h2) => h1 < h2)) // Index 0 = A, 1 = K, 2 = Q
  }
  return { id: 'akq', pot, bet, p1Labels: ['A', 'K', 'Q'], p2Labels: ['A', 'K', 'Q'], joint, p1Wins }
}

/** Auszahlung für Spieler 1 (Spieler 2 bekommt pot − u1). */
function u1(g: ToyGame, h1: number, h2: number, bets: boolean, calls: boolean): number {
  if (!bets) return g.p1Wins[h1][h2] ? g.pot : 0
  if (!calls) return g.pot
  return g.p1Wins[h1][h2] ? g.pot + g.bet : -g.bet
}

/** Erwartete Auszahlung von Spieler 1 je Aktion in Zustand h1: [bet, check]. Nicht mit P(h1) normiert. */
function p1ActionValues(g: ToyGame, call: readonly number[], h1: number): [number, number] {
  let vBet = 0
  let vCheck = 0
  for (let h2 = 0; h2 < g.p2Labels.length; h2++) {
    const p = g.joint[h1][h2]
    vBet += p * (call[h2] * u1(g, h1, h2, true, true) + (1 - call[h2]) * u1(g, h1, h2, true, false))
    vCheck += p * u1(g, h1, h2, false, false)
  }
  return [vBet, vCheck]
}

/** Erwartete Auszahlung von Spieler 2 je Aktion in Zustand h2 nach einer Bet: [call, fold]. */
function p2ActionValues(g: ToyGame, bet: readonly number[], h2: number): [number, number] {
  let vCall = 0
  for (let h1 = 0; h1 < g.p1Labels.length; h1++) {
    vCall += g.joint[h1][h2] * bet[h1] * (g.pot - u1(g, h1, h2, true, true))
  }
  return [vCall, 0]
}

/** Erwartete Auszahlung von Spieler 1 pro Hand. */
export function p1Value(g: ToyGame, s: ToyStrategy): number {
  let v = 0
  for (let h1 = 0; h1 < g.p1Labels.length; h1++) {
    const [vBet, vCheck] = p1ActionValues(g, s.call, h1)
    v += s.bet[h1] * vBet + (1 - s.bet[h1]) * vCheck
  }
  return v
}

/** Beste Antwort von Spieler 1 auf eine Call-Strategie (bei Gleichstand: `tie`). */
export function bestResponseP1(g: ToyGame, call: readonly number[], tie?: readonly number[]): number[] {
  return g.p1Labels.map((_, h1) => {
    const [vBet, vCheck] = p1ActionValues(g, call, h1)
    if (Math.abs(vBet - vCheck) < 1e-9) return tie ? tie[h1] : 0
    return vBet > vCheck ? 1 : 0
  })
}

/** Beste Antwort von Spieler 2 auf eine Bet-Strategie (bei Gleichstand: `tie`). */
export function bestResponseP2(g: ToyGame, bet: readonly number[], tie?: readonly number[]): number[] {
  return g.p2Labels.map((_, h2) => {
    const [vCall] = p2ActionValues(g, bet, h2)
    if (Math.abs(vCall) < 1e-9) return tie ? tie[h2] : 0
    return vCall > 0 ? 1 : 0
  })
}

/**
 * Exploitability: so viel gewinnt ein perfekt konternder Gegner zusätzlich (Chips pro Hand),
 * getrennt nach Rolle. Im Gleichgewicht sind beide Werte 0.
 */
export function exploitability(g: ToyGame, s: ToyStrategy): { p1: number; p2: number; total: number } {
  const value = p1Value(g, equilibrium(g))
  const p1 = value - p1Value(g, { bet: s.bet, call: bestResponseP2(g, s.bet) })
  const p2 = p1Value(g, { bet: bestResponseP1(g, s.call), call: s.call }) - value
  return { p1: Math.max(0, p1), p2: Math.max(0, p2), total: Math.max(0, p1) + Math.max(0, p2) }
}

/**
 * Analytisches Gleichgewicht aus der Indifferenz-Mathe [MIT L8], S = Bet / Pot:
 * Bluff:Value = S / (1 + S), Caller verteidigt 1 / (1 + S).
 */
export function equilibrium(g: ToyGame): ToyStrategy {
  const S = g.bet / g.pot
  if (g.id === 'rose-colin') {
    const [pSpade, pOther] = [g.joint[0][0], g.joint[1][0]]
    return { bet: [1, Math.min(1, (S / (1 + S)) * (pSpade / pOther))], call: [1 / (1 + S)] }
  }
  // AKQ: A bettet immer (Value), K checkt, Q blufft. Gegen eine Bet callt A immer, Q nie,
  // K füllt die Verteidigung auf 1 / (1 + S) auf: (1 + k) / 2 = 1 / (1 + S).
  if (S > 1) return { bet: [1, 0, 0], call: [1, 0, 0] }
  return { bet: [1, 0, S / (1 + S)], call: [1, (1 - S) / (1 + S), 0] }
}

/** Zustand des Regret-Matching-Lerners [MIT L7]. */
export interface RegretState {
  iterations: number
  /** Kumulierter Regret je Infoset: [Aktion 0, Aktion 1] = [bet, check] bzw. [call, fold]. */
  regretP1: [number, number][]
  regretP2: [number, number][]
  /** Summe der gespielten Strategien (für den Durchschnitt). */
  sumBet: number[]
  sumCall: number[]
}

export function initRegret(g: ToyGame): RegretState {
  return {
    iterations: 0,
    regretP1: g.p1Labels.map(() => [0, 0]),
    regretP2: g.p2Labels.map(() => [0, 0]),
    sumBet: g.p1Labels.map(() => 0),
    sumCall: g.p2Labels.map(() => 0),
  }
}

/** Regret Matching: Aktion proportional zum positiven Regret, sonst 50/50. */
function matchRegret(r: readonly [number, number]): number {
  const a = Math.max(r[0], 0)
  const b = Math.max(r[1], 0)
  return a + b > 0 ? a / (a + b) : 0.5
}

/** Aktuelle Strategie aus den Regrets. */
export function currentStrategy(st: RegretState): ToyStrategy {
  return { bet: st.regretP1.map(matchRegret), call: st.regretP2.map(matchRegret) }
}

/** Durchschnittsstrategie: Sie konvergiert gegen das Gleichgewicht. */
export function averageStrategy(st: RegretState): ToyStrategy {
  const n = Math.max(1, st.iterations)
  return { bet: st.sumBet.map((x) => x / n), call: st.sumCall.map((x) => x / n) }
}

/** Führt `steps` Iterationen aus (verändert `st`). */
export function stepRegret(g: ToyGame, st: RegretState, steps = 1): RegretState {
  for (let k = 0; k < steps; k++) {
    const cur = currentStrategy(st)
    for (let h1 = 0; h1 < g.p1Labels.length; h1++) {
      const [vBet, vCheck] = p1ActionValues(g, cur.call, h1)
      const node = cur.bet[h1] * vBet + (1 - cur.bet[h1]) * vCheck
      st.regretP1[h1][0] += vBet - node
      st.regretP1[h1][1] += vCheck - node
      st.sumBet[h1] += cur.bet[h1]
    }
    for (let h2 = 0; h2 < g.p2Labels.length; h2++) {
      const [vCall, vFold] = p2ActionValues(g, cur.bet, h2)
      const node = cur.call[h2] * vCall + (1 - cur.call[h2]) * vFold
      st.regretP2[h2][0] += vCall - node
      st.regretP2[h2][1] += vFold - node
      st.sumCall[h2] += cur.call[h2]
    }
    st.iterations++
  }
  return st
}

/** Beobachtete Häufigkeiten eines menschlichen Spielers je Infoset. */
export interface Observed {
  count: number[]
  opportunities: number[]
}

/** Geschätzte Frequenz, zum Gleichgewicht hin geglättet (kleine Samples schlagen nicht durch). */
export function estimateFrequencies(obs: Observed, prior: readonly number[], priorWeight = 4): number[] {
  return prior.map((p, i) => (obs.count[i] + priorWeight * p) / (obs.opportunities[i] + priorWeight))
}

/**
 * Arena-Bot: spielt zuerst GTO. Ab `gtoRounds` kontert er die beobachteten Frequenzen
 * des Menschen mit der Best Response; wo der Mensch balanciert ist, bleibt er beim Gleichgewicht.
 */
export function arenaBot(
  g: ToyGame,
  botRole: 'p1' | 'p2',
  observedHuman: Observed,
  round: number,
  gtoRounds = 15,
): { strategy: number[]; exploiting: boolean } {
  const eq = equilibrium(g)
  const own = botRole === 'p1' ? eq.bet : eq.call
  if (round < gtoRounds) return { strategy: own, exploiting: false }
  const margin = 0.02 * g.pot
  if (botRole === 'p1') {
    const call = estimateFrequencies(observedHuman, eq.call)
    const strategy = g.p1Labels.map((_, h1) => {
      const [vBet, vCheck] = p1ActionValues(g, call, h1)
      const p = g.joint[h1].reduce((a, b) => a + b, 0)
      return Math.abs(vBet - vCheck) < margin * p ? own[h1] : vBet > vCheck ? 1 : 0
    })
    return { strategy, exploiting: strategy.some((x, i) => x !== own[i]) }
  }
  const bet = estimateFrequencies(observedHuman, eq.bet)
  const strategy = g.p2Labels.map((_, h2) => {
    const [vCall] = p2ActionValues(g, bet, h2)
    let reach = 0
    for (let h1 = 0; h1 < g.p1Labels.length; h1++) reach += g.joint[h1][h2] * bet[h1]
    return Math.abs(vCall) < margin * reach ? own[h2] : vCall > 0 ? 1 : 0
  })
  return { strategy, exploiting: strategy.some((x, i) => x !== own[i]) }
}

/** Teilt eine Runde aus: zieht (h1, h2) gemäß der gemeinsamen Verteilung. `x` ist eine Zufallszahl in [0, 1). */
export function dealToy(g: ToyGame, x: number): [number, number] {
  let acc = 0
  for (let h1 = 0; h1 < g.p1Labels.length; h1++) {
    for (let h2 = 0; h2 < g.p2Labels.length; h2++) {
      acc += g.joint[h1][h2]
      if (x < acc) return [h1, h2]
    }
  }
  return [g.p1Labels.length - 1, g.p2Labels.length - 1]
}

/** Ergebnis einer Runde für Spieler 1 und Spieler 2, jeweils netto nach Abzug des eigenen Antes (halber Pot). */
export function toyResult(g: ToyGame, h1: number, h2: number, bets: boolean, calls: boolean): { p1: number; p2: number } {
  const share = u1(g, h1, h2, bets, calls)
  return { p1: share - g.pot / 2, p2: g.pot - share - g.pot / 2 }
}
