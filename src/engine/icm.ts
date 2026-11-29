/**
 * ICM nach Malmuth-Harville [MIT L5]: wandelt Chip-Stacks in $EV um.
 * P(Spieler i wird Erster) = Stack_i / Summe; für die nächsten Plätze rekursiv
 * mit den verbleibenden Spielern.
 */
export function icm(stacks: readonly number[], payouts: readonly number[]): number[] {
  const n = stacks.length
  const value = new Array<number>(n).fill(0)
  const places = Math.min(payouts.length, n)
  const out = new Array<boolean>(n).fill(false)

  const rec = (place: number, prob: number, remaining: number): void => {
    if (place >= places || remaining <= 0) return
    for (let i = 0; i < n; i++) {
      if (out[i] || stacks[i] <= 0) continue
      const p = prob * (stacks[i] / remaining)
      value[i] += p * payouts[place]
      out[i] = true
      rec(place + 1, p, remaining - stacks[i])
      out[i] = false
    }
  }
  rec(0, 1, stacks.reduce((a, b) => a + b, 0))
  return value
}
