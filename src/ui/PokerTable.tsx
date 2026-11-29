import type { ReactNode } from 'react'
import type { Card } from '../engine/cards'
import { CardRow } from './cards'

export interface TableSeat {
  /** Positions-Label, z. B. "BTN". */
  label: string
  name?: string
  /** Zeile unter dem Namen (Stack, M, Aktion). */
  info?: string
  /** Aktions-Chip neben dem Sitz, z. B. "Raise 2,5". */
  action?: string
  cards?: (Card | null)[]
  hero?: boolean
  folded?: boolean
  active?: boolean
  dealer?: boolean
  /** Zusatzzeile, z. B. HUD. */
  extra?: ReactNode
  empty?: boolean
}

// Sitzpositionen auf dem Oval (Prozent): Sitz 0 unten in der Mitte, dann im Uhrzeigersinn.
const LAYOUT: [number, number][] = [[50, 90], [11, 70], [11, 26], [50, 8], [89, 26], [89, 70]]
// Hochformat fürs Handy: die Seiten-Sitze rücken nach innen, damit nichts über den Rand ragt.
const LAYOUT_TALL: [number, number][] = [[50, 91], [17, 68], [17, 27], [50, 7], [83, 27], [83, 68]]

/**
 * 6-max-Tisch: Oval mit Lavender-Mint-Verlauf, Sitze als Glas-Kacheln.
 * `seats` beginnt mit dem Sitz unten in der Mitte (Hero) und läuft im Uhrzeigersinn.
 */
export function PokerTable({ seats, board, center, compact = false, tall = false }: {
  seats: TableSeat[]
  board?: readonly Card[]
  center?: ReactNode
  compact?: boolean
  /** Hochformat (Simulator auf dem Handy): mehr Platz zwischen den Sitzen. */
  tall?: boolean
}) {
  return (
    <div className={`relative mx-auto w-full ${compact ? 'max-w-md' : 'max-w-3xl'}`} style={{ aspectRatio: tall ? '1 / 1.12' : compact ? '16 / 10' : '16 / 9.5' }}>
      <div className="absolute inset-[12%_9%] rounded-[999px] shadow-std" style={{ background: 'var(--gradient-table)' }}>
        <div className="absolute inset-2 rounded-[999px] border border-white/60" />
      </div>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
        {board && board.length > 0 && <CardRow cards={board} size={compact ? 'sm' : 'md'} />}
        {center && <div className="text-center text-[13px] text-ink/70">{center}</div>}
      </div>
      {seats.map((s, i) => {
        if (s.empty) return null
        const [x, y] = (tall ? LAYOUT_TALL : LAYOUT)[i]
        return (
          <div key={i} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%` }}>
            <div className={`flex w-max flex-col items-center gap-1 transition-opacity duration-200 ease-out ${s.folded ? 'opacity-40' : ''}`}>
              {s.cards && <CardRow cards={s.cards} size={compact ? 'xs' : s.hero ? 'md' : 'sm'} />}
              <div
                className={`relative min-w-[68px] rounded-[10px] px-2.5 py-1.5 text-center leading-tight shadow-std backdrop-blur-sm transition-shadow duration-200 ease-out ${
                  s.hero ? 'bg-white' : 'bg-white/60'
                }`}
                style={s.active ? { boxShadow: '0 0 0 2px #111111, var(--shadow-std)' } : undefined}
              >
                {s.dealer && (
                  <span className="absolute -top-2 -right-2 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-ink text-[9px] font-medium text-white" title="Dealer-Button">
                    D
                  </span>
                )}
                <div className="text-[11px] font-medium tracking-wide">
                  {s.label}
                  {s.name ? <span className="font-normal text-ink/60"> · {s.name}</span> : null}
                </div>
                {s.info && <div className="num text-[11px] text-ink/60">{s.info}</div>}
                {s.extra}
              </div>
              {s.action && <div className="rounded-full bg-ink px-2 py-[3px] text-[10.5px] font-medium whitespace-nowrap text-white">{s.action}</div>}
            </div>
          </div>
        )
      })}
    </div>
  )
}
