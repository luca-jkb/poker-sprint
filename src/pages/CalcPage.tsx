import { type ReactNode, useState } from 'react'
import { num, numShort, pct } from '../content/format'
import type { SourceTag } from '../content/types'
import type { Position } from '../engine/betting'
import { icm } from '../engine/icm'
import { kelly, mRatio } from '../engine/math'
import { BANKROLL, M_ZONES, mZone, pushRule } from '../engine/tournament'
import { Icon, Segmented } from '../ui/kit'
import { Link } from '../ui/router'
import { SourceTags } from '../ui/text'

export type CalcId = 'm' | 'icm' | 'bankroll'

const CALCS: Record<CalcId, { title: string; headline: string; text: string; back: [string, string]; sources: SourceTag[] }> = {
  m: {
    title: 'M-Rechner',
    headline: 'Wie viele Runden überlebst du?',
    text: 'M = effektiver Stack geteilt durch Blinds plus Antes. Die Zone sagt dir, welches Spiel noch möglich ist.',
    back: ['/modul/6/drills', 'Turnier & Push/Fold'],
    sources: ['MIT L1', 'MIT L5', 'MIT L4'],
  },
  icm: {
    title: 'ICM-Rechner',
    headline: 'Was sind deine Chips in Dollar wert?',
    text: 'Das Independent Chip Model rechnet Stacks nach Malmuth-Harville in Anteile am Preisgeld um.',
    back: ['/modul/6/drills', 'Turnier & Push/Fold'],
    sources: ['MIT L5'],
  },
  bankroll: {
    title: 'Bankroll-Rechner',
    headline: 'Wie viel Bankroll braucht dein Spiel?',
    text: 'Mindest-Bankroll für rund 2 % Risk of Ruin und der Kelly-Anteil für eine einzelne Wette.',
    back: ['/modul/7/drills', 'Stats, Exploits & Mental Game'],
    sources: ['MIT L5'],
  },
}

/** "1.250" → 1250, "2,5" → 2.5; leere oder ungültige Eingabe → NaN. */
function parseNum(text: string): number {
  const t = text.trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')
  return t === '' ? NaN : Number(t)
}

/** Liste ganzer Zahlen, getrennt durch Komma, Leerzeichen, Semikolon oder Schrägstrich. */
const parseList = (text: string): number[] =>
  text
    .split(/[\s,;/]+/)
    .filter((t) => t !== '')
    .map((t) => Number(t.replace(/\./g, '')))

function Field({ label, value, onChange, unit, wide }: { label: string; value: string; onChange: (v: string) => void; unit?: string; wide?: boolean }) {
  return (
    <label className={`flex flex-col gap-1.5 ${wide ? 'col-span-2' : ''}`}>
      <span className="eyebrow-sm muted">{label}</span>
      <span className="relative">
        <input className="input num w-full" inputMode={wide ? 'text' : 'decimal'} value={value} onChange={(e) => onChange(e.target.value)} />
        {unit && <span className="muted pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[13px]">{unit}</span>}
      </span>
    </label>
  )
}

function Result({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-xl bg-ink/4 p-3.5">
      <div className="eyebrow-sm muted">{label}</div>
      <div className="num mt-2 text-[26px] leading-none tracking-[-0.03em]">{value}</div>
      {sub && <div className="muted mt-2 text-[13px] leading-snug">{sub}</div>}
    </div>
  )
}

const OPEN_POSITIONS: Exclude<Position, 'BB'>[] = ['UTG', 'HJ', 'CO', 'BTN', 'SB']

