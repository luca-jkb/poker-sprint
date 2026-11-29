import { useState } from 'react'
import { num } from '../content/format'
import { getLesson, getModule } from '../content/registry'
import type { Lesson, LessonCard, ModuleDef, WorkedStep } from '../content/types'
import { drillSession } from '../learn/session'
import { useSession } from '../store/session'
import { SceneView } from '../ui/SceneView'
import { useKey, useNarrow, useNow } from '../ui/hooks'
import { Icon, PASTEL_BG, Tag } from '../ui/kit'
import { Link } from '../ui/router'
import { Rich, SourceNote, SourceTags } from '../ui/text'

/** Merksatz: eine Kernregel pro Karte. */
function Rule({ text, module }: { text: string; module: ModuleDef }) {
  return (
    <div className={`mt-6 rounded-xl p-4 ${PASTEL_BG[module.color]}`}>
      <div className="eyebrow-sm text-ink/60">Merksatz</div>
      <p className="lead mt-1.5 font-medium">
        <Rich text={text} />
      </p>
    </div>
  )
}

/** Konzept-Karte: erst raten (Retrieval), dann Erklärung. */
function ConceptCard({ card, module, onReady }: { card: Extract<LessonCard, { kind: 'concept' }>; module: ModuleDef; onReady: () => void }) {
  const q = card.question
  const [picked, setPicked] = useState<number | null>(null)
  const revealed = !q || picked !== null
  // Auf dem Handy kleinere Karten, damit fünf Board-Karten in die Breite passen.
  const narrow = useNarrow()

  const pick = (i: number): void => {
    if (picked !== null) return
    setPicked(i)
    onReady()
  }
  useKey((key) => {
    if (q && picked === null && /^[1-9]$/.test(key) && Number(key) <= q.options.length) pick(Number(key) - 1)
  })

  return (
    <>
      {q && (
        <div>
          <p className="eyebrow-sm muted">Erst raten, dann lesen</p>
          <p className="title mt-2 text-balance">
            <Rich text={q.prompt} />
          </p>
          {q.scene && (
            <div className="mt-5">
              <SceneView scene={q.scene} size="md" />
            </div>
          )}
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {q.options.map((o, i) => {
              const state = picked === null ? '' : i === q.correct ? 'bg-mint/60 shadow-none' : i === picked ? 'bg-rose shadow-none' : 'opacity-50'
              return (
                <button
                  key={o}
                  type="button"
                  disabled={picked !== null}
                  onClick={() => pick(i)}
                  className={`btn h-auto min-h-[46px] justify-start px-3 py-2.5 text-left text-[15px] font-normal whitespace-normal disabled:opacity-100 ${state}`}
                >
                  <span className="kbd">{i + 1}</span>
                  <span>{o}</span>
                </button>
              )
            })}
          </div>
          {picked !== null && (
            <p className="mt-3 text-[14px] font-medium">{picked === q.correct ? 'Richtig geraten.' : 'Noch nicht. Genau dafür ist die Frage da.'}</p>
          )}
        </div>
      )}
      {revealed && (
        <div className={q ? 'rise mt-7 border-t border-ink/8 pt-7' : ''}>
          {!q && <h2 className="title text-balance">{card.title}</h2>}
          <div className={`lead flex flex-col gap-3 text-ink/80 ${q ? '' : 'mt-4'}`}>
            {card.body.map((p, i) => (
              <p key={i}>
                <Rich text={p} />
              </p>
            ))}
          </div>
          {card.scene && (
            <div className="mt-6">
              <SceneView scene={card.scene} size={narrow ? 'md' : 'lg'} />
            </div>
          )}
          {card.contrast && (
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              <div className="rounded-xl bg-ink/4 p-4">
                <SourceTags tags={[card.contrast.mitSource]} />
                <p className="mt-2 text-[15px] leading-[1.4]">
                  <Rich text={card.contrast.mit} />
                </p>
              </div>
              <div className="rounded-xl bg-ink/4 p-4">
                <SourceTags tags={['Coach']} />
                <p className="mt-2 text-[15px] leading-[1.4]">
                  <Rich text={card.contrast.coach} />
                </p>
              </div>
              <p className="muted px-1 text-[13px] leading-[1.4] sm:col-span-2">
                <span className="font-medium text-ink">Warum der Unterschied?</span> {card.contrast.context}
              </p>
            </div>
          )}
          <Rule text={card.rule} module={module} />
        </div>
      )}
    </>
  )
}

function parse(text: string): number | null {
  const x = Number(text.replace(/\s|%|\$/g, '').replace(',', '.'))
  return text.trim() !== '' && Number.isFinite(x) ? x : null
}

