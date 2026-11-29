/** Main Pot und Side Pots aus den Gesamteinsätzen einer Hand. Beträge sind ganze Chips. */
export interface Pot {
  amount: number
  /** Sitze, die diesen Pot gewinnen können (nicht gefoldet, genug eingezahlt). */
  eligible: number[]
}

/**
 * @param committed Gesamteinsatz je Sitz in dieser Hand
 * @param folded    gefoldete Sitze (ihr Geld bleibt als Dead Money im Pot)
 */
export function buildPots(committed: readonly number[], folded: readonly boolean[]): Pot[] {
  const levels = [...new Set(committed.filter((c, i) => c > 0 && !folded[i]))].sort((a, b) => a - b)
  const pots: Pot[] = []
  let prev = 0
  for (const level of levels) {
    let amount = 0
    const eligible: number[] = []
    for (let i = 0; i < committed.length; i++) {
      amount += Math.min(committed[i], level) - Math.min(committed[i], prev)
      if (!folded[i] && committed[i] >= level) eligible.push(i)
    }
    const last = pots[pots.length - 1]
    if (last && last.eligible.length === eligible.length && last.eligible.every((s, k) => s === eligible[k])) {
      last.amount += amount
    } else {
      pots.push({ amount, eligible })
    }
    prev = level
  }
  // Dead Money oberhalb des höchsten aktiven Einsatzes (gefoldeter Spieler hatte mehr drin).
  let extra = 0
  for (let i = 0; i < committed.length; i++) extra += Math.max(0, committed[i] - prev)
  if (extra > 0 && pots.length > 0) pots[pots.length - 1].amount += extra
  return pots
}

/**
 * Verteilt die Pots. Split bei gleichem Score; nicht teilbare Rest-Chips gehen
 * an die ersten Gewinner in `oddChipOrder` (Sitze links vom Button zuerst).
 * @param scores Hand-Score je Sitz (nur für eligible Sitze relevant)
 */
export function distributePots(
  pots: readonly Pot[],
  scores: readonly number[],
  seats: number,
  oddChipOrder: readonly number[],
): number[] {
  const won = new Array<number>(seats).fill(0)
  for (const pot of pots) {
    let best = -1
    for (const s of pot.eligible) best = Math.max(best, scores[s])
    const winners = oddChipOrder.filter((s) => pot.eligible.includes(s) && scores[s] === best)
    const share = Math.floor(pot.amount / winners.length)
    let rest = pot.amount - share * winners.length
    for (const s of winners) {
      won[s] += share
      if (rest > 0) {
        won[s] += 1
        rest--
      }
    }
  }
  return won
}