/** M-Ratio, Zone und Push-Faustregel. Startwerte: MIT-Beispiel „Scenario A“ (3.400 Chips, 125/250, Ante 25, heads-up → M = 8). */
function MCalc() {
  const [stack, setStack] = useState('3400')
  const [sb, setSb] = useState('125')
  const [bbText, setBb] = useState('250')
  const [ante, setAnte] = useState('25')
  const [players, setPlayers] = useState('2')
  const [position, setPosition] = useState<Exclude<Position, 'BB'>>('SB')

  const v = { stack: parseNum(stack), sb: parseNum(sb), bb: parseNum(bbText), ante: parseNum(ante) || 0, players: parseNum(players) }
  const round = v.sb + v.bb + v.ante * v.players
  const valid = v.stack > 0 && v.sb >= 0 && v.bb > 0 && v.players >= 2 && round > 0
  const m = valid ? mRatio(v.stack, v.sb, v.bb, v.ante * v.players) : NaN
  const zone = valid ? mZone(m) : null
  const rule = valid ? pushRule(m, position) : null

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Field label="Effektiver Stack" value={stack} onChange={setStack} />
        <Field label="Small Blind" value={sb} onChange={setSb} />
        <Field label="Big Blind" value={bbText} onChange={setBb} />
        <Field label="Ante pro Spieler" value={ante} onChange={setAnte} />
        <Field label="Spieler am Tisch" value={players} onChange={setPlayers} />
      </div>

      <div className="mt-5 grid gap-2 sm:grid-cols-3">
        <Result label="M" value={valid ? numShort(m, 1) : 'k. A.'} sub={valid ? `${num(v.stack)} / ${num(round)} (Blinds + Antes pro Runde)` : 'Bitte Stack, Blinds und Spielerzahl eingeben.'} />
        <Result label="Stack in Big Blinds" value={valid ? numShort(v.stack / v.bb, 1) : 'k. A.'} />
        <Result label="Zone" value={zone?.name ?? 'k. A.'} sub={zone?.advice} />
      </div>

      <ol className="mt-3 grid gap-1.5 sm:grid-cols-5">
        {M_ZONES.map((z) => (
          <li
            key={z.id}
            aria-current={zone?.id === z.id ? 'true' : undefined}
            className={`rounded-xl p-3 text-[13px] leading-snug transition-colors duration-150 ease-out ${zone?.id === z.id ? 'bg-ink text-white' : 'bg-ink/4 text-ink/60'}`}
          >
            <span className="num block font-medium">{z.max === Infinity ? `M ab ${z.min}` : `M ${z.min} bis ${z.max}`}</span>
            {z.name}
          </li>
        ))}
      </ol>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <span className="eyebrow-sm muted">Push-Faustregel für</span>
        <Segmented label="Position" value={position} onChange={setPosition} options={OPEN_POSITIONS.map((p) => ({ value: p, label: p }))} />
      </div>
      <p className="lead mt-3">{rule?.text ?? 'k. A.'}</p>
      <p className="muted mt-2 text-[13px] leading-snug">
        Die Faustregeln gelten, wenn vor dir alle gefoldet haben, und sind Mindest-Ranges: Chip-EV, ohne ICM. Im Push/Fold-Trainer rechnet die
        Engine den EV jeder Hand nach.
      </p>
    </>
  )
}

const MAX_ICM_PLAYERS = 9

