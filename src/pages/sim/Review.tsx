import { type ReactNode, useState } from 'react'
import { bigBlinds, lossUsd, num, pct, signed, signedUsd, usd } from '../../content/format'
import { positionsOf } from '../../engine/betting'
import { BOT_PROFILES } from '../../engine/bots'
import { LEAK_TITLES, type LeakId, type Verdict } from '../../engine/coach'
import { HERO, type PlayedHand, SNG, heroNet, typeEstimates, typeOfSeat, winrate } from '../../engine/table'
import { BENCHMARK } from '../../engine/tournament'
import { leakSession } from '../../learn/leaks'
import { useSession } from '../../store/session'
import { useSim, verdictKey } from '../../store/sim'
import { InlineCards } from '../../ui/cards'
import { useNarrow } from '../../ui/hooks'
import { Icon } from '../../ui/kit'
import { SourceTags } from '../../ui/text'
import { Replay } from './Replay'
import { RatingDot } from './shared'
import { BOT_NAMES, COACH_TONE, STREET_NAMES, actionText, statText, topType } from './text'

interface Decision {
  hand: PlayedHand
  step: number
  verdict: Verdict | undefined
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="card-white p-4">
      <div className="eyebrow-sm muted">{label}</div>
      <div className="num mt-3 text-[28px] leading-none tracking-[-0.04em]">{value}</div>
      <div className="muted mt-2 text-[13px] leading-snug">{sub}</div>
    </div>
  )
}

