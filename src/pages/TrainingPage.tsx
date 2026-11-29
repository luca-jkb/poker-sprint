import { type ReactNode, useState } from 'react'
import { ALL_DRILLS, MODULES } from '../content/registry'
import type { Difficulty } from '../content/types'
import { type SessionConfig, newSeed } from '../learn/session'
import { useSession } from '../store/session'
import { Segmented } from '../ui/kit'

type Level = Difficulty | 'adaptive'
type Length = '10' | '20' | '50' | 'endless'

const toggle = <T,>(set: ReadonlySet<T>, x: T): Set<T> => {
  const next = new Set(set)
  if (next.has(x)) next.delete(x)
  else next.add(x)
  return next
}

/** Konzepte, zu denen es mindestens einen Drill gibt. */
const conceptsOf = (moduleId: number) => {
  const used = new Set(ALL_DRILLS.filter((d) => d.moduleId === moduleId).flatMap((d) => d.concepts))
  return MODULES.find((m) => m.id === moduleId)!.concepts.filter((c) => used.has(c.id))
}

function Setting({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
      <div>
        <h2 className="text-[15px]">{label}</h2>
        <p className="muted mt-0.5 text-[13px]">{hint}</p>
      </div>
      {children}
    </div>
  )
}

/** Freies Training: Session-Builder mit Mehrfachauswahl. */
export function TrainingPage() {
  const start = useSession((s) => s.start)
  const [modules, setModules] = useState<Set<number>>(new Set())
  const [concepts, setConcepts] = useState<Set<string>>(new Set())
  const [level, setLevel] = useState<Level>('adaptive')
  const [mode, setMode] = useState<SessionConfig['mode']>('accuracy')
  const [length, setLength] = useState<Length>('10')

  // Pool: alle Drills gewählter Module plus alle Drills, die ein gewähltes Konzept trainieren.
  const pool = ALL_DRILLS.filter((d) => modules.has(d.moduleId) || d.concepts.some((c) => concepts.has(c)))
  const withDrills = MODULES.filter((m) => m.drills.length > 0)
  const allSelected = withDrills.length > 0 && withDrills.every((m) => modules.has(m.id))

  const go = (): void => {
    const picked = MODULES.filter((m) => modules.has(m.id)).map((m) => m.title)
    // Drills, die nur über ein Konzept gewählt sind, liefern auch nur Aufgaben zu diesem Konzept.
    const focus = Object.fromEntries(
      pool.filter((d) => !modules.has(d.moduleId)).map((d) => [d.id, d.concepts.filter((c) => concepts.has(c))]),
    )
    start({
      title: 'Freies Training',
      subtitle: [picked.join(', '), concepts.size ? `${concepts.size} Konzept${concepts.size > 1 ? 'e' : ''}` : ''].filter(Boolean).join(' · '),
      kind: 'training',
      drillIds: pool.map((d) => d.id),
      difficulty: level,
      mode,
      length: length === 'endless' ? null : Number(length),
      seed: newSeed(),
      backTo: '/training',
      focus,
    })
  }

  return (
    <div className="mx-auto max-w-3xl">
      <section className="pt-12 pb-9 text-center sm:pt-16">
        <p className="eyebrow">Freies Training</p>
        <h1 className="display mt-4 text-balance">Stell dir deine Session zusammen.</h1>
        <p className="muted mx-auto mt-5 max-w-xl text-[15px] leading-[1.4]">
          Wähle Module und einzelne Konzepte. Die Session mischt die passenden Drills; falsche und unsichere Aufgaben kommen nach ein
          paar Aufgaben und am Ende noch einmal.
        </p>
      </section>

      <section className="card p-5 sm:p-6">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="eyebrow-sm muted">Module</h2>
          <button
            type="button"
            className="text-[13px] font-medium underline decoration-ink/20 underline-offset-2 hover:decoration-ink"
            onClick={() => setModules(allSelected ? new Set() : new Set(withDrills.map((m) => m.id)))}
          >
            {allSelected ? 'Keine' : 'Alle wählen'}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {MODULES.map((m) => (
            <button
              key={m.id}
              type="button"
              className="chip"
              aria-pressed={modules.has(m.id)}
              disabled={m.drills.length === 0}
              onClick={() => setModules(toggle(modules, m.id))}
            >
              <span className="num opacity-60">{m.id}</span> {m.title}
            </button>
          ))}
        </div>

        <h2 className="eyebrow-sm muted mt-7">Einzelne Konzepte</h2>
        <div className="mt-3 flex flex-col gap-3">
          {withDrills.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center gap-2">
              <span className="num muted w-full text-[12px] sm:w-28">{m.title}</span>
              {conceptsOf(m.id).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="chip h-7 px-2.5 text-[12px]"
                  aria-pressed={concepts.has(c.id) || modules.has(m.id)}
                  disabled={modules.has(m.id)}
                  title={modules.has(m.id) ? 'Schon über das Modul gewählt' : undefined}
                  onClick={() => setConcepts(toggle(concepts, c.id))}
                >
                  {c.title}
                </button>
              ))}
            </div>
          ))}
          {withDrills.length === 0 && <p className="muted">Noch keine Drills vorhanden.</p>}
        </div>
      </section>

      <section className="card mt-3 flex flex-col divide-y divide-ink/8 px-5 sm:px-6">
        <Setting label="Schwierigkeit" hint="Adaptiv hält dich bei rund 85 % Trefferquote.">
          <Segmented<string>
            label="Schwierigkeit"
            value={String(level)}
            onChange={(v) => setLevel(v === 'adaptive' ? 'adaptive' : (Number(v) as Difficulty))}
            options={[
              { value: '1', label: 'leicht' },
              { value: '2', label: 'mittel' },
              { value: '3', label: 'schwer' },
              { value: 'adaptive', label: 'adaptiv' },
            ]}
          />
        </Setting>
        <Setting label="Modus" hint={mode === 'speed' ? 'Auf Zeit, ohne Confidence-Klick.' : 'Mit Confidence-Klick: sicher oder unsicher.'}>
          <Segmented
            label="Modus"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'accuracy', label: 'Genauigkeit' },
              { value: 'speed', label: 'Speed' },
            ]}
          />
        </Setting>
        <Setting label="Länge" hint={length === 'endless' ? 'Läuft, bis du „Beenden“ drückst.' : 'Neue Aufgaben; Wiederholungen kommen dazu.'}>
          <Segmented
            label="Länge"
            value={length}
            onChange={setLength}
            options={[
              { value: '10', label: '10' },
              { value: '20', label: '20' },
              { value: '50', label: '50' },
              { value: 'endless', label: 'endlos' },
            ]}
          />
        </Setting>
      </section>

      <section className="cta-bar sticky bottom-4 mt-3 flex flex-wrap items-center justify-between gap-4 p-5 shadow-elevated sm:px-7">
        <p className="text-[15px]">
          {pool.length === 0 ? (
            <span className="text-white/60">Wähle mindestens ein Modul oder ein Konzept.</span>
          ) : (
            <>
              <span className="num">{pool.length}</span> {pool.length === 1 ? 'Drill' : 'Drills'} im Pool
              <span className="text-white/60"> · gemischt in jeder Runde</span>
            </>
          )}
        </p>
        <button type="button" className="btn btn-on-dark btn-lg" disabled={pool.length === 0} onClick={go}>
          Session starten
        </button>
      </section>
    </div>
  )
}
