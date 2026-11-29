import { MODULES, getModule } from '../content/registry'
import type { Lesson, SourceTag } from '../content/types'
import { BOSS_ITEMS, BOSS_PASS, MIXED_LENGTH, bossSession, drillSession, mixedSession } from '../learn/session'
import { useSession } from '../store/session'
import { Icon, PASTEL_BG, Row, Segmented, Tag } from '../ui/kit'
import { Link } from '../ui/router'
import { ContextBadge, SourceTags } from '../ui/text'

export type ModuleTab = 'lektionen' | 'drills' | 'boss'

const lessonSources = (l: Lesson): SourceTag[] => [...new Set(l.cards.flatMap((c) => c.sources))]

/** Modulseite: Lektionen | Drills | Boss-Test, alles direkt startbar, nichts ist gesperrt. */
export function ModulePage({ id, tab }: { id: number; tab: ModuleTab }) {
  const start = useSession((s) => s.start)
  const m = getModule(id)
  if (!m) {
    return (
      <div className="py-20 text-center">
        <h1 className="headline">Dieses Modul gibt es nicht.</h1>
        <Link to="/" className="btn btn-primary mt-6">
          Zur Bibliothek
        </Link>
      </div>
    )
  }
  const base = `/modul/${m.id}`
  const testDrills = m.drills.filter((d) => d.inTests !== false)

  return (
    <>
      <div className="flex items-center justify-between pt-4">
        <Link to="/" className="btn btn-ghost -ml-3">
          <Icon name="back" size={16} /> Bibliothek
        </Link>
        <div className="flex gap-1">
          {MODULES.map((x) => (
            <Link
              key={x.id}
              to={`/modul/${x.id}${tab === 'lektionen' ? '' : `/${tab}`}`}
              aria-current={x.id === m.id ? 'page' : undefined}
              title={`Modul ${x.id}: ${x.title}`}
              className={`num flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-medium transition-colors duration-150 ease-out ${x.id === m.id ? 'bg-ink text-white' : 'text-ink/60 hover:bg-ink/6'}`}
            >
              {x.id}
            </Link>
          ))}
        </div>
      </div>

      <section className={`mt-3 rounded-2xl p-6 sm:p-9 ${PASTEL_BG[m.color]}`}>
        <p className="eyebrow-sm text-ink/60">Modul {m.id}</p>
        <h1 className="display mt-3">{m.title}</h1>
        <p className="mt-4 max-w-2xl text-[15px] leading-[1.4] text-ink/70">{m.summary}</p>
        <div className="mt-5">
          <SourceTags tags={m.sources} context={m.context} />
        </div>
        <ul className="mt-7 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {m.goals.map((g) => (
            <li key={g} className="glass p-3.5 text-[13px] leading-snug text-ink/80">
              {g}
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-9 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Bereich"
          value={tab}
          options={[
            { value: 'lektionen', label: `Lektionen · ${m.lessons.length}`, to: base },
            { value: 'drills', label: `Drills · ${m.drills.length}`, to: `${base}/drills` },
            { value: 'boss', label: 'Boss-Test', to: `${base}/boss` },
          ]}
        />
        <p className="muted text-[13px]">
          {tab === 'lektionen' && 'Erst die Frage, dann die Erklärung. Jede Lektion dauert höchstens 7 Minuten.'}
          {tab === 'drills' && 'Ein Drill hat meist 10 Aufgaben; die Schwierigkeit passt sich an.'}
          {tab === 'boss' && 'Optionaler Test, nichts ist gesperrt.'}
        </p>
      </div>

      {tab === 'lektionen' && (
        <ul className="mt-4 flex flex-col gap-1">
          {m.lessons.map((l, i) => (
            <Row
              key={l.id}
              to={`/lektion/${l.id}`}
              tile={m.color}
              icon={<span className="num text-[15px] font-medium">{i + 1}</span>}
              title={l.title}
              text={`${l.minutes} Min · ${l.cards.length} Karten`}
              tags={
                <>
                  {l.optional && <Tag dot="amber">Bonus</Tag>}
                  <SourceTags tags={lessonSources(l)} />
                </>
              }
            />
          ))}
          {m.lessons.length === 0 && <li className="muted py-10 text-center">Für dieses Modul gibt es noch keine Lektionen.</li>}
        </ul>
      )}

      {tab === 'drills' && (
        <>
          <ul className="mt-4 flex flex-col gap-1">
            {m.drills.map((d) => (
              <Row
                key={d.id}
                onClick={() => start(drillSession(d, 'accuracy', `${base}/drills`))}
                tile={m.color}
                icon={<Icon name="target" />}
                title={d.title}
                text={d.goal}
                tags={
                  <>
                    {d.advanced && <Tag dot="orange">Advanced</Tag>}
                    <ContextBadge context={d.context} />
                    <SourceTags tags={d.sources} />
                  </>
                }
                action={
                  <button
                    type="button"
                    className="btn btn-quiet h-8 px-2.5"
                    title={d.speedTargetMs ? `Speed-Modus: Ziel unter ${d.speedTargetMs / 1000} s pro Aufgabe` : 'Speed-Modus: ohne Confidence-Klick, auf Zeit'}
                    onClick={() => start(drillSession(d, 'speed', `${base}/drills`))}
                  >
                    <Icon name="bolt" size={15} /> Speed
                  </button>
                }
              />
            ))}
            {m.drills.length === 0 && <li className="muted py-10 text-center">Für dieses Modul gibt es noch keine Drills.</li>}
          </ul>
          {m.drills.length > 0 && (
            <>
              <h2 className="eyebrow-sm muted mt-8 px-3">Gemischt wiederholen</h2>
              <ul className="mt-2 flex flex-col gap-1">
                <Row
                  onClick={() => start(mixedSession(MODULES, m.id))}
                  tile={m.color}
                  icon={<Icon name="repeat" />}
                  title={m.id === 1 ? 'Gemischter Drill: Modul 1' : `Gemischter Drill: Module 1 bis ${m.id}`}
                  text={`${MIXED_LENGTH} Aufgaben quer durch ${m.id === 1 ? 'alle Drills dieses Moduls' : 'dieses und alle vorherigen Module'}`}
                />
              </ul>
            </>
          )}
          {m.tools && m.tools.length > 0 && (
            <>
              <h2 className="eyebrow-sm muted mt-8 px-3">Werkzeuge</h2>
              <ul className="mt-2 flex flex-col gap-1">
                {m.tools.map((t) => (
                  <Row key={t.route} to={t.route} tile={m.color} icon={<Icon name="spark" />} title={t.title} text={t.description} />
                ))}
              </ul>
            </>
          )}
        </>
      )}

      {tab === 'boss' && (
        <section className="cta-bar mt-4 flex flex-wrap items-center justify-between gap-6 p-7 sm:p-9">
          <div className="max-w-xl">
            <p className="eyebrow-sm text-white/60">Boss-Test · Modul {m.id}</p>
            <h2 className="headline mt-3">
              {BOSS_ITEMS} Aufgaben auf höchster Stufe. Ab {Math.round(BOSS_PASS * 100)} % bestanden.
            </h2>
            <p className="mt-3 text-[15px] leading-[1.4] text-white/60">
              Quer durch alle Drills dieses Moduls, mit Zeitlimit und ohne Feedback zwischendurch. Die Auswertung mit allen Erklärungen
              kommt am Ende. Gespeichert wird nichts.
            </p>
          </div>
          <button type="button" className="btn btn-on-dark btn-lg" disabled={testDrills.length === 0} onClick={() => start(bossSession(m))}>
            <Icon name="trophy" size={17} /> Boss-Test starten
          </button>
        </section>
      )}
    </>
  )
}
