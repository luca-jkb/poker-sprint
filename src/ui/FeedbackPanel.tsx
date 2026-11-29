import type { ReactNode } from 'react'
import { bigBlinds, lossUsd } from '../content/format'
import type { Grade, Item, Rating } from '../content/types'
import { SceneView } from './SceneView'
import { Rich, SourceNote, SourceTags } from './text'

/** Ampel: Grün / Gelb / Rot, jeweils auf Pastell-Hintergrund. */
export const TONE: Record<Rating, { bg: string; dot: string; label: string }> = {
  green: { bg: 'bg-mint/45', dot: 'bg-green', label: 'Richtig' },
  yellow: { bg: 'bg-yellow/70', dot: 'bg-amber', label: 'Knapp daneben' },
  red: { bg: 'bg-rose', dot: 'bg-orange', label: 'Falsch' },
}

/**
 * Sofortiges Feedback im Coach-Ton: richtig/falsch, Lösung, 1 bis 3 Sätze mit Zahlen,
 * Fehler in Dollar, im Turnier in Big Blinds (wo berechenbar), Faustregel-Check und Quellen-Tag.
 */
export function FeedbackPanel({ item, grade, meta }: {
  item: Item
  grade: Grade
  /** Zusätzliche Hinweise in der Kopfzeile (Antwortzeit, Wiederholung …). */
  meta?: ReactNode
}) {
  const tone = TONE[grade.rating]
  const rc = grade.ruleCheck
  return (
    <div className={`rise rounded-2xl p-5 sm:p-6 ${tone.bg}`} role="status" aria-live="polite">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="eyebrow-sm inline-flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-full ${tone.dot}`} />
          {tone.label}
        </span>
        {grade.evLossBb !== undefined && grade.evLossBb > 0.005 && (
          <span className="num rounded-md bg-white/70 px-1.5 py-0.5 text-[12px] font-medium">{item.context === 'tournament' ? `−${bigBlinds(grade.evLossBb)}` : lossUsd(grade.evLossBb)}</span>
        )}
        {grade.leak && <span className="rounded-md bg-white/70 px-1.5 py-0.5 text-[12px] font-medium">Typischer Fehler: {grade.leak}</span>}
        {meta}
        <span className="ml-auto">
          <SourceTags tags={item.sources} context={item.context} />
        </span>
      </div>
      <p className="lead mt-3">
        <span className="font-medium">{grade.headline}</span> <Rich text={grade.explanation} />
      </p>

      {rc && (
        <div className="glass mt-4 p-3.5">
          <div className="eyebrow-sm muted mb-1.5">Faustregel-Check</div>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-[14px]">
            <span>
              {rc.rule}: <span className="num font-medium">{rc.ruleValue}</span>
            </span>
            <span>
              Exakt: <span className="num font-medium">{rc.exactValue}</span>
            </span>
            {rc.flips !== undefined && (
              <span className="font-medium">{rc.flips ? 'Die Entscheidung kippt: hier exakt rechnen.' : 'Die Entscheidung kippt nicht.'}</span>
            )}
          </div>
          {rc.note && <p className="muted mt-1.5 text-[13px]">{rc.note}</p>}
        </div>
      )}

      {grade.reveal && (
        <div className="glass mt-4 p-4">
          <SceneView scene={grade.reveal} size="md" />
        </div>
      )}

      <div className="mt-4">
        <SourceNote tags={item.sources} />
      </div>
    </div>
  )
}
