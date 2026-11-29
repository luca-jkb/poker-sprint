import { useState } from 'react'
import { positionsOf } from '../../engine/betting'
import type { Verdict } from '../../engine/coach'
import type { HudStats } from '../../engine/hud'
import { HERO, type PlayedHand, type TableConfig } from '../../engine/table'
import { verdictKey } from '../../store/sim'
import { useKey } from '../../ui/hooks'
import { Icon } from '../../ui/kit'
import { SimTable, VerdictCard } from './shared'
import { STREET_NAMES, actionText, resultLines, seatName } from './text'

/** Hand-Replay: Schritt für Schritt durch eine gespielte Hand, mit Coach-Kommentar zu jeder eigenen Entscheidung. */
export function Replay({ config, hand, hud, verdicts, compact, onClose }: {
  config: TableConfig
  hand: PlayedHand
  hud: readonly HudStats[]
  verdicts: Record<string, Verdict>
  compact: boolean
  onClose: () => void
}) {
  // k = Zahl der schon gezeigten Aktionen
  const [k, setK] = useState(0)
  const n = hand.steps.length
  const state = k < n ? hand.steps[k].before : hand.end
  const go = (to: number): void => setK(Math.max(0, Math.min(n, to)))
  const heroSteps = hand.steps.flatMap((st, i) => (st.before.toAct === HERO ? [i] : []))
  const nextOwn = heroSteps.find((i) => i + 1 > k)
  useKey((key) => {
    if (key === 'ArrowRight' || key === 'Enter') go(k + 1)
    else if (key === 'ArrowLeft') go(k - 1)
    else if (key === 'Escape') onClose()
  })

  const last = k > 0 ? hand.steps[k - 1] : null
  const seat = last ? last.before.toAct : -1
  const record = last ? state.history[state.history.length - 1] : null
  const verdict = last && seat === HERO ? verdicts[verdictKey(hand.no, k - 1)] : undefined
  const mode = config.mode

  return (
    <div className="rise">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className="btn btn-ghost -ml-3" onClick={onClose}>
          <Icon name="back" size={16} /> Zurück
        </button>
        <p className="eyebrow-sm muted">
          Replay · Hand {hand.no} · {STREET_NAMES[state.street]} · Schritt {k} von {n}
        </p>
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="card-white px-2 py-8 sm:px-4">
          <SimTable config={config} state={state} hud={hud} reveal open compact={compact} />
        </div>
        <aside className="flex flex-col gap-3">
          <div className="card p-4">
            <h2 className="eyebrow-sm muted">Kommentar</h2>
            <p className="lead mt-2">
              {last && record
                ? `${seatName(seat)} (${positionsOf(last.before)[seat]}): ${actionText(record, state, mode)}.`
                : 'Die Karten sind verteilt, die Blinds gesetzt. Im Replay liegen alle Hände offen.'}
            </p>
            {k === n && resultLines(hand.end, mode).map((line) => <p key={line} className="mt-1.5 text-[15px]">{line}</p>)}
            {last && seat === HERO && !verdict && <p className="muted mt-2 text-[13px]">Der Coach rechnet noch …</p>}
          </div>
          {verdict && <VerdictCard verdict={verdict} title="Deine Entscheidung" />}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={() => go(k - 1)} disabled={k === 0}>
              <Icon name="back" size={15} /> Zurück <span className="kbd">←</span>
            </button>
            <button type="button" className="btn btn-primary" onClick={() => go(k + 1)} disabled={k === n}>
              Weiter <span className="kbd">→</span>
            </button>
            {nextOwn !== undefined && (
              <button type="button" className="btn btn-quiet" onClick={() => go(nextOwn + 1)}>
                Zu meiner nächsten Entscheidung
              </button>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
