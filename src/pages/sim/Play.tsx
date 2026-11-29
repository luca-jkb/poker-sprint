import { type ReactNode, useEffect, useState } from 'react'
import { num, pct, signedUsd, usd } from '../../content/format'
import { type HandState, type LegalActions, legalActions, positionsOf, potTotal } from '../../engine/betting'
import { preCtx } from '../../engine/botplay'
import { BOT_PROFILES } from '../../engine/bots'
import { icm } from '../../engine/icm'
import { mRatio } from '../../engine/math'
import { HERO, type PlayedHand, SNG, type TableState, handOver, heroNet, levelIndex, typeEstimates, typeOfSeat, winrate } from '../../engine/table'
import type { Context } from '../../engine/tags'
import { BENCHMARK, mZone } from '../../engine/tournament'
import { useSim, verdictKey } from '../../store/sim'
import { useKey, useNarrow } from '../../ui/hooks'
import { Icon } from '../../ui/kit'
import { RankingSheet } from '../../ui/RankingSheet'
import { SourceTags } from '../../ui/text'
import { Replay } from './Replay'
import { SimTable, VerdictCard } from './shared'
import { BOT_NAMES, STREET_NAMES, actionText, amount, resultLines, seatName, statText, topType } from './text'

interface Size {
  label: string
  to: number
}

/** Einsatzgrößen zur Auswahl: Standardgrößen je Situation plus All-in. */
function sizePresets(s: HandState, la: LegalActions, mode: Context): Size[] {
  if (!la.canRaise) return []
  const unit = Math.max(1, Math.round(s.bb / 10))
  const snap = (x: number): number => Math.min(la.maxRaiseTo, Math.max(la.minRaiseTo, Math.round(x / unit) * unit))
  const pot = potTotal(s)
  let list: Size[]
  if (s.street === 'preflop') {
    const ctx = preCtx(s)
    if (ctx.level === 0) {
      // Open 2,5 Big Blinds im Cash Game [Coach], 3 im Turnier [MIT L5]; je Limper 1 Big Blind mehr.
      const base = (mode === 'tournament' ? 3 : 2.5) + ctx.limpers
      list = [base, base + 1].map((x) => ({ label: amount(x * s.bb, s.bb, mode), to: x * s.bb }))
    } else {
      list = [3, 4].map((x) => ({ label: `${x}×`, to: x * s.currentBet }))
    }
  } else if (s.currentBet === 0) {
    list = [
      { label: '⅓ Pot', to: pot / 3 },
      { label: '½ Pot', to: pot / 2 },
      { label: '⅔ Pot', to: (pot * 2) / 3 },
      { label: 'Pot', to: pot },
    ]
  } else {
    list = [
      { label: 'Min', to: la.minRaiseTo },
      { label: '3×', to: 3 * s.currentBet },
    ]
  }
  const out: Size[] = []
  for (const x of [...list.map((p) => ({ label: p.label, to: snap(p.to) })), { label: 'All-in', to: la.maxRaiseTo }]) {
    if (x.to < la.maxRaiseTo || x.label === 'All-in') if (!out.some((o) => o.to === x.to)) out.push(x)
  }
  return out
}

