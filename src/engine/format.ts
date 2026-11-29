/** Negative Zahlen bekommen ein echtes Minuszeichen (−) statt eines Bindestrichs, wie überall sonst in der App. */
const minus = (text: string): string => text.replace('-', '−')

/** Zahlen im deutschen Format. */
export function num(x: number, digits = 0): string {
  return minus(x.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits }))
}

/** Zahl mit höchstens `digits` Nachkommastellen (ohne angehängte Nullen). */
export function numShort(x: number, digits = 1): string {
  return minus(x.toLocaleString('de-DE', { maximumFractionDigits: digits }))
}

/** Anteil 0..1 → "33 %". */
export function pct(x: number, digits = 0): string {
  return `${num(x * 100, digits)} %`
}

/**
 * Geld im Cash Game. Die App spielt mit Blinds 0,50 $/1 $: Ein Big Blind ist ein Dollar.
 * Die Engine rechnet weiter in Big Blinds, angezeigt werden Dollar: "12 $", "2,50 $".
 */
export function usd(x: number): string {
  const amount = Math.round(x * 100) / 100
  return `${num(amount, Number.isInteger(amount) ? 0 : 2)} $`
}

/** Gewinn oder Verlust mit Vorzeichen, z. B. "+1,20 $". */
export function signedUsd(x: number): string {
  // Erst auf den Cent runden: Aus −0,004 wird sonst „−0 $“.
  const amount = Math.round(x * 100) / 100
  return `${amount < 0 ? '−' : '+'}${usd(Math.abs(amount))}`
}

/** Fehler in Dollar für das Feedback, z. B. "−1,80 $". */
export function lossUsd(x: number): string {
  return `−${usd(Math.abs(x))}`
}

/** Beträge im Turnier: in Big Blinds, ausgeschrieben. Turnier-Chips sind kein Geld. */
export function bigBlinds(x: number, digits = 1): string {
  const text = numShort(x, digits)
  return `${text} ${text === '1' ? 'Big Blind' : 'Big Blinds'}`
}

export function signed(x: number, digits = 1): string {
  return `${x < 0 ? '−' : '+'}${num(Math.abs(x), digits)}`
}
