import { useEffect, useRef, useState } from 'react'
import { bigBlinds, num, usd } from '../content/format'
import { ALL_DRILLS, MODULES, conceptTitle, getDrill, getModule, makeFocusedItem } from '../content/registry'
import type { Answer, Grade, Item } from '../content/types'
import {
  type ItemResult, type SessionConfig, type SessionState, advance, againSession, finishSession, startSession, summarize,
  weaknessSession,
} from '../learn/session'
import { useSession } from '../store/session'
import { FeedbackPanel } from '../ui/FeedbackPanel'
import { RankingSheet } from '../ui/RankingSheet'
import { type Confidence, ItemView } from '../ui/ItemView'
import { useKey, useNow } from '../ui/hooks'
import { Icon, Tag } from '../ui/kit'
import { Link, navigate } from '../ui/router'
import { Rich, SourceTags } from '../ui/text'

const seconds = (ms: number): string => `${num(ms / 1000, 1)} s`

/** Player für Drills, Freies Training, Boss-Test und Prüfung. */
export function SessionPage() {
  const config = useSession((s) => s.config)
  if (!config) {
    return (
      <div className="py-24 text-center">
        <p className="eyebrow muted">Keine laufende Session</p>
        <h1 className="display mt-4">Such dir etwas aus.</h1>
        <p className="muted mx-auto mt-4 max-w-md text-[15px]">Sessions leben nur im Arbeitsspeicher. Nach einem Reload startest du frisch.</p>
        <div className="mt-8 flex justify-center gap-2">
          <Link to="/training" className="btn btn-primary btn-lg">
            Freies Training
          </Link>
          <Link to="/" className="btn btn-lg">
            Zur Bibliothek
          </Link>
        </div>
      </div>
    )
  }
  return <Player key={config.seed} config={config} />
}

interface Answered {
  /** Schritt, zu dem die Antwort gehört. */
  step: number
  grade: Grade
  ms: number
  next: SessionState
  /** Falsch oder unsicher: das Item kommt in dieser Session noch einmal. */
  willRepeat: boolean
}