/** Aktionsleiste: Fold, Check/Call, Bet/Raise mit Größenwahl. Tasten F, C, R und 1 bis 5. */
function Controls({ t }: { t: TableState }) {
  const heroAct = useSim((s) => s.heroAct)
  const s = t.hand
  const mode = t.config.mode
  const la = legalActions(s)
  const sizes = sizePresets(s, la, mode)
  const preferred = s.street === 'preflop' ? 0 : Math.max(0, sizes.findIndex((x) => x.label === (s.currentBet === 0 ? '⅔ Pot' : '3×')))
  const [picked, setPicked] = useState(preferred)
  const [custom, setCustom] = useState('')
  const amt = (x: number): string => amount(x, s.bb, mode)

  // Eigene Eingabe: im Cash Game in Dollar (1 $ = ein Big Blind), im Sit & Go in Chips.
  const typed = Number(custom.replace('$', '').replace(',', '.')) * (mode === 'cash' ? s.bb : 1)
  const customTo = custom.trim() !== '' && Number.isFinite(typed) ? Math.min(la.maxRaiseTo, Math.max(la.minRaiseTo, Math.round(typed))) : null
  const to = customTo ?? sizes[Math.min(picked, sizes.length - 1)]?.to ?? 0
  const raise = (): void => heroAct({ type: s.currentBet === 0 ? 'bet' : 'raise', to })
  const passive = (): void => heroAct({ type: la.canCheck ? 'check' : 'call' })

  useKey((key) => {
    if (key === 'f' && !la.canCheck) heroAct({ type: 'fold' })
    else if (key === 'c') passive()
    else if (key === 'r' && sizes.length > 0) raise()
    else if (/^[1-9]$/.test(key) && Number(key) <= sizes.length) {
      setPicked(Number(key) - 1)
      setCustom('')
    }
  })

  return (
    <div className="rise flex flex-col gap-3">
      {sizes.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="eyebrow-sm muted mr-1">Größe</span>
          {sizes.map((x, i) => (
            <button
              key={x.label}
              type="button"
              className="chip"
              aria-pressed={customTo === null && i === Math.min(picked, sizes.length - 1)}
              onClick={() => {
                setPicked(i)
                setCustom('')
              }}
            >
              <span className={`kbd ${customTo === null && i === Math.min(picked, sizes.length - 1) ? 'bg-white/16! text-white!' : ''}`}>{i + 1}</span>
              {x.label}
            </button>
          ))}
          <label className="relative ml-auto">
            <span className="sr-only">Eigene Größe</span>
            <input
              className="input num h-8 w-[104px] pr-9 text-[14px]"
              inputMode="decimal"
              placeholder="eigene"
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && customTo !== null) raise()
              }}
            />
            <span className="muted pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[12px]">{mode === 'cash' ? '$' : 'Chips'}</span>
          </label>
        </div>
      )}
      <div className="grid grid-cols-3 gap-2">
        <button type="button" className="btn btn-lg px-2" onClick={() => heroAct({ type: 'fold' })} disabled={la.canCheck} title={la.canCheck ? 'Der Check ist gratis' : undefined}>
          Fold <span className="kbd hidden sm:inline-flex">F</span>
        </button>
        <button type="button" className="btn btn-lg px-2" onClick={passive}>
          {la.canCheck ? 'Check' : `Call ${amt(la.callAmount)}`} <span className="kbd hidden sm:inline-flex">C</span>
        </button>
        <button type="button" className="btn btn-primary btn-lg px-2" onClick={raise} disabled={sizes.length === 0}>
          {sizes.length === 0 ? 'Kein Raise' : to === la.maxRaiseTo ? `All-in ${amt(to)}` : `${s.currentBet === 0 ? 'Bet' : 'Raise'} ${amt(to)}`}{' '}
          <span className="kbd hidden sm:inline-flex">R</span>
        </button>
      </div>
    </div>
  )
}

function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="eyebrow-sm muted">{title}</h2>
        {action}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-ink/4 px-3 py-2">
      <div className="eyebrow-sm muted">{label}</div>
      <div className="num mt-1 text-[17px] leading-none tracking-[-0.02em]">{value}</div>
    </div>
  )
}

/** Kennzahlen der Session: Winrate gegen den Benchmark (Cash) oder Blinds, M und ICM (Sit & Go). */
function SessionPanel({ t }: { t: TableState }) {
  const mode = t.config.mode
  const s = t.hand
  const n = t.played.length
  const hud = t.hud[HERO]
  if (mode === 'cash') {
    const total = t.played.reduce((a, h) => a + heroNet(h) / h.start.bb, 0)
    return (
      <Panel title="Deine Session" action={<SourceTags tags={['MIT L1', 'MIT L2']} />}>
        <div className="grid grid-cols-2 gap-2">
          <Fact label="Hände" value={num(n)} />
          <Fact label="Ergebnis" value={signedUsd(total)} />
          <Fact label="Winrate je 100 Hände" value={n ? signedUsd(winrate(t.played)) : 'k. A.'} />
          <Fact label="Benchmark je 100 Hände" value={usd(BENCHMARK.onlineBbPer100)} />
          <Fact label="VPIP" value={`${statText(hud.vpip)} (${hud.vpip.count}/${hud.vpip.opportunities})`} />
          <Fact label="Raise First In" value={`${statText(hud.rfi)} (${hud.rfi.count}/${hud.rfi.opportunities})`} />
        </div>
        <p className="mt-3 rounded-xl bg-yellow/70 p-3 text-[13px] leading-snug">
          <span className="font-medium">Kleines Sample:</span> Nach {num(n)} {n === 1 ? 'Hand' : 'Händen'} sagt die Winrate nichts über dein Spiel, das ist
          Varianz. Bewerte deine Entscheidungen, nicht das Ergebnis.
        </p>
      </Panel>
    )
  }
  const level = SNG.levels[levelIndex(t.handNo)]
  const players = s.inHand.filter(Boolean).length
  const m = mRatio(t.stacks[HERO], level.sb, level.bb, level.ante * players)
  const alive = t.stacks.flatMap((x, seat) => (x > 0 ? [{ seat, x }] : []))
  const share = t.stacks[HERO] > 0 ? icm(alive.map((a) => a.x), SNG.payouts.slice(0, alive.length))[alive.findIndex((a) => a.seat === HERO)] : 0
  const toNext = SNG.handsPerLevel - ((t.handNo - 1) % SNG.handsPerLevel)
  return (
    <Panel title="Dein Sit & Go" action={<SourceTags tags={['MIT L1', 'MIT L5']} context="tournament" />}>
      <div className="grid grid-cols-2 gap-2">
        <Fact label={`Level ${levelIndex(t.handNo) + 1}`} value={`${num(level.sb)}/${num(level.bb)}${level.ante ? ` · Ante ${num(level.ante)}` : ''}`} />
        <Fact label="Nächstes Level" value={levelIndex(t.handNo) === SNG.levels.length - 1 ? 'keins mehr' : `in ${toNext} ${toNext === 1 ? 'Hand' : 'Händen'}`} />
        <Fact label="Dein M" value={num(m, 1)} />
        <Fact label="Spieler" value={`${alive.length} von 6`} />
        <Fact label="Anteil am Preisgeld (ICM)" value={pct(share, 1)} />
        <Fact label="Auszahlung" value={SNG.payouts.map((p) => num(p * 100)).join(' / ') + ' %'} />
      </div>
      <p className="mt-3 rounded-xl bg-ink/4 p-3 text-[13px] leading-snug">
        <span className="font-medium">{mZone(m).name}:</span> {mZone(m).advice}
      </p>
    </Panel>
  )
}