function LoopStep({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="card p-5">
      <h2 className="flex items-center gap-2.5 text-[17px] tracking-[-0.02em]">
        <span className="num flex h-6 w-6 items-center justify-center rounded-full bg-ink text-[12px] font-medium text-white">{n}</span>
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}

/**
 * Leak-Review nach dem Leak-Loop [MIT L2]: Entscheidungspunkte isolieren → Gegner-Modelle bilden und mit Stats
 * anpassen → Optionen bewerten → wiederholen. Bewertet werden Entscheidungen, nicht Ergebnisse.
 */
export function Review() {
  const t = useSim((s) => s.table)!
  const verdicts = useSim((s) => s.verdicts)
  const { setPhase, reset } = useSim.getState()
  const startTraining = useSession((s) => s.start)
  const narrow = useNarrow()
  const [replay, setReplay] = useState<PlayedHand | null>(null)
  const mode = t.config.mode

  if (replay) return <div className="pt-4"><Replay config={t.config} hand={replay} hud={t.hud} verdicts={verdicts} compact={narrow} onClose={() => setReplay(null)} /></div>

  const decisions: Decision[] = t.played.flatMap((hand) =>
    hand.steps.flatMap((st, step) => (st.before.toAct === HERO ? [{ hand, step, verdict: verdicts[verdictKey(hand.no, step)] }] : [])),
  )
  const rated = decisions.filter((d): d is Decision & { verdict: Verdict } => d.verdict !== undefined)
  const count = (r: Verdict['rating']): number => rated.filter((d) => d.verdict.rating === r).length
  const lost = rated.reduce((a, d) => a + (d.verdict.evLossBb ?? 0), 0)
  const n = t.played.length
  const totalBb = t.played.reduce((a, h) => a + heroNet(h) / h.start.bb, 0)
  const place = t.places[HERO]

  // 1 · Entscheidungspunkte isolieren
  const leaks = (Object.keys(LEAK_TITLES) as LeakId[])
    .map((id) => {
      const own = rated.filter((d) => d.verdict.leak === id)
      return {
        id,
        n: own.length,
        yellow: own.filter((d) => d.verdict.rating === 'yellow').length,
        red: own.filter((d) => d.verdict.rating === 'red').length,
        lost: own.reduce((a, d) => a + (d.verdict.evLossBb ?? 0), 0),
      }
    })
    .filter((l) => l.n > 0)
    .sort((a, b) => b.red - a.red || b.lost - a.lost || b.yellow - a.yellow)
  const weak = leaks.filter((l) => l.red > 0)
  const practice = (weak.length ? weak : leaks.filter((l) => l.yellow > 0)).map((l) => l.id)

  // 3 · Optionen bewerten: die teuersten Fehler zuerst
  const mistakes = rated
    .filter((d) => d.verdict.rating !== 'green')
    .sort((a, b) => Number(b.verdict.rating === 'red') - Number(a.verdict.rating === 'red') || (b.verdict.evLossBb ?? 0) - (a.verdict.evLossBb ?? 0))
    .slice(0, 6)
  const est = typeEstimates(t)

  return (
    <div className="rise mx-auto max-w-4xl pt-10">
      <div className="text-center">
        <p className="eyebrow muted">Leak-Review · {mode === 'cash' ? 'Cash Game' : 'Sit & Go'}</p>
        <div className="display num mt-4 text-[64px]!">
          {mode === 'cash' ? signedUsd(totalBb) : place !== null ? `Platz ${place}` : `${num(t.stacks[HERO])} Chips`}
        </div>
        <p className="muted mt-3 text-[15px]">
          {num(n)} {n === 1 ? 'Hand' : 'Hände'} · {num(decisions.length)} Entscheidungen
          {mode === 'tournament' && place !== null && ` · ${place <= SNG.payouts.length ? `${num(SNG.payouts[place - 1] * 100)} % des Preisgelds` : 'kein Preisgeld'}`}
        </p>
      </div>

      <div className="mt-9 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat
          label="Entscheidungen"
          value={rated.length ? pct(count('green') / rated.length) : 'k. A.'}
          sub={`gut gespielt · ${count('yellow')} vertretbar, ${count('red')} Fehler`}
        />
        <Stat
          label={mode === 'cash' ? 'Fehler in Dollar' : 'Fehler in Big Blinds'}
          value={rated.length ? (mode === 'cash' ? lossUsd(lost) : `−${num(lost, 1)}`) : 'k. A.'}
          sub="Summe, wo der Fehler berechenbar ist"
        />
        {mode === 'cash' ? (
          <Stat label="Winrate" value={n ? signedUsd(winrate(t.played)) : 'k. A.'} sub={`je 100 Hände · Benchmark ${usd(BENCHMARK.onlineBbPer100)}`} />
        ) : (
          <Stat label="Stack" value={num(t.hand.stacks[HERO])} sub={`Chips · gestartet mit ${num(SNG.stack)}`} />
        )}
        <Stat label="Sample" value={num(n)} sub={n < 1000 ? 'Hände: zu wenig, um Ergebnisse zu deuten' : 'Hände'} />
      </div>
      <p className="mt-3 rounded-2xl bg-yellow/70 p-4 text-[14px] leading-snug">
        <span className="font-medium">Dieses Review bewertet Entscheidungen, nicht Ergebnisse.</span> Glück, Walks und kleine Samples zu
        analysieren hilft nicht: {num(n)} {n === 1 ? 'Hand ist' : 'Hände sind'} für eine Winrate bloßes Rauschen.{' '}
        <span className="inline-block align-middle">
          <SourceTags tags={['MIT L2']} />
        </span>
      </p>

      <div className="mt-3 flex flex-col gap-3">
        <LoopStep n={1} title="Entscheidungspunkte isolieren">
          {leaks.length === 0 ? (
            <p className="muted text-[14px]">Noch keine bewerteten Entscheidungen. Spiel ein paar Hände.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {leaks.map((l) => (
                <li key={l.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[15px]">
                    <span>{LEAK_TITLES[l.id]}</span>
                    <span className="num muted text-[13px]">
                      {l.n} Entscheidungen · {l.yellow} vertretbar · {l.red} Fehler{l.lost > 0.05 ? ` · ${mode === 'cash' ? lossUsd(l.lost) : `−${bigBlinds(l.lost)}`}` : ''}
                    </span>
                  </div>
                  <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-green/70">
                    <div className="h-full bg-amber" style={{ width: `${(l.yellow / l.n) * 100}%` }} />
                    <div className="h-full bg-orange" style={{ width: `${(l.red / l.n) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </LoopStep>

        <LoopStep n={2} title="Gegner-Modelle bilden und mit Stats anpassen">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[460px] text-left text-[14px]">
              <thead>
                <tr className="muted text-[13px]">
                  <th className="pb-2 font-normal">Spieler</th>
                  <th className="pb-2 font-normal">VPIP</th>
                  <th className="pb-2 font-normal">Raise First In</th>
                  <th className="pb-2 font-normal">Einschätzung laut HUD</th>
                  <th className="pb-2 font-normal">Tatsächlich</th>
                </tr>
              </thead>
              <tbody>
                {BOT_NAMES.map((name, i) => {
                  const seat = i + 1
                  const h = t.hud[seat]
                  const guess = topType(est[seat]!)
                  const truth = typeOfSeat(t.config, seat)!
                  return (
                    <tr key={name} className="num border-t border-ink/8">
                      <td className="py-2">{name}</td>
                      <td className="py-2">
                        {statText(h.vpip)} <span className="muted">({h.vpip.count}/{h.vpip.opportunities})</span>
                      </td>
                      <td className="py-2">
                        {statText(h.rfi)} <span className="muted">({h.rfi.count}/{h.rfi.opportunities})</span>
                      </td>
                      <td className="py-2">{h.hands === 0 ? 'k. A.' : `${BOT_PROFILES[guess.type].name} · ${pct(guess.p)}`}</td>
                      <td className="py-2 font-medium">
                        {BOT_PROFILES[truth].name} {h.hands > 0 && <span className={guess.type === truth ? 'text-green' : 'text-orange'}>{guess.type === truth ? '✓' : '✗'}</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="muted mt-3 text-[13px] leading-snug">
            Default-Modell war der Bot-Mix; jede Hand hat es angepasst. Lag das HUD daneben, war meist das Sample zu klein. Revidiere ein Modell,
            sobald es danebenliegt.
          </p>
        </LoopStep>

        <LoopStep n={3} title="Optionen bewerten">
          {mistakes.length === 0 ? (
            <p className="text-[15px]">{rated.length ? 'Kein Fehler und nichts Strittiges. Stark gespielt.' : 'Noch nichts zu bewerten.'}</p>
          ) : (
            <ul className="flex flex-col gap-4">
              {mistakes.map((d) => {
                const st = d.hand.steps[d.step]
                const after = d.step + 1 < d.hand.steps.length ? d.hand.steps[d.step + 1].before : d.hand.end
                const record = after.history[after.history.length - 1]
                return (
                  <li key={`${d.hand.no}:${d.step}`} className="border-t border-ink/8 pt-4 first:border-0 first:pt-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[14px]">
                      <RatingDot rating={d.verdict.rating} />
                      <span className="font-medium">{COACH_TONE[d.verdict.rating].label}</span>
                      <span className="muted">
                        Hand {d.hand.no} · {STREET_NAMES[st.before.street]} · {positionsOf(st.before)[HERO]}
                      </span>
                      <InlineCards cards={[...st.before.hole[HERO]!]} />
                      <span className="num">Du: {actionText(record, after, mode)}</span>
                      {d.verdict.evLossBb !== undefined && d.verdict.evLossBb > 0.05 && <span className="num rounded-md bg-rose px-1.5 py-0.5 text-[12px] font-medium">{mode === 'cash' ? lossUsd(d.verdict.evLossBb) : `−${bigBlinds(d.verdict.evLossBb)}`}</span>}
                      <button type="button" className="btn btn-quiet ml-auto h-8" onClick={() => setReplay(d.hand)}>
                        Replay
                      </button>
                    </div>
                    <p className="muted mt-1.5 text-[14px] leading-[1.4]">
                      <span className="font-medium text-ink">{d.verdict.best}.</span> {d.verdict.reason}
                    </p>
                    <div className="mt-2">
                      <SourceTags tags={d.verdict.sources} context={d.verdict.context} />
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </LoopStep>

        <LoopStep n={4} title="Wiederholen">
          <p className="text-[15px] leading-snug">
            {practice.length
              ? `Übe gezielt, wo es gehakt hat: ${practice.map((id) => LEAK_TITLES[id]).join(' · ')}.`
              : 'Nichts zu wiederholen. Spiel weiter oder such dir einen härteren Tisch.'}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary btn-lg" disabled={practice.length === 0} onClick={() => startTraining(leakSession(practice))}>
              <Icon name="repeat" size={16} /> Leaks im Training üben
            </button>
            {!t.over && (
              <button type="button" className="btn btn-lg" onClick={() => setPhase('play')}>
                Weiterspielen
              </button>
            )}
            <button type="button" className="btn btn-lg" onClick={reset}>
              Neue Session
            </button>
          </div>
        </LoopStep>
      </div>

      {n > 0 && (
        <details className="card mt-3 p-5">
          <summary className="eyebrow-sm muted cursor-pointer">Alle Hände · {n}</summary>
          <ul className="mt-3 flex flex-col">
            {t.played.map((hand) => {
              const own = decisions.filter((d) => d.hand === hand)
              const net = heroNet(hand) / hand.start.bb
              return (
                <li key={hand.no} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-ink/8 py-2 text-[14px] first:border-0">
                  <span className="num muted w-16">Hand {hand.no}</span>
                  <span className="muted w-9">{positionsOf(hand.start)[HERO] ?? ''}</span>
                  {hand.start.hole[HERO] && <InlineCards cards={[...hand.start.hole[HERO]]} />}
                  <span className="flex gap-1">
                    {own.map((d) => (
                      <RatingDot key={d.step} rating={d.verdict?.rating ?? null} />
                    ))}
                  </span>
                  <span className={`num ml-auto ${net > 0 ? 'text-green' : net < 0 ? 'text-orange' : 'muted'}`}>{mode === 'cash' ? signedUsd(net) : `${signed(heroNet(hand), 0)} Chips`}</span>
                  <button type="button" className="btn btn-quiet h-8" onClick={() => setReplay(hand)}>
                    Replay
                  </button>
                </li>
              )
            })}
          </ul>
        </details>
      )}
      <p className="mt-5 text-center text-[12px] text-ink/45">Diese Auswertung wird nicht gespeichert.</p>
    </div>
  )
}