function Player({ config }: { config: SessionConfig }) {
  const [state, setState] = useState(() => startSession(config))
  const [results, setResults] = useState<ItemResult[]>([])
  // Geladenes Item und Antwort tragen ihren Schritt: so passt die Anzeige immer zum aktuellen Schritt.
  const [loaded, setLoaded] = useState<{ step: number; item: Item } | null>(null)
  const [lastAnswer, setLastAnswer] = useState<Answered | null>(null)
  const [error, setError] = useState<string | null>(null)
  const item = loaded && loaded.step === state.step ? loaded.item : null
  const answered = lastAnswer && lastAnswer.step === state.step ? lastAnswer : null
  const shownAt = useRef(0)
  const isTest = config.kind === 'test'
  const speed = config.mode === 'speed'
  const current = state.current
  const length = config.slots ? config.slots.length : config.length

  // Item zum aktuellen Schritt laden
  useEffect(() => {
    if (!current) return
    let cancelled = false
    const step = state.step
    setError(null)
    makeFocusedItem(current.slot.drillId, current.slot.seed, current.slot.difficulty, config.focus?.[current.slot.drillId])
      .then((it) => {
        if (cancelled) return
        setLoaded({ step, item: it })
        shownAt.current = performance.now()
      })
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)))
    return () => {
      cancelled = true
    }
    // Der Schritt-Zähler ändert sich bei jedem Item, auch wenn dasselbe Item direkt wiederholt wird.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.step, state.phase])

  const onAnswer = (answer: Answer, confidence: Confidence): void => {
    if (!item || answered || !current) return
    const ms = Math.round(performance.now() - shownAt.current)
    const grade = item.grade(answer)
    setResults((r) => [
      ...r,
      {
        itemId: item.id, drillId: item.drillId, moduleId: item.moduleId, concepts: item.concepts,
        prompt: item.prompt, headline: grade.headline, explanation: grade.explanation, sources: item.sources,
        correct: grade.correct, score: grade.score, rating: grade.rating, evLossBb: grade.evLossBb,
        ms, confidence, repeat: current.repeat, skipped: answer.kind === 'skip',
        targetMs: speed ? getDrill(item.drillId)?.speedTargetMs : undefined,
      },
    ])
    const next = advance(state, { correct: grade.correct, sure: confidence === null ? null : confidence === 'sure' })
    if (isTest) setState(next)
    else setLastAnswer({ step: state.step, grade, ms, next, willRepeat: next.endQueue.includes(current.slot) || next.current?.slot === current.slot })
  }

  const goNext = (): void => {
    if (answered) setState(answered.next)
  }
  const end = (): void => {
    if (results.length === 0) navigate(config.backTo)
    else setState(finishSession(answered?.next ?? state))
  }

  useKey((key, e) => {
    if (answered && key === 'Enter') {
      e.preventDefault()
      goNext()
    }
  }, answered !== null)

  if (state.phase === 'done') return <Summary config={config} results={results} />

  const target = item && speed ? getDrill(item.drillId)?.speedTargetMs : undefined
  const progress = length ? Math.min(1, (state.served - (answered || state.phase === 'end' ? 0 : 1)) / length) : 0

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 pt-4">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-[150px] flex-1">
          <h1 className="card-title truncate">{config.title}</h1>
          {config.subtitle && <p className="muted mt-0.5 truncate text-[13px]">{config.subtitle}</p>}
        </div>
        {current?.repeat && <Tag dot="amber">{state.phase === 'end' ? 'Wiederholung am Ende' : 'Wiederholung'}</Tag>}
        {item && (
          <Tag dot="purple">
            {config.difficulty === 'adaptive' ? 'adaptiv · ' : ''}Stufe {item.difficulty}
          </Tag>
        )}
        {isTest && item && <Countdown key={state.step} limitMs={item.timeLimitMs} onExpire={() => onAnswer({ kind: 'skip' }, null)} />}
        {speed && item && !answered && <Stopwatch key={state.step} targetMs={target} />}
        <span className="num text-[13px] font-medium">
          {length ? `${Math.min(state.served, length)} / ${length}` : `${state.served} · endlos`}
        </span>
        {!isTest && <RankingSheet />}
        <button type="button" className="btn btn-quiet h-8" onClick={end}>
          Beenden
        </button>
      </header>
      <div className="h-1 overflow-hidden rounded-full bg-ink/6">
        <div className="h-full rounded-full bg-ink transition-[width] duration-200 ease-out" style={{ width: `${(state.phase === 'end' ? 1 : progress) * 100}%` }} />
      </div>

      <div className="card-white p-5 sm:p-8">
        {error ? (
          <div className="py-10 text-center">
            <p>Diese Aufgabe konnte nicht erzeugt werden.</p>
            <p className="muted mt-1 font-mono text-[12px]">{error}</p>
            <button type="button" className="btn btn-primary mt-5" onClick={() => setState(advance(state, { correct: true, sure: null }))}>
              Nächste Aufgabe
            </button>
          </div>
        ) : item ? (
          <ItemView
            key={`${item.id}-${state.step}`}
            item={item}
            locked={answered !== null}
            askConfidence={!isTest && !speed}
            allowSkip={isTest}
            onAnswer={onAnswer}
          />
        ) : (
          <div className="muted flex h-48 items-center justify-center">Spot wird berechnet …</div>
        )}
      </div>

      {item && answered && (
        <>
          <FeedbackPanel
            item={item}
            grade={answered.grade}
            meta={
              <>
                <span className="num text-[12px] text-ink/60">
                  {seconds(answered.ms)}
                  {target ? ` · Ziel < ${num(target / 1000, 0)} s ${answered.ms <= target ? '✓' : ''}` : ''}
                </span>
                {answered.next.levelChange !== 0 && (
                  <span className="rounded-md bg-white/70 px-1.5 py-0.5 text-[12px] font-medium">
                    {answered.next.levelChange > 0 ? 'Stufe rauf: Es wird schwerer' : 'Stufe runter: erst festigen'}
                  </span>
                )}
                {answered.willRepeat && <span className="rounded-md bg-white/70 px-1.5 py-0.5 text-[12px] font-medium">Kommt gleich noch einmal</span>}
              </>
            }
          />
          <div className="flex justify-center">
            <button type="button" className="btn btn-primary btn-lg px-10" onClick={goNext}>
              Weiter <span className="kbd">Enter</span>
            </button>
          </div>
        </>
      )}
    </div>
  )
}