/** HUD [MIT L2]: VPIP und Raise First In je Bot mit Sample Size und der Einschätzung daraus. */
function HudPanel({ t, reveal }: { t: TableState; reveal: boolean }) {
  const est = typeEstimates(t)
  const positions = positionsOf(t.hand)
  return (
    <Panel title={reveal ? 'HUD · Typen offen' : 'HUD · Einschätzung'} action={<SourceTags tags={['MIT L2']} />}>
      <ul className="flex flex-col text-[13px]">
        {BOT_NAMES.map((name, i) => {
          const seat = i + 1
          const h = t.hud[seat]
          const guess = topType(est[seat]!)
          const out = t.stacks[seat] === 0
          return (
            <li key={name} className={`num border-t border-ink/8 py-2 first:border-0 first:pt-0 ${out ? 'opacity-40' : ''}`}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[14px]">
                  {name} <span className="muted">{out ? 'raus' : positions[seat]}</span>
                </span>
                <span className={reveal ? 'font-medium' : ''} title={reveal ? 'Tatsächlicher Typ' : 'Einschätzung aus dem HUD'}>
                  {reveal ? BOT_PROFILES[typeOfSeat(t.config, seat)!].name : h.hands === 0 ? <span className="muted">noch keine Hand</span> : `${BOT_PROFILES[guess.type].name} ${pct(guess.p)}`}
                </span>
              </div>
              <div className="muted mt-0.5">
                VPIP <span className="text-ink">{statText(h.vpip)}</span> ({h.vpip.count}/{h.vpip.opportunities}) · RFI <span className="text-ink">{statText(h.rfi)}</span> ({h.rfi.count}/
                {h.rfi.opportunities})
              </div>
            </li>
          )
        })}
      </ul>
      <p className="muted mt-2.5 text-[12px] leading-snug">
        Stat = Aktion / Gelegenheiten × 100. Die Einschätzung startet beim Bot-Mix und wird mit jeder Hand sicherer. Nach wenigen Händen ist sie
        kaum mehr als geraten.
      </p>
    </Panel>
  )
}

