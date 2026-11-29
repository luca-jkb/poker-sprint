import { useState } from 'react'
import { num, pct, signed } from '../content/format'
import type { SourceTag } from '../content/types'
import { type Card, makeCard } from '../engine/cards'
import { hashSeed, mulberry32 } from '../engine/rng'
import {
  type Observed, type ToyGame, akqGame, arenaBot, dealToy, equilibrium, exploitability, roseColin, toyResult,
} from '../engine/toygames'
import { CardRow } from '../ui/cards'
import { useKey } from '../ui/hooks'
import { Icon, Segmented, Tag } from '../ui/kit'
import { Link } from '../ui/router'
import { SourceTags } from '../ui/text'

type GameId = 'rose-colin' | 'akq'
type Role = 'p1' | 'p2'

const ROUNDS = 50
/** So viele Runden je Rolle spielt der Bot GTO, bevor er Abweichungen kontert. */
const GTO_ROUNDS = 10

interface GameInfo {
  game: ToyGame
  title: string
  source: SourceTag
  roles: Record<Role, string>
  rules: string[]
  /** Namen der Infosets in der Auswertung. */
  betRows: string[]
  callRows: string[]
}

const GAMES: Record<GameId, GameInfo> = {
  'rose-colin': {
    game: roseColin(100, 100),
    title: 'Rose & Colin',
    source: 'MIT L7',
    roles: { p1: 'Rose', p2: 'Colin' },
    rules: [
      'Beide setzen 50, im Pot liegen 100. Rose zieht eine Karte aus einem vollen Deck und gewinnt den Showdown nur mit Pik.',
      'Rose bettet 100 oder checkt. Bettet sie, callt Colin 100 oder foldet. Colin sieht keine Karte.',
    ],
    betRows: ['Bet mit Pik (Value)', 'Bet ohne Pik (Bluff)'],
    callRows: ['Call gegen eine Bet'],
  },
  akq: {
    game: akqGame(2, 1),
    title: 'AKQ-Game',
    source: 'MIT L8',
    roles: { p1: 'Spieler 1', p2: 'Spieler 2' },
    rules: [
      'Beide setzen 1, im Pot liegen 2. Jeder bekommt eine Karte aus Ass, König, Dame; die höhere gewinnt den Showdown.',
      'Spieler 1 bettet 1 oder checkt. Bettet er, callt Spieler 2 oder foldet.',
    ],
    betRows: ['Bet mit dem Ass (Value)', 'Bet mit dem König', 'Bet mit der Dame (Bluff)'],
    callRows: ['Call mit dem Ass', 'Call mit dem König (Bluff-Catcher)', 'Call mit der Dame'],
  },
}

interface Round {
  role: Role
  h1: number
  h2: number
  cards: Record<Role, Card | null>
  /** null = noch nicht entschieden. */
  bets: boolean | null
  calls: boolean | null
  /** Der Bot weicht in dieser Runde vom Gleichgewicht ab. */
  exploiting: boolean
}

const emptyObs = (n: number): Observed => ({ count: new Array<number>(n).fill(0), opportunities: new Array<number>(n).fill(0) })
const bump = (o: Observed, i: number, hit: boolean): Observed => ({
  count: o.count.map((x, k) => (k === i && hit ? x + 1 : x)),
  opportunities: o.opportunities.map((x, k) => (k === i ? x + 1 : x)),
})

interface State {
  n: number
  net: number
  asP1: Observed
  asP2: Observed
  round: Round
  /** Erste Runde, in der der Bot exploitet hat, je Bot-Rolle. */
  exploitedFrom: Partial<Record<Role, number>>
}

/** Konkrete Karte zur Anzeige. */
function showCard(id: GameId, h: number, role: Role, x: number): Card | null {
  if (id === 'akq') return makeCard(12 - h, role === 'p1' ? 3 : 2)
  if (role === 'p2') return null
  const rank = Math.floor(x * 13)
  return h === 0 ? makeCard(rank, 3) : makeCard(rank, Math.floor(x * 39) % 3)
}

