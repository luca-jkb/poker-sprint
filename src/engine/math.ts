/**
 * Poker-Mathematik als benannte Formeln. Quelle steht an jeder Funktion.
 * Alle Prozentwerte als Anteil 0..1.
 */

/** [MIT L3] Pot Odds: nötige Equity für einen Call = Call / (Pot + Bet + Call). */
export function potOdds(pot: number, bet: number, call: number = bet): number {
  return call / (pot + bet + call)
}

/** [MIT L3] EV = Win% × WinAmt − Lose% × LoseAmt. */
export function ev(winPct: number, winAmt: number, loseAmt: number): number {
  return winPct * winAmt - (1 - winPct) * loseAmt
}

/** EV eines Calls: gewinnt Pot + Bet, verliert den Call. */
export function callEv(equity: number, pot: number, bet: number, call: number = bet): number {
  return ev(equity, pot + bet, call)
}

/** [MIT L3] Implied Odds: zusätzlich nötige Chips x = Call / Win% − (Pot + Bet + Call). */
export function impliedOddsNeeded(pot: number, bet: number, winPct: number, call: number = bet): number {
  return call / winPct - (pot + bet + call)
}

/** [MIT L3] Break-even-Fold-Rate eines reinen Bluffs = Bet / (Pot + Bet). */
export function breakEvenFoldPct(bet: number, pot: number): number {
  return bet / (pot + bet)
}

/** [MIT L3] Semi-Bluff-Wert = Fold% × Pot + (1 − Fold%) × (Win% × WinAmt − Lose% × LoseAmt). */
export function semiBluffEv(foldPct: number, pot: number, winPct: number, winAmt: number, loseAmt: number): number {
  return foldPct * pot + (1 - foldPct) * ev(winPct, winAmt, loseAmt)
}

/** [MIT L3] Faustregel: nötige Fold% ≈ Bet / (Pot + Bet) − 1,5 × Win%. */
export function semiBluffRuleFoldPct(bet: number, pot: number, winPct: number): number {
  return Math.max(0, bet / (pot + bet) - 1.5 * winPct)
}

/** Exakte nötige Fold% eines Semi-Bluffs (Nullstelle von semiBluffEv), begrenzt auf 0..1. */
export function semiBluffExactFoldPct(pot: number, winPct: number, winAmt: number, loseAmt: number): number {
  const called = ev(winPct, winAmt, loseAmt)
  if (called >= 0) return 0
  return -called / (pot - called)
}

/** [MIT L4] EV(Push) = Fold% × Pot + Call% × [Win% × WinAmt − (1 − Win%) × LoseAmt]; EV(Fold) = 0. */
export function pushEv(callPct: number, pot: number, winPct: number, winAmt: number, loseAmt: number): number {
  return (1 - callPct) * pot + callPct * ev(winPct, winAmt, loseAmt)
}

/** [MIT L3] 2er-/4er-Regel: ≈ 2 % pro Out pro noch kommender Karte. */
export function outsRule(outs: number, cardsToCome: 1 | 2): number {
  return outs * 0.02 * cardsToCome
}

/** Exakte Trefferchance bei `unseen` unbekannten Karten. */
export function outsExact(outs: number, unseen: number, cardsToCome: 1 | 2): number {
  if (cardsToCome === 1) return outs / unseen
  const miss = ((unseen - outs) * (unseen - outs - 1)) / (unseen * (unseen - 1))
  return 1 - miss
}

/** [MIT L8] Caller callt 1 / (1 + S) seiner Range (MDF = Pot / (Pot + Bet)), S = Bet / Pot. */
export function mdf(betOverPot: number): number {
  return 1 / (1 + betOverPot)
}

/** [MIT L8] Bluff:Value-Verhältnis des Bettors = S / (1 + S). */
export function bluffToValue(betOverPot: number): number {
  return betOverPot / (1 + betOverPot)
}

/** [MIT L8] Bluff-Anteil der gesamten Bet-Range = S / (1 + 2S). */
export function bluffShare(betOverPot: number): number {
  return betOverPot / (1 + 2 * betOverPot)
}

/** [MIT L1] M-Ratio = effektiver Stack / (SB + BB + alle Antes). */
export function mRatio(stack: number, sb: number, bb: number, antesTotal = 0): number {
  return stack / (sb + bb + antesTotal)
}

/** [MIT L1] Effektiver Stack = kleinerer von deinem Stack und dem größten gegnerischen Stack. */
export function effectiveStack(hero: number, opponents: readonly number[]): number {
  return Math.min(hero, Math.max(...opponents))
}

/** [MIT L5] Kelly: optimaler Bankroll-Anteil = p − (1 − p) / b (b = Quote, 1 = Even Money). */
export function kelly(winPct: number, odds = 1): number {
  return winPct - (1 - winPct) / odds
}

/** [MIT L2] Stat = Aktion / Gelegenheiten × 100. */
export function statPct(count: number, opportunities: number): number {
  return opportunities === 0 ? 0 : (count / opportunities) * 100
}