/** Zeitlimit pro Aufgabe (Tests). Läuft es ab, zählt die Aufgabe als nicht beantwortet. */
function Countdown({ limitMs, onExpire }: { limitMs: number; onExpire: () => void }) {
  const start = useRef(Date.now())
  const now = useNow(250)
  const left = limitMs - (now - start.current)
  const fired = useRef(false)
  useEffect(() => {
    if (left <= 0 && !fired.current) {
      fired.current = true
      onExpire()
    }
  }, [left, onExpire])
  return (
    <span className={`num inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium ${left < 10_000 ? 'bg-rose' : 'bg-ink/6'}`}>
      <Icon name="clock" size={13} /> {Math.max(0, Math.ceil(left / 1000))} s
    </span>
  )
}

/** Laufende Antwortzeit im Speed-Modus. */
function Stopwatch({ targetMs }: { targetMs?: number }) {
  const start = useRef(Date.now())
  const elapsed = useNow(100) - start.current
  return (
    <span className={`num inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium ${targetMs && elapsed > targetMs ? 'bg-yellow' : 'bg-ink/6'}`}>
      <Icon name="bolt" size={13} /> {seconds(elapsed)}
      {targetMs ? ` / ${num(targetMs / 1000, 0)} s` : ''}
    </span>
  )
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="card-white p-4">
      <div className="eyebrow-sm muted">{label}</div>
      <div className="num mt-3 text-[28px] leading-none tracking-[-0.04em]">{value}</div>
      <div className="muted mt-2 text-[13px]">{sub}</div>
    </div>
  )
}

const pctText = (x: number | null): string => (x === null ? 'k. A.' : `${Math.round(x * 100)} %`)