function deal(id: GameId, seed: number, prev: Pick<State, 'n' | 'asP1' | 'asP2' | 'exploitedFrom'>): { round: Round; exploitedFrom: State['exploitedFrom'] } {
  const g = GAMES[id].game
  const rng = mulberry32(hashSeed(seed, id, prev.n))
  const [h1, h2] = dealToy(g, rng())
  const role: Role = prev.n % 2 === 0 ? 'p1' : 'p2'
  const round: Round = {
    role, h1, h2,
    cards: { p1: showCard(id, h1, 'p1', rng()), p2: showCard(id, h2, 'p2', rng()) },
    bets: null, calls: null, exploiting: false,
  }
  let exploitedFrom = prev.exploitedFrom
  if (role === 'p2') {
    // Der Bot ist Spieler 1 und entscheidet sofort.
    const bot = arenaBot(g, 'p1', prev.asP2, Math.floor(prev.n / 2), GTO_ROUNDS)
    round.bets = rng() < bot.strategy[h1]
    round.exploiting = bot.exploiting
    if (bot.exploiting && exploitedFrom.p1 === undefined) exploitedFrom = { ...exploitedFrom, p1: prev.n + 1 }
  }
  return { round, exploitedFrom }
}

function start(id: GameId, seed: number): State {
  const g = GAMES[id].game
  const base = { n: 0, asP1: emptyObs(g.p1Labels.length), asP2: emptyObs(g.p2Labels.length), exploitedFrom: {} }
  return { ...base, net: 0, ...deal(id, seed, base) }
}

const share = (o: Observed, i: number): number | null => (o.opportunities[i] === 0 ? null : o.count[i] / o.opportunities[i])