/** Ein Rechenschritt; mit `blank` muss der Lernende das Ergebnis selbst eintragen (Faded Example). */
function Step({ step, index }: { step: WorkedStep; index: number }) {
  const [text, setText] = useState('')
  const [shown, setShown] = useState(false)
  const b = step.blank
  const value = parse(text)
  const ok = b !== undefined && value !== null && Math.abs(value - b.answer) <= b.tolerance + 1e-9
  const solved = !b || shown || ok
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-ink/4 px-4 py-3">
      <span className="num flex h-6 w-6 flex-none items-center justify-center rounded-full bg-white text-[12px] font-medium shadow-std">{index + 1}</span>
      <span className="min-w-[160px] flex-1">
        <span className="block text-[15px]">{step.label}</span>
        <span className="num muted block text-[14px]">{step.calc}</span>
      </span>
      {solved ? (
        <span className={`num text-[17px] font-medium ${b && ok ? 'text-ink' : ''}`}>
          = {step.result} {b && ok && <Icon name="check" size={16} />}
        </span>
      ) : (
        <span className="flex items-center gap-2">
          <input
            className="input num h-9 w-24 text-center text-[15px]"
            inputMode="decimal"
            placeholder="?"
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label={`Ergebnis für: ${step.label}`}
          />
          <span className="muted text-[14px]">{b!.unit}</span>
          <button type="button" className="btn btn-ghost h-8 px-2" onClick={() => setShown(true)}>
            Auflösen
          </button>
        </span>
      )}
    </li>
  )
}

function WorkedCard({ card, module }: { card: Extract<LessonCard, { kind: 'worked' }>; module: ModuleDef }) {
  const faded = card.steps.some((s) => s.blank)
  const narrow = useNarrow()
  return (
    <>
      <p className="eyebrow-sm muted">{faded ? 'Beispiel mit Lücken: Du rechnest mit' : 'Durchgerechnetes Beispiel'}</p>
      <h2 className="title mt-2 text-balance">{card.title}</h2>
      <p className="lead mt-3 text-ink/80">
        <Rich text={card.intro} />
      </p>
      {card.scene && (
        <div className="mt-5">
          <SceneView scene={card.scene} size={narrow ? 'md' : 'lg'} />
        </div>
      )}
      <ol className="mt-5 flex flex-col gap-2">
        {card.steps.map((s, i) => (
          <Step key={i} step={s} index={i} />
        ))}
      </ol>
      <Rule text={card.rule} module={module} />
    </>
  )
}

const TEACH_SECONDS = 60