/** Verlauf der laufenden Hand. */
function HandLog({ t }: { t: TableState }) {
  const s = t.hand
  const positions = positionsOf(s)
  const acts = s.history.filter((a) => a.type !== 'post')
  return (
    <Panel title={`Hand ${t.handNo}`}>
      {acts.length === 0 ? (
        <p className="muted text-[13px]">Noch keine Aktion.</p>
      ) : (
        <ol className="flex flex-col gap-1 text-[13px]">
          {acts.map((a, i) => (
            <li key={i} className={`flex justify-between gap-3 ${a.seat === HERO ? 'font-medium' : ''}`}>
              <span>
                {(i === 0 || acts[i - 1].street !== a.street) && <span className="eyebrow-sm muted mr-2">{STREET_NAMES[a.street]}</span>}
                {seatName(a.seat)} <span className="muted font-normal">{positions[a.seat]}</span>
              </span>
              <span className="num">{actionText(a, s, t.config.mode)}</span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  )
}

/** Der Tisch: spielen, Coach-Feedback lesen, HUD beobachten. */
export function Play() {
  const t = useSim((s) => s.table)!
  const coach = useSim((s) => s.coach)
  const reveal = useSim((s) => s.reveal)
  const verdicts = useSim((s) => s.verdicts)
  const { botStep, next, setCoach, setReveal, setPhase } = useSim.getState()
  const narrow = useNarrow()
  const [replay, setReplay] = useState<PlayedHand | null>(null)
  const s = t.hand
  const mode = t.config.mode
  const over = handOver(t)
  const heroTurn = !over && s.toAct === HERO

  // Die Bots handeln mit kurzer Pause; ist Hero nicht mehr dabei, läuft die Hand zügig zu Ende.
  useEffect(() => {
    if (over || s.toAct === HERO) return
    const id = window.setTimeout(botStep, s.folded[HERO] || !s.inHand[HERO] ? 130 : 480)
    return () => window.clearTimeout(id)
  }, [t, over, s, botStep])

  useKey((key, e) => {
    // Enter auf einem fokussierten Button gehört diesem Button, nicht der nächsten Hand.
    if (e.target instanceof HTMLElement && e.target.closest('button, a, select')) return
    if (key === 'Enter' && over && !t.over) next()
  }, !replay)

  if (replay) return <Replay config={t.config} hand={replay} hud={t.hud} verdicts={verdicts} compact={narrow} onClose={() => setReplay(null)} />

  // Letzte eigene Entscheidung dieser Hand
  let lastOwn = -1
  t.steps.forEach((st, i) => {
    if (st.before.toAct === HERO) lastOwn = i
  })
  const verdict = lastOwn >= 0 ? verdicts[verdictKey(t.handNo, lastOwn)] : undefined
  const lastHand = over ? t.played[t.played.length - 1] : null
  const place = t.places[HERO]
  const title = mode === 'cash' ? 'Cash Game · Blinds 0,50 $/1 $ · Stack 100 $' : 'Sit & Go · 6 Spieler'

  return (
    <div className="pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="eyebrow-sm muted">
          {title} · Hand {t.handNo}
        </p>
        <div className="flex flex-wrap gap-1.5">
          <RankingSheet />
          {/* Nach dem Klick den Fokus abgeben, damit Enter wieder die nächste Hand austeilt. */}
          <button
            type="button"
            className="chip"
            aria-pressed={coach}
            onClick={(e) => {
              e.currentTarget.blur()
              setCoach(!coach)
            }}
          >
            Coach {coach ? 'an' : 'aus'}
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={reveal}
            onClick={(e) => {
              e.currentTarget.blur()
              setReveal(!reveal)
            }}
          >
            Typen {reveal ? 'offen' : 'verdeckt'}
          </button>
          <button type="button" className="btn btn-quiet h-8" onClick={() => setPhase('review')}>
            Session beenden
          </button>
        </div>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="card-white px-2 py-8 sm:px-4 sm:py-9">
            <SimTable config={t.config} state={s} hud={t.hud} reveal={reveal} compact={narrow} />
          </div>

          <div className="card-white p-4">
            {heroTurn ? (
              <Controls key={`${t.handNo}:${t.steps.length}`} t={t} />
            ) : over ? (
              <div className="rise flex flex-wrap items-center justify-between gap-3">
                <div className="text-[15px] leading-snug">
                  {resultLines(s, mode).map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                  {t.over && (
                    <p className="mt-1 font-medium">
                      {place === 1 ? 'Du gewinnst das Sit & Go.' : `Das Sit & Go ist für dich vorbei: Platz ${place} von 6.`}{' '}
                      {place !== null && place <= SNG.payouts.length ? `Das sind ${num(SNG.payouts[place - 1] * 100)} % des Preisgelds.` : 'Kein Preisgeld.'}
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  {lastHand && (
                    <button type="button" className="btn" onClick={() => setReplay(lastHand)}>
                      <Icon name="repeat" size={15} /> Hand-Replay
                    </button>
                  )}
                  {t.over ? (
                    <button type="button" className="btn btn-primary" onClick={() => setPhase('review')}>
                      Zum Review
                    </button>
                  ) : (
                    <button type="button" className="btn btn-primary" onClick={next}>
                      Nächste Hand <span className="kbd">Enter</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <p className="muted py-2.5 text-center text-[14px]">{seatName(s.toAct)} ist am Zug …</p>
            )}
          </div>

          {coach ? (
            verdict ? (
              <VerdictCard verdict={verdict} title="Deine letzte Entscheidung" />
            ) : (
              <div className="card p-4 text-[14px]">
                <span className="eyebrow-sm muted">Coach</span>
                <p className="muted mt-2">{lastOwn >= 0 ? 'Der Coach rechnet …' : 'Nach jeder deiner Entscheidungen steht hier die Ampel mit Begründung und Quelle.'}</p>
              </div>
            )
          ) : (
            <div className="card p-4 text-[14px]">
              <span className="eyebrow-sm muted">Coach aus</span>
              <p className="muted mt-2">Die Auswertung aller Entscheidungen siehst du im Replay und im Review nach der Session.</p>
            </div>
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-3">
          <SessionPanel t={t} />
          <HudPanel t={t} reveal={reveal} />
          <HandLog t={t} />
        </aside>
      </div>
    </div>
  )
}