/** Toy-Game-Arena [MIT L7, MIT L8]: 50 Runden gegen einen Bot, der erst GTO spielt und dann exploitet. */
export function ArenaPage() {
  const [id, setId] = useState<GameId>('rose-colin')
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 2 ** 31))
  const [s, setS] = useState<State>(() => start('rose-colin', seed))
  const info = GAMES[id]
  const g = info.game
  const eq = equilibrium(g)
  const r = s.round
  const done = s.n >= ROUNDS
  const resolved = r.bets === false || r.calls !== null
  const waitingFor: 'bet' | 'call' | null = done || resolved ? null : r.role === 'p1' ? 'bet' : 'call'

  const restart = (next: GameId = id): void => {
    const fresh = Math.floor(Math.random() * 2 ** 31)
    setId(next)
    setSeed(fresh)
    setS(start(next, fresh))
  }

  /** Mensch ist Spieler 1: Bet oder Check. Der Bot antwortet sofort. */
  const actBet = (bets: boolean): void => {
    if (waitingFor !== 'bet') return
    const rng = mulberry32(hashSeed(seed, id, s.n, 'antwort'))
    const bot = arenaBot(g, 'p2', s.asP1, Math.floor(s.n / 2), GTO_ROUNDS)
    const calls = bets ? rng() < bot.strategy[r.h2] : null
    setS({
      ...s,
      asP1: bump(s.asP1, r.h1, bets),
      round: { ...r, bets, calls, exploiting: bets && bot.exploiting },
      exploitedFrom: bets && bot.exploiting && s.exploitedFrom.p2 === undefined ? { ...s.exploitedFrom, p2: s.n + 1 } : s.exploitedFrom,
    })
  }
  /** Mensch ist Spieler 2 und steht vor einer Bet: Call oder Fold. */
  const actCall = (calls: boolean): void => {
    if (waitingFor !== 'call') return
    setS({ ...s, asP2: bump(s.asP2, r.h2, calls), round: { ...r, calls } })
  }
  const result = resolved ? toyResult(g, r.h1, r.h2, r.bets === true, r.calls === true)[r.role] : 0
  const next = (): void => {
    if (!resolved || done) return
    const base = { n: s.n + 1, asP1: s.asP1, asP2: s.asP2, exploitedFrom: s.exploitedFrom }
    if (base.n >= ROUNDS) setS({ ...s, n: base.n, net: s.net + result })
    else setS({ ...base, net: s.net + result, ...deal(id, seed, base) })
  }

  useKey((key, e) => {
    if (key === 'Enter' && resolved) {
      e.preventDefault()
      next()
    } else if (waitingFor === 'bet' && key === 'r') actBet(true)
    else if (waitingFor === 'bet' && key === 'c') actBet(false)
    else if (waitingFor === 'call' && key === 'c') actCall(true)
    else if (waitingFor === 'call' && key === 'f') actCall(false)
  })

  const other: Role = r.role === 'p1' ? 'p2' : 'p1'
  const me = info.roles[r.role]
  const them = info.roles[other]
  const myCard = r.cards[r.role]
  const theirCard = r.cards[other]
  // Die Karte des Gegners wird nur im Showdown aufgedeckt (nicht nach einem Fold).
  const showdown = resolved && r.calls !== false
  let story = ''
  if (resolved) {
    const iAmP1 = r.role === 'p1'
    if (r.bets === false) story = `${iAmP1 ? 'Du checkst' : `${them} checkt`}. Showdown.`
    else if (r.calls === false) story = iAmP1 ? `Du bettest, ${them} foldet.` : `${them} bettet, du foldest.`
    else story = iAmP1 ? `Du bettest, ${them} callt. Showdown.` : `${them} bettet, du callst. Showdown.`
  }

  const human = {
    bet: eq.bet.map((x, i) => share(s.asP1, i) ?? x),
    call: eq.call.map((x, i) => share(s.asP2, i) ?? x),
  }
  const ex = exploitability(g, human)
  const rows: { label: string; mine: number | null; n: number; gto: number }[] = [
    ...info.betRows.map((label, i) => ({ label, mine: share(s.asP1, i), n: s.asP1.opportunities[i], gto: eq.bet[i] })),
    ...info.callRows.map((label, i) => ({ label, mine: share(s.asP2, i), n: s.asP2.opportunities[i], gto: eq.call[i] })),
  ]

  return (
    <div className="mx-auto max-w-4xl pt-4">
      <Link to="/modul/5/drills" className="btn btn-ghost -ml-3">
        <Icon name="back" size={16} /> Turn, River &amp; Game Theory
      </Link>
      <section className="pt-8 pb-7 text-center">
        <p className="eyebrow">Toy-Game-Arena</p>
        <h1 className="display mt-4 text-balance">Finde die richtige Mischung.</h1>
        <p className="muted mx-auto mt-4 max-w-xl text-[15px] leading-[1.4]">
          {ROUNDS} Runden gegen einen Bot. Er spielt zuerst das Gleichgewicht und fängt dann an, deine Abweichungen auszunutzen.
        </p>
        <div className="mt-6 flex justify-center">
          <Segmented
            label="Spiel"
            value={id}
            onChange={(v) => restart(v)}
            options={[
              { value: 'rose-colin', label: 'Rose & Colin' },
              { value: 'akq', label: 'AKQ-Game' },
            ]}
          />
        </div>
      </section>

      <div className="grid items-start gap-3 lg:grid-cols-[1.35fr_1fr]">
        <section className="card-white p-5 sm:p-7">
          <div className="flex flex-wrap items-center gap-2">
            <span className="eyebrow-sm muted">
              Runde {Math.min(s.n + 1, ROUNDS)} / {ROUNDS}
            </span>
            {!done && <Tag dot="purple">Du bist {me}</Tag>}
            {r.exploiting && resolved && <Tag dot="orange">Bot exploitet</Tag>}
            <span className="num ml-auto text-[13px] font-medium">Stand {signed(s.net + (done ? 0 : result), g.pot > 10 ? 0 : 1)}</span>
          </div>

          {done ? (
            <div className="rise py-6 text-center">
              <p className="eyebrow muted">Fertig</p>
              <div className="display num mt-3">{signed(s.net, g.pot > 10 ? 0 : 1)}</div>
              <p className="muted mx-auto mt-3 max-w-sm text-[14px] leading-[1.4]">
                Chips nach {ROUNDS} Runden. Wichtiger als das Ergebnis sind deine Frequenzen rechts: Wie weit lagen sie vom Gleichgewicht entfernt?
              </p>
              <button type="button" className="btn btn-primary btn-lg mt-6" onClick={() => restart()}>
                Nochmal {ROUNDS} Runden
              </button>
            </div>
          ) : (
            <>
              <div className="mt-6 flex items-end justify-center gap-10">
                <div className="flex flex-col items-center gap-2">
                  <span className="eyebrow-sm muted">Du · {me}</span>
                  {myCard !== null ? <CardRow cards={[myCard]} size="lg" /> : <span className="muted flex h-[90px] items-center text-[13px]">keine Karte</span>}
                </div>
                <div className="flex flex-col items-center gap-2">
                  <span className="eyebrow-sm muted">{them}</span>
                  {theirCard !== null ? (
                    <CardRow cards={[showdown ? theirCard : null]} size="lg" />
                  ) : (
                    <span className="muted flex h-[90px] items-center text-[13px]">keine Karte</span>
                  )}
                </div>
              </div>
              <p className="num muted mt-5 text-center text-[13px]">
                Pot {num(g.pot)} · Bet {num(g.bet)}
              </p>

              {waitingFor === 'bet' && (
                <div className="mt-5 flex justify-center gap-2">
                  <button type="button" className="btn btn-primary btn-lg" onClick={() => actBet(true)}>
                    Bet {num(g.bet)} <span className="kbd">R</span>
                  </button>
                  <button type="button" className="btn btn-lg" onClick={() => actBet(false)}>
                    Check <span className="kbd">C</span>
                  </button>
                </div>
              )}
              {waitingFor === 'call' && (
                <>
                  <p className="mt-5 text-center text-[15px] font-medium">
                    {them} bettet {num(g.bet)}.
                  </p>
                  <div className="mt-3 flex justify-center gap-2">
                    <button type="button" className="btn btn-primary btn-lg" onClick={() => actCall(true)}>
                      Call <span className="kbd">C</span>
                    </button>
                    <button type="button" className="btn btn-lg" onClick={() => actCall(false)}>
                      Fold <span className="kbd">F</span>
                    </button>
                  </div>
                </>
              )}
              {resolved && (
                <div className={`rise mt-5 rounded-2xl p-4 text-center ${result > 0 ? 'bg-mint/45' : result < 0 ? 'bg-rose' : 'bg-ink/4'}`} role="status">
                  <p className="text-[15px]">
                    {story} <span className="num font-medium">{signed(result, g.pot > 10 ? 0 : 1)}</span>
                  </p>
                  <button type="button" className="btn btn-primary mt-3" onClick={next}>
                    Weiter <span className="kbd">Enter</span>
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        <aside className="flex flex-col gap-3">
          <section className="card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="eyebrow-sm muted">{info.title}</h2>
              <SourceTags tags={[info.source]} />
            </div>
            {info.rules.map((t) => (
              <p key={t} className="mt-2 text-[13px] leading-[1.4] text-ink/70">
                {t}
              </p>
            ))}
          </section>
          <section className="card p-5">
            <h2 className="eyebrow-sm muted">Deine Frequenzen · Gleichgewicht</h2>
            <ul className="mt-3 flex flex-col gap-2.5">
              {rows.map((row) => (
                <li key={row.label}>
                  <div className="flex items-baseline justify-between gap-3 text-[13px]">
                    <span>{row.label}</span>
                    <span className="num whitespace-nowrap">
                      <span className="font-medium">{row.mine === null ? 'k. A.' : pct(row.mine)}</span>
                      <span className="muted"> · {pct(row.gto, row.gto * 100 % 1 === 0 ? 0 : 1)}</span>
                    </span>
                  </div>
                  <div className="relative mt-1.5 h-1.5 rounded-full bg-ink/6">
                    {row.mine !== null && <div className="h-full rounded-full bg-purple" style={{ width: `${row.mine * 100}%` }} />}
                    <div className="absolute top-[-3px] h-3 w-[2px] bg-ink" style={{ left: `${row.gto * 100}%` }} title="Gleichgewicht" />
                  </div>
                  <div className="muted mt-1 text-[11px]">{row.n} {row.n === 1 ? 'Gelegenheit' : 'Gelegenheiten'}</div>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[13px] leading-[1.4]">
              Ein perfekter Gegner gewinnt gegen deine bisherigen Frequenzen{' '}
              <span className="num font-medium">{num(ex.p1, g.pot > 10 ? 1 : 2)}</span> pro Hand, wenn du bettest, und{' '}
              <span className="num font-medium">{num(ex.p2, g.pot > 10 ? 1 : 2)}</span>, wenn du callst.
            </p>
            {(s.exploitedFrom.p1 !== undefined || s.exploitedFrom.p2 !== undefined) && (
              <p className="muted mt-2 text-[12px] leading-[1.4]">
                Der Bot weicht seit Runde {Math.min(s.exploitedFrom.p1 ?? ROUNDS, s.exploitedFrom.p2 ?? ROUNDS)} vom Gleichgewicht ab, um deine Frequenzen auszunutzen.
              </p>
            )}
          </section>
        </aside>
      </div>
    </div>
  )
}
