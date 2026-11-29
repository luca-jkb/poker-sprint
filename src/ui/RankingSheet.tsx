import { useState } from 'react'
import { RANKING_LADDER } from '../content/rankings'
import { CardRow } from './cards'
import { useKey } from './hooks'

/**
 * Spickzettel: die Handrankings als Bild, jederzeit aufklappbar (Taste H).
 * Gedacht fürs Üben: In Boss-Test und Prüfung wird er nicht angeboten.
 */
export function RankingSheet() {
  const [open, setOpen] = useState(false)
  useKey((key) => {
    if (key === 'h') setOpen((x) => !x)
    else if (key === 'Escape') setOpen(false)
  })
  return (
    <span className="sm:relative">
      <button
        type="button"
        className="chip h-8"
        aria-pressed={open}
        aria-expanded={open}
        onClick={(e) => {
          // Fokus abgeben, damit Enter weiter zur nächsten Aufgabe führt.
          e.currentTarget.blur()
          setOpen(!open)
        }}
      >
        Handrankings <span className={`kbd hidden sm:inline-flex ${open ? 'bg-white/16! text-white!' : ''}`}>H</span>
      </button>
      {open && (
        // Handy: fest am oberen Rand über die ganze Breite. Desktop: unter dem Knopf.
        <div
          className="rise fixed inset-x-5 top-4 z-50 rounded-2xl bg-white p-4 shadow-elevated sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:z-30 sm:mt-2 sm:w-[330px]"
          role="dialog"
          aria-label="Handrankings von stark nach schwach"
          onClick={() => setOpen(false)}
        >
          <div className="eyebrow-sm muted mb-3">Von stark nach schwach</div>
          <ol className="flex flex-col gap-2">
            {RANKING_LADDER.map((g, i) => (
              <li key={g.label} className="flex items-center justify-between gap-3">
                <span className="text-[13px] leading-tight">
                  <span className="num muted mr-1.5">{i + 1}</span>
                  {g.label}
                  <span className="muted block pl-4 text-[11.5px]">{g.note}</span>
                </span>
                <CardRow cards={g.cards} size="xs" />
              </li>
            ))}
          </ol>
        </div>
      )}
    </span>
  )
}
