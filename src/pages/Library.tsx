import type { CSSProperties, ReactNode } from 'react'
import { ALL_DRILLS, MODULES } from '../content/registry'
import { EXAM_ITEMS } from '../learn/session'
import { GlassStat, Icon, PASTEL_BG, Tag } from '../ui/kit'
import { Link } from '../ui/router'
import { SourceTags } from '../ui/text'

interface CardProps {
  to: string
  eyebrow: string
  title: string
  text: string
  tags: ReactNode
  stats: { value: ReactNode; label: string; to?: string }[]
  className?: string
  style?: CSSProperties
}

/** Modulkarte: Pastell-Fläche, ausgeschnittener Reiter oben rechts, zwei Glas-Kacheln für Kennzahlen. */
function LibraryCard({ to, eyebrow, title, text, tags, stats, className = '', style }: CardProps) {
  return (
    <article className={`module-card ${className}`} style={style}>
      <Link to={to} className="absolute inset-0 rounded-2xl" aria-label={`${title} öffnen`} />
      <div className="notch" aria-hidden="true">
        <span>
          <Icon name="arrowUpRight" size={18} />
        </span>
      </div>
      <p className="eyebrow-sm text-ink/60">{eyebrow}</p>
      <h2 className="card-title mt-2.5 pr-12 text-[22px]">{title}</h2>
      <p className="mt-2 pr-6 text-ink/70">{text}</p>
      <div className="relative z-10 mt-3.5 flex flex-wrap gap-1.5">{tags}</div>
      <div className="mt-auto flex gap-2 pt-5">
        {stats.map((s) => (
          <GlassStat key={s.label} {...s} />
        ))}
      </div>
    </article>
  )
}

/** Startseite: Modul-Bibliothek. Alles ist frei wählbar und sofort startbar. */
export function Library() {
  return (
    <>
      <section className="mx-auto max-w-3xl pt-14 pb-12 text-center sm:pt-20 sm:pb-16">
        <p className="eyebrow">Poker Sprint</p>
        <h1 className="display mt-4 text-balance">Poker lernen, frei wählbar. Jedes Modul, jederzeit.</h1>
        <p className="muted mx-auto mt-5 max-w-xl text-[15px] leading-[1.4]">
          No-Limit Hold&apos;em von den Handrankings bis zur Spieltheorie, destilliert aus dem MIT-Kurs 15.S50 und modernem Coach-Wissen.
          Erst die Frage, dann die Erklärung, sofort Feedback.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-2">
          <Link to="/training" className="btn btn-primary btn-lg">
            Freies Training
          </Link>
          <Link to="/simulator" className="btn btn-lg">
            Simulator starten
          </Link>
        </div>
      </section>

      <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Module">
        {MODULES.map((m) => (
          <LibraryCard
            key={m.id}
            to={`/modul/${m.id}`}
            className={PASTEL_BG[m.color]}
            eyebrow={`Modul ${m.id}`}
            title={m.title}
            text={m.summary}
            tags={<SourceTags tags={m.sources} context={m.context} />}
            stats={[
              { value: m.lessons.length, label: 'Lektionen', to: `/modul/${m.id}` },
              { value: m.drills.length, label: 'Drills', to: `/modul/${m.id}/drills` },
            ]}
          />
        ))}
        <LibraryCard
          to="/simulator"
          style={{ background: 'var(--gradient-cool)' }}
          eyebrow="Simulator"
          title="Hand-Simulator"
          text="Spiele volle 6-max-Hände gegen fünf Bots, mit HUD, Coach-Ampel und Leak-Review."
          tags={<SourceTags tags={['MIT L1', 'MIT L2', 'Coach']} context="cash" />}
          stats={[
            { value: '6-max', label: '100 $ Stack, Blinds 0,50 $/1 $' },
            { value: 5, label: 'Bot-Typen' },
          ]}
        />
        <LibraryCard
          to="/pruefung"
          style={{ background: 'var(--gradient-warm)' }}
          eyebrow="Prüfung"
          title="Gemischter Test"
          text="Aufgaben aus allen Modulen, ohne Hilfe, mit Zeitlimit und Auswertung am Ende."
          tags={<Tag dot="orange">Alle Module</Tag>}
          stats={[
            { value: EXAM_ITEMS, label: 'Aufgaben' },
            { value: ALL_DRILLS.length, label: 'Drills im Pool' },
          ]}
        />
      </section>

      <section className="cta-bar mt-14 flex flex-wrap items-center justify-between gap-6 p-7 sm:p-9">
        <div className="max-w-xl">
          <h2 className="headline">Lieber gemischt üben?</h2>
          <p className="mt-2.5 text-[15px] leading-[1.4] text-white/60">
            Wähle Module oder einzelne Konzepte, Schwierigkeit, Modus und Länge. Fehler kommen in derselben Session noch einmal dran.
          </p>
        </div>
        <Link to="/training" className="btn btn-on-dark btn-lg">
          Freies Training starten
        </Link>
      </section>
    </>
  )
}
