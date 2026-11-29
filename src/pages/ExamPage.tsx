import { num } from '../content/format'
import { ALL_DRILLS, DEFAULT_TEST_TIME_MS, MODULES } from '../content/registry'
import { EXAM_ITEMS, EXAM_WEIGHTS, allocate, examSession } from '../learn/session'
import { useSession } from '../store/session'
import { Icon, PASTEL_BG } from '../ui/kit'

/** Prüfung: optionaler gemischter Test aus allen Modulen. Das Ergebnis steht nur in der Zusammenfassung. */
export function ExamPage() {
  const start = useSession((s) => s.start)
  const perModule = allocate(EXAM_ITEMS, EXAM_WEIGHTS)
  const limits = ALL_DRILLS.filter((d) => d.inTests !== false).map((d) => (d.testTimeMs ?? DEFAULT_TEST_TIME_MS) / 1000)
  return (
    <div className="mx-auto max-w-3xl">
      <section className="pt-12 pb-9 text-center sm:pt-16">
        <p className="eyebrow">Prüfung</p>
        <h1 className="display mt-4 text-balance">{EXAM_ITEMS} Aufgaben quer durch alle Module.</h1>
        <p className="muted mx-auto mt-5 max-w-xl text-[15px] leading-[1.4]">
          Ein gemischter Test ohne Hilfe: Zeitlimit pro Aufgabe, kein Feedback zwischendurch. Die Auswertung mit allen Erklärungen kommt am
          Ende. Gespeichert wird nichts.
        </p>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="eyebrow-sm muted">So verteilen sich die Aufgaben</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {MODULES.map((m) => (
            <li key={m.id} className="flex items-center gap-3 rounded-xl bg-white p-2.5 shadow-std">
              <span className={`icon-tile num h-10 w-10 text-[15px] font-medium ${PASTEL_BG[m.color]}`}>{perModule[m.id]}</span>
              <span className="min-w-0">
                <span className="block truncate text-[15px]">{m.title}</span>
                <span className="muted block text-[13px]">Modul {m.id}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="muted mt-4 text-[13px] leading-snug">
          Die Gewichtung folgt dem Umfang der Module. Alle drei Schwierigkeitsstufen kommen vor; das Zeitlimit hängt von der Aufgabe ab:
          von {num(Math.min(...limits))} Sekunden für schnelle Entscheidungen bis {num(Math.max(...limits) / 60, 1)} Minuten für eine gemalte Range.
        </p>
      </section>

      <section className="cta-bar mt-3 flex flex-wrap items-center justify-between gap-6 p-7 sm:p-9">
        <div className="max-w-md">
          <h2 className="headline">Bereit?</h2>
          <p className="mt-2.5 text-[15px] leading-[1.4] text-white/60">Du kannst jederzeit beenden. Danach siehst du Trefferquote, schwächste Konzepte und jeden Fehler mit Erklärung.</p>
        </div>
        <button type="button" className="btn btn-on-dark btn-lg" onClick={() => start(examSession(ALL_DRILLS))}>
          <Icon name="trophy" size={17} /> Prüfung starten
        </button>
      </section>
    </div>
  )
}