/** Teach-back: 60 Sekunden laut erklären, dann die Checkliste ehrlich abhaken. */
function TeachbackCard({ card }: { card: Extract<LessonCard, { kind: 'teachback' }> }) {
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [checked, setChecked] = useState<boolean[]>(() => card.checklist.map(() => false))
  const now = useNow(250)
  const left = startedAt === null ? TEACH_SECONDS : Math.max(0, TEACH_SECONDS - Math.floor((now - startedAt) / 1000))
  const hits = checked.filter(Boolean).length
  return (
    <>
      <p className="eyebrow-sm muted">Erklär&apos;s in 60 Sekunden</p>
      <h2 className="title mt-2 text-balance">{card.title}</h2>
      <p className="lead mt-3 text-ink/80">
        <Rich text={card.task} />
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <span className={`num rounded-xl px-4 py-2 text-[28px] leading-none tracking-[-0.04em] ${left === 0 ? 'bg-mint/60' : 'bg-ink/4'}`}>
          0:{String(left).padStart(2, '0')}
        </span>
        <button type="button" className="btn btn-primary" onClick={() => setStartedAt(Date.now())}>
          {startedAt === null ? 'Timer starten' : 'Neu starten'}
        </button>
        <span className="muted text-[13px]">Laut erklären, dir selbst oder jemandem neben dir. Ohne Notizen.</span>
      </div>
      <p className="eyebrow-sm muted mt-7">Checkliste: Was kam vor?</p>
      <ul className="mt-2 flex flex-col gap-1.5">
        {card.checklist.map((c, i) => (
          <li key={c}>
            <label className={`flex cursor-pointer items-start gap-3 rounded-xl px-4 py-3 transition-colors duration-150 ease-out ${checked[i] ? 'bg-mint/45' : 'bg-ink/4 hover:bg-ink/6'}`}>
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-ink"
                checked={checked[i]}
                onChange={() => setChecked(checked.map((x, k) => (k === i ? !x : x)))}
              />
              <span className="text-[15px] leading-[1.35]">
                <Rich text={c} />
              </span>
            </label>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[14px] font-medium">
        {hits} von {card.checklist.length} Punkten genannt.{hits === card.checklist.length ? ' Das sitzt.' : ''}
      </p>
    </>
  )
}

function End({ lesson, module }: { lesson: Lesson; module: ModuleDef }) {
  const start = useSession((s) => s.start)
  const idx = module.lessons.findIndex((l) => l.id === lesson.id)
  const nextLesson = module.lessons[idx + 1]
  const base = `/modul/${module.id}`
  return (
    <div className="rise text-center">
      <p className="eyebrow muted">Lektion beendet</p>
      <h2 className="headline mt-3">{lesson.title}</h2>
      <p className="muted mx-auto mt-3 max-w-md text-[15px] leading-[1.4]">
        Theorie sitzt erst, wenn du sie abrufst. Am besten jetzt direkt üben, danach die nächste Lektion.
      </p>
      {module.drills.length > 0 && (
        <div className="mx-auto mt-6 flex max-w-md flex-col gap-1.5">
          {module.drills.slice(0, 3).map((d) => (
            <button key={d.id} type="button" className="btn h-11 justify-between px-4" onClick={() => start(drillSession(d, 'accuracy', `${base}/drills`))}>
              <span className="flex items-center gap-2">
                <Icon name="target" size={16} /> {d.title}
              </span>
              <Icon name="chevron" size={16} />
            </button>
          ))}
        </div>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {nextLesson && (
          <Link to={`/lektion/${nextLesson.id}`} className="btn btn-primary btn-lg">
            Nächste Lektion: {nextLesson.title}
          </Link>
        )}
        <Link to={`${base}/drills`} className="btn btn-lg">
          Alle Drills
        </Link>
        <Link to={base} className="btn btn-ghost btn-lg">
          Zum Modul
        </Link>
      </div>
    </div>
  )
}

/** Lektions-Player: eine Kernregel pro Karte, Merksatz und Quellen-Tag am Ende. */
export function LessonPage({ id }: { id: string }) {
  const lesson = getLesson(id)
  const module = lesson ? getModule(lesson.moduleId) : undefined
  const [index, setIndex] = useState(0)
  // Konzept-Karten mit Frage geben "Weiter" erst nach dem Raten frei.
  const [ready, setReady] = useState<Record<number, boolean>>({})

  const total = lesson?.cards.length ?? 0
  const card = lesson?.cards[index]
  const gated = card?.kind === 'concept' && card.question !== undefined && !ready[index]
  const forward = (): void => {
    if (!gated) setIndex((i) => Math.min(i + 1, total))
  }
  const back = (): void => setIndex((i) => Math.max(0, i - 1))
  useKey((key, e) => {
    if (key === 'Enter' || key === 'ArrowRight') {
      e.preventDefault()
      forward()
    } else if (key === 'ArrowLeft') back()
  })

  if (!lesson || !module) {
    return (
      <div className="py-20 text-center">
        <h1 className="headline">Diese Lektion gibt es nicht.</h1>
        <Link to="/" className="btn btn-primary mt-6">
          Zur Bibliothek
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl pt-4">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Link to={`/modul/${module.id}`} className="btn btn-ghost -ml-3">
          <Icon name="back" size={16} /> {module.title}
        </Link>
        <h1 className="card-title min-w-0 flex-1 truncate">{lesson.title}</h1>
        {lesson.optional && <Tag dot="amber">Bonus</Tag>}
        <span className="num muted text-[13px]">
          {lesson.minutes} Min · {Math.min(index + 1, total)} / {total}
        </span>
      </header>
      <div className="mt-3 flex gap-1" aria-hidden="true">
        {lesson.cards.map((_, i) => (
          <span key={i} className={`h-1 flex-1 rounded-full transition-colors duration-200 ease-out ${i < index ? 'bg-ink' : i === index ? 'bg-ink/45' : 'bg-ink/8'}`} />
        ))}
      </div>

      <div className="card-white mt-4 p-6 sm:p-9">
        {card ? (
          <div key={index} className="rise">
            {card.kind === 'concept' && <ConceptCard card={card} module={module} onReady={() => setReady((r) => ({ ...r, [index]: true }))} />}
            {card.kind === 'worked' && <WorkedCard card={card} module={module} />}
            {card.kind === 'teachback' && <TeachbackCard card={card} />}
            {!gated && (
              <div className="mt-6 flex flex-col gap-2">
                <SourceTags tags={card.sources} context={(card.kind === 'worked' && card.context) || module.context} />
                <SourceNote tags={card.sources} />
              </div>
            )}
          </div>
        ) : (
          <End lesson={lesson} module={module} />
        )}
      </div>

      {card && (
        <div className="mt-4 flex items-center justify-between">
          <button type="button" className="btn btn-ghost" onClick={back} disabled={index === 0}>
            <Icon name="back" size={16} /> Zurück
          </button>
          <span className="muted text-[12px]">{gated ? `Erst antworten: Taste 1 bis ${card.kind === 'concept' && card.question ? card.question.options.length : 4}` : `Karte ${num(index + 1)} von ${total}`}</span>
          <button type="button" className="btn btn-primary btn-lg" onClick={forward} disabled={gated}>
            {index === total - 1 ? 'Abschließen' : 'Weiter'} <span className="kbd">Enter</span>
          </button>
        </div>
      )}
    </div>
  )
}