/** Session-Zusammenfassung: Trefferquote, Tempo, schwächste Konzepte. Wird nicht gespeichert. */
function Summary({ config, results }: { config: SessionConfig; results: ItemResult[] }) {
  const start = useSession((s) => s.start)
  const s = summarize(results)
  const isTest = config.kind === 'test'
  const score = s.items ? s.points / s.items : 0
  const passed = config.passMark !== undefined ? score >= config.passMark : null
  const wrong = results.filter((r) => !r.repeat && !r.correct)
  const cal = s.calibration
  // Fehler in Geld gibt es nur im Cash Game; im Turnier zählen sie in Big Blinds.
  const lossIn = (context: Item['context']): number =>
    results.filter((r) => !r.repeat && getDrill(r.drillId)?.context === context).reduce((a, r) => a + (r.evLossBb ?? 0), 0)
  const losses = [lossIn('cash') > 0.05 ? usd(lossIn('cash')) : '', lossIn('tournament') > 0.05 ? `${bigBlinds(lossIn('tournament'))} im Turnier` : ''].filter(Boolean)

  return (
    <div className="rise mx-auto max-w-3xl pt-10">
      <div className="text-center">
        <p className="eyebrow muted">Zusammenfassung · {config.title}</p>
        <div className="display num mt-4 text-[72px]!">{Math.round((isTest ? score : (s.accuracy ?? 0)) * 100)} %</div>
        <p className="muted mt-3 text-[15px]">
          {s.correct} von {s.items} richtig
          {passed !== null && ` · bestanden ab ${Math.round(config.passMark! * 100)} %`}
        </p>
        {passed !== null && (
          <div className="mt-4 flex justify-center">
            <Tag dot={passed ? 'green' : 'orange'}>{passed ? 'Bestanden' : 'Noch nicht bestanden'}</Tag>
          </div>
        )}
      </div>

      <div className="mt-9 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Trefferquote" value={pctText(s.accuracy)} sub={`${s.correct} von ${s.items} im ersten Versuch`} />
        <Stat
          label="Tempo"
          value={s.medianMs === null ? 'k. A.' : seconds(s.medianMs)}
          sub={s.inTarget ? `${s.inTarget.hit} von ${s.inTarget.total} richtig im Zeitziel` : 'Median pro Aufgabe'}
        />
        <Stat
          label="Wiederholungen"
          value={s.repeats.total ? `${s.repeats.fixed} / ${s.repeats.total}` : '0'}
          sub={s.repeats.total ? 'saßen beim zweiten Anlauf' : isTest ? 'Im Test gibt es keine' : 'Keine nötig'}
        />
        <Stat
          label="Kalibrierung"
          value={cal.sureN ? pctText(cal.sureAcc) : 'k. A.'}
          sub={cal.sureN ? `richtig bei „sicher“${cal.unsureN ? ` · ${pctText(cal.unsureAcc)} bei „unsicher“` : ''}` : 'Ohne Confidence-Klick'}
        />
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <section className="card p-5">
          <h2 className="eyebrow-sm muted">Schwächste Konzepte</h2>
          {s.weakest.length === 0 ? (
            <p className="mt-3 text-[15px]">Keine Fehler. Stark! Such dir etwas Schwereres.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2.5">
              {s.weakest.map((w) => (
                <li key={w.concept}>
                  <div className="flex items-baseline justify-between gap-3 text-[15px]">
                    <span>{conceptTitle(w.concept)}</span>
                    <span className="num muted text-[13px]">
                      {w.errors} von {w.attempts} falsch
                    </span>
                  </div>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-ink/6">
                    <div className="h-full rounded-full bg-orange" style={{ width: `${(w.errors / w.attempts) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card p-5">
          <h2 className="eyebrow-sm muted">Nach Modul</h2>
          <ul className="mt-3 flex flex-col gap-2.5">
            {s.perModule.map((m) => (
              <li key={m.moduleId}>
                <div className="flex items-baseline justify-between gap-3 text-[15px]">
                  <span>{getModule(m.moduleId)?.title ?? `Modul ${m.moduleId}`}</span>
                  <span className="num muted text-[13px]">
                    {num(m.points, Number.isInteger(m.points) ? 0 : 1)} / {m.items}
                  </span>
                </div>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-ink/6">
                  <div className="h-full rounded-full bg-green" style={{ width: `${(m.points / m.items) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
          {losses.length > 0 && <p className="muted mt-4 text-[13px]">Summe der berechenbaren Fehler: {losses.join(' und ')}.</p>}
        </section>
      </div>

      {wrong.length > 0 && (
        <details className="card mt-3 p-5" open={isTest}>
          <summary className="eyebrow-sm muted cursor-pointer">Fehler ansehen · {wrong.length}</summary>
          <ul className="mt-4 flex flex-col gap-4">
            {wrong.map((r, i) => (
              <li key={`${r.itemId}-${i}`} className="border-t border-ink/8 pt-4 first:border-0 first:pt-0">
                <p className="text-[15px]">
                  <Rich text={r.prompt} glossary={false} />
                </p>
                <p className="muted mt-1.5 text-[14px] leading-[1.4]">
                  <span className="font-medium text-ink">{r.headline}</span> <Rich text={r.explanation} glossary={false} />
                </p>
                <div className="mt-2">
                  <SourceTags tags={r.sources} />
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="mt-8 flex flex-wrap justify-center gap-2">
        <button type="button" className="btn btn-primary btn-lg" disabled={s.weakDrillIds.length === 0} onClick={() => start(weaknessSession(config, s.weakDrillIds))}>
          <Icon name="repeat" size={16} /> Schwächen nochmal üben
        </button>
        <button type="button" className="btn btn-lg" onClick={() => start(againSession(config, ALL_DRILLS, MODULES))}>
          Nochmal
        </button>
        <Link to={config.backTo} className="btn btn-ghost btn-lg">
          Zurück
        </Link>
      </div>
      <p className="mt-5 text-center text-[12px] text-ink/45">Diese Auswertung wird nicht gespeichert.</p>
    </div>
  )
}