/** ICM nach Malmuth-Harville. Startwerte: MIT-Beispiel 5.000 / 2.500 / 2.500 bei 1.000 / 600 / 400. */
function IcmCalc() {
  const [stacksText, setStacks] = useState('5000, 2500, 2500')
  const [payoutsText, setPayouts] = useState('1000, 600, 400')
  const stacks = parseList(stacksText)
  const payouts = parseList(payoutsText)
  const problem =
    stacks.length < 2 || stacks.some((s) => !(s > 0))
      ? 'Bitte mindestens zwei Stacks größer als 0 eingeben.'
      : stacks.length > MAX_ICM_PLAYERS
        ? `Höchstens ${MAX_ICM_PLAYERS} Spieler.`
        : payouts.length === 0 || payouts.some((p) => !(p >= 0))
          ? 'Bitte mindestens eine Auszahlung eingeben.'
          : null
  const chips = stacks.reduce((a, b) => a + b, 0)
  const paid = payouts.slice(0, stacks.length)
  const prize = paid.reduce((a, b) => a + b, 0)
  const values = problem ? [] : icm(stacks, paid)

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Field wide label="Stacks (mit Komma oder Leerzeichen trennen)" value={stacksText} onChange={setStacks} />
        <Field wide label="Auszahlungen: Platz 1, Platz 2, …" value={payoutsText} onChange={setPayouts} />
      </div>
      {problem ? (
        <p className="muted mt-5">{problem}</p>
      ) : (
        <>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-[14px]">
              <thead>
                <tr className="muted text-[13px]">
                  <th className="py-2 font-normal">Spieler</th>
                  <th className="py-2 text-right font-normal">Stack</th>
                  <th className="py-2 text-right font-normal">Anteil an den Chips</th>
                  <th className="py-2 text-right font-normal">$EV nach ICM</th>
                  <th className="py-2 text-right font-normal">Anteil am Preisgeld</th>
                </tr>
              </thead>
              <tbody>
                {stacks.map((s, i) => (
                  <tr key={i} className="num border-t border-ink/8">
                    <td className="py-2.5">Spieler {i + 1}</td>
                    <td className="py-2.5 text-right">{num(s)}</td>
                    <td className="py-2.5 text-right">{pct(s / chips, 1)}</td>
                    <td className="py-2.5 text-right font-medium">{num(values[i], 2)}</td>
                    <td className="py-2.5 text-right">{prize > 0 ? pct(values[i] / prize, 1) : 'k. A.'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted mt-4 text-[13px] leading-snug">
            Chip-EV und $EV fallen auseinander: Wer die meisten Chips hat, hält einen kleineren Anteil am Preisgeld als an den Chips. Verlorene
            Chips kosten mehr $EV, als gleich viele gewonnene bringen.
          </p>
        </>
      )}
    </>
  )
}

type Game = keyof typeof BANKROLL
const GAMES: Game[] = ['nlCash', 'limit', 'sng', 'mtt']
/** Kurze Namen für die Auswahl; der volle Name steht im Ergebnis. */
const GAME_SHORT: Record<Game, string> = { nlCash: 'NL Cash', limit: 'Limit', sng: 'Sit & Go', mtt: 'Turnier' }

/** Mindest-Bankroll [MIT L5, rund 2 % Risk of Ruin] und Kelly-Anteil. */
function BankrollCalc() {
  const [game, setGame] = useState<Game>('nlCash')
  const [buyin, setBuyin] = useState('100')
  const [roll, setRoll] = useState('2000')
  const [win, setWin] = useState('60')
  const [odds, setOdds] = useState('1')

  const rule = BANKROLL[game]
  const unitsMax = 'unitsMax' in rule ? rule.unitsMax : rule.units
  const b = parseNum(buyin)
  const r = parseNum(roll)
  const range = (lo: number, hi: number, unit: string): string => (lo === hi ? `${num(lo)} ${unit}` : `${num(lo)} bis ${num(hi)} ${unit}`)
  const stake = game === 'limit' ? 'Big Bet' : 'Buy-in'
  const enough = b > 0 && r > 0 ? (r >= unitsMax * b ? 'Deine Bankroll reicht dafür.' : r >= rule.units * b ? 'Deine Bankroll liegt am unteren Rand der Empfehlung.' : 'Deine Bankroll ist dafür zu klein.') : undefined

  const p = parseNum(win) / 100
  const o = parseNum(odds)
  const kellyOk = p > 0 && p < 1 && o > 0
  const f = kellyOk ? kelly(p, o) : NaN

  return (
    <>
      <Segmented label="Spielform" value={game} onChange={setGame} options={GAMES.map((g) => ({ value: g, label: GAME_SHORT[g] }))} />
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Field label={stake} value={buyin} onChange={setBuyin} unit="$" />
        <Field label="Deine Bankroll" value={roll} onChange={setRoll} unit="$" />
      </div>
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <Result
          label="Mindest-Bankroll"
          value={b > 0 ? range(rule.units * b, unitsMax * b, '$') : 'k. A.'}
          sub={`${rule.label}: ${range(rule.units, unitsMax, rule.unit)}. ${enough ?? ''}`}
        />
        <Result
          label={`Höchster ${stake} für deine Bankroll`}
          value={r > 0 ? range(Math.floor(r / unitsMax), Math.floor(r / rule.units), '$') : 'k. A.'}
          sub="Die Bankroll gilt mark-to-market: Nach Verlusten sinkt auch das Limit."
        />
      </div>

      <h2 className="eyebrow-sm muted mt-8">Kelly-Kriterium</h2>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Field label="Gewinnchance" value={win} onChange={setWin} unit="%" />
        <Field label="Quote (Gewinn : Einsatz)" value={odds} onChange={setOdds} unit=": 1" />
      </div>
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <Result
          label="Kelly-Anteil"
          value={kellyOk ? (f > 0 ? pct(f, 1) : '0 %') : 'k. A.'}
          sub={kellyOk ? (f > 0 ? `Gewinnchance − Verlustchance / Quote = ${pct(p, 1)} − ${pct(1 - p, 1)} / ${numShort(o, 2)}` : 'Kein Vorteil: Nach Kelly setzt du hier nichts.') : 'Bitte Gewinnchance zwischen 0 und 100 % eingeben.'}
        />
        <Result label="Einsatz bei deiner Bankroll" value={kellyOk && r > 0 ? `${num(Math.max(0, f) * r)} $` : 'k. A.'} sub="Mehr als Kelly zu setzen erhöht das Risiko, ohne den Gewinn zu steigern." />
      </div>
    </>
  )
}

/** Rechner für Turnier und Bankroll: M-Ratio, ICM, Bankroll/Kelly. */
export function CalcPage({ id }: { id: CalcId }) {
  const c = CALCS[id]
  return (
    <div className="mx-auto max-w-4xl pt-4">
      <Link to={c.back[0]} className="btn btn-ghost -ml-3">
        <Icon name="back" size={16} /> {c.back[1]}
      </Link>
      <section className="pt-8 pb-7 text-center">
        <p className="eyebrow">{c.title}</p>
        <h1 className="display mt-4 text-balance">{c.headline}</h1>
        <p className="muted mx-auto mt-4 max-w-xl text-[15px] leading-[1.4]">{c.text}</p>
      </section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Rechner"
          value={id}
          options={(Object.keys(CALCS) as CalcId[]).map((k) => ({ value: k, label: CALCS[k].title, to: `/rechner/${k}` }))}
        />
        <SourceTags tags={c.sources} context={id === 'bankroll' ? undefined : 'tournament'} />
      </div>
      <section className="card-white mt-4 p-5 sm:p-6">
        {id === 'm' && <MCalc />}
        {id === 'icm' && <IcmCalc />}
        {id === 'bankroll' && <BankrollCalc />}
      </section>
    </div>
  )
}
