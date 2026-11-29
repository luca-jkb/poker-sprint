import type { ReactNode } from 'react'
import { bigBlinds, lossUsd } from '../../content/format'
import { type HandState, positionsOf, potTotal } from '../../engine/betting'
import { BOT_PROFILES } from '../../engine/bots'
import type { Verdict } from '../../engine/coach'
import type { HudStats } from '../../engine/hud'
import { HERO, type TableConfig, typeOfSeat } from '../../engine/table'
import type { Rating } from '../../engine/tags'
import { PokerTable, type TableSeat } from '../../ui/PokerTable'
import { Rich, SourceNote, SourceTags } from '../../ui/text'
import { COACH_TONE, actionText, amount, seatName, statText } from './text'

interface SimTableProps {
  config: TableConfig
  state: HandState
  hud: readonly HudStats[]
  /** Bot-Typen an den Sitzen zeigen. */
  reveal: boolean
  /** Alle Karten offen zeigen (Replay). */
  open?: boolean
  compact?: boolean
  center?: ReactNode
}

/** Der Tisch zu einem beliebigen Zustand einer Hand, live und im Replay. */
export function SimTable({ config, state: s, hud, reveal, open = false, compact, center }: SimTableProps) {
  const mode = config.mode
  const positions = positionsOf(s)
  const over = s.toAct < 0
  const showdown = over && s.result?.showdown === true
  const seats: TableSeat[] = positions.map((pos, seat) => {
    if (pos === null) return { label: '', empty: true }
    const type = typeOfSeat(config, seat)
    const last = [...s.history].reverse().find((a) => a.seat === seat && (a.street === s.street || a.type === 'fold'))
    const won = s.result?.won[seat] ?? 0
    const shown = seat === HERO || open || (showdown && !s.folded[seat])
    const h = hud[seat]
    return {
      label: pos,
      name: seatName(seat),
      hero: seat === HERO,
      info: amount(s.stacks[seat], s.bb, mode),
      action: over ? (won > 0 ? `+${amount(won, s.bb, mode)}` : s.folded[seat] ? 'Fold' : undefined) : last ? actionText(last, s, mode) : undefined,
      cards: s.folded[seat] && !open ? undefined : shown ? [...s.hole[seat]!] : [null, null],
      folded: s.folded[seat],
      active: s.toAct === seat,
      dealer: s.button === seat,
      extra: (
        <div className="num text-[10.5px] leading-tight text-ink/60" title="VPIP / Raise First In (Hände in dieser Session)">
          {reveal && type ? <div className="font-medium text-ink">{BOT_PROFILES[type].name}</div> : null}
          {compact ? `${statText(h.vpip).replace(' %', '')}/${statText(h.rfi).replace(' %', '')} · ${h.hands} H` : `${statText(h.vpip)} / ${statText(h.rfi)} · ${h.hands} H`}
        </div>
      ),
    }
  })
  return (
    <PokerTable
      seats={seats}
      board={s.board}
      compact={compact}
      tall={compact}
      center={
        center ?? (
          <span className="num rounded-full bg-white/70 px-2.5 py-1 text-[12px] font-medium text-ink">Pot {amount(potTotal(s), s.bb, mode)}</span>
        )
      }
    />
  )
}

export function RatingDot({ rating }: { rating: Rating | null }) {
  return <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${rating ? COACH_TONE[rating].dot : 'bg-ink/15'}`} title={rating ? COACH_TONE[rating].label : 'wird berechnet'} />
}

/** Coach-Urteil: Ampel, Empfehlung, Begründung, Quelle. */
export function VerdictCard({ verdict, title }: { verdict: Verdict; title?: string }) {
  const tone = COACH_TONE[verdict.rating]
  return (
    <div className={`rise rounded-2xl p-4 sm:p-5 ${tone.bg}`} role="status" aria-live="polite">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="eyebrow-sm inline-flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-full ${tone.dot}`} />
          {tone.label}
        </span>
        {verdict.evLossBb !== undefined && verdict.evLossBb > 0.05 && (
          <span className="num rounded-md bg-white/70 px-1.5 py-0.5 text-[12px] font-medium">{verdict.context === 'tournament' ? `−${bigBlinds(verdict.evLossBb)}` : lossUsd(verdict.evLossBb)}</span>
        )}
        <span className="ml-auto">
          <SourceTags tags={verdict.sources} context={verdict.context} />
        </span>
      </div>
      {title && <p className="muted mt-3 text-[13px]">{title}</p>}
      <p className={`lead ${title ? 'mt-1' : 'mt-3'}`}>
        <span className="font-medium">{verdict.best}.</span> <Rich text={verdict.reason} />
      </p>
      <div className="mt-3">
        <SourceNote tags={verdict.sources} />
      </div>
    </div>
  )
}
