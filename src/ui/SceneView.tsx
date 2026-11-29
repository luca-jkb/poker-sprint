import type { Scene } from '../content/types'
import type { Position } from '../engine/betting'
import { PokerTable, type TableSeat } from './PokerTable'
import { RangeGrid, RangeStats } from './RangeGrid'
import { CardRow } from './cards'

/** Sitzreihenfolge im Uhrzeigersinn. */
const RING: Position[] = ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO']

function Legend({ color, ring, children }: { color: string; ring?: boolean; children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-2.5 w-2.5 rounded-[3px] ${color} ${ring ? 'ring-2 ring-amber ring-inset' : ''}`} />
      {children}
    </span>
  )
}

/** Zeigt einen Spot: Mini-Tisch, Hände, Board, Karten-Gruppen, Kennzahlen, Range. `size` = Größe der Karten. */
export function SceneView({ scene, size = 'lg' }: { scene: Scene; size?: 'md' | 'lg' }) {
  const heroPos = scene.seats?.find((s) => s.hero)?.pos ?? 'BTN'
  const start = RING.indexOf(heroPos)
  const tableSeats: TableSeat[] | null = scene.seats
    ? RING.map((_, i) => {
        const pos = RING[(start + i) % 6]
        const seat = scene.seats!.find((s) => s.pos === pos)
        if (!seat) return { label: pos, empty: true }
        return {
          label: seat.label ?? pos,
          name: seat.hero && !seat.label ? 'Du' : undefined,
          hero: seat.hero,
          folded: seat.folded,
          action: seat.action,
          info: seat.info,
          dealer: pos === 'BTN',
        }
      })
    : null
  // Ohne eigene Hände liegt das Board in der Tischmitte, sonst neben den Händen.
  const boardOnTable = tableSeats !== null && !scene.hands

  return (
    <div className="flex flex-col items-center gap-5">
      {tableSeats && (
        <PokerTable
          seats={tableSeats}
          compact
          board={boardOnTable ? scene.board : undefined}
          center={scene.center && <span className="num rounded-full bg-white/70 px-2.5 py-1 text-[12px] font-medium text-ink">{scene.center}</span>}
        />
      )}
      {(scene.hands || (scene.board && !boardOnTable)) && (
        <div className="flex flex-wrap items-end justify-center gap-x-8 gap-y-4">
          {scene.hands?.map((h, i) => (
            <div key={i} className="flex flex-col items-center gap-2">
              <span className="eyebrow-sm muted">{h.label}</span>
              <CardRow cards={h.cards} size={size} glow={scene.glow} />
              {h.note && <span className="text-[13px] leading-tight">{h.note}</span>}
            </div>
          ))}
          {scene.board && (
            <div className="flex flex-col items-center gap-2">
              <span className="eyebrow-sm muted">Board</span>
              <CardRow cards={scene.board} size={size} glow={scene.glow} />
            </div>
          )}
        </div>
      )}
      {scene.groups && scene.groups.length > 0 && (
        <ul className="flex w-full max-w-md flex-col gap-2.5">
          {scene.groups.map((g) => (
            <li key={g.label} className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-4">
              <span className="text-[14px] leading-tight sm:w-[148px] sm:flex-none">
                {g.label}
                {g.note && <span className="muted block text-[12px]">{g.note}</span>}
              </span>
              {g.pairs ? (
                <span className="flex flex-wrap gap-x-2.5 gap-y-2">
                  {Array.from({ length: Math.floor(g.cards.length / 2) }, (_, i) => {
                    const crossed = g.crossed?.includes(i) ?? false
                    return (
                      <span key={i} className="relative inline-flex" title={crossed ? 'nicht mehr möglich' : undefined}>
                        <span className={`inline-flex ${crossed ? 'opacity-35' : ''}`}>
                          <CardRow cards={g.cards.slice(2 * i, 2 * i + 2)} size="xs" tight />
                        </span>
                        {crossed && <span className="pointer-events-none absolute -inset-x-0.5 top-1/2 h-0.5 -rotate-[24deg] rounded-full bg-orange" />}
                      </span>
                    )
                  })}
                </span>
              ) : (
                <CardRow cards={g.cards} size="sm" wrap />
              )}
            </li>
          ))}
        </ul>
      )}
      {scene.facts && scene.facts.length > 0 && (
        <dl className="flex flex-wrap justify-center gap-2">
          {scene.facts.map(([k, v]) => (
            <div key={k} className="min-w-[84px] rounded-xl bg-ink/4 px-3 py-2 text-center">
              <dt className="eyebrow-sm muted">{k}</dt>
              <dd className="num mt-1 text-[17px] leading-none tracking-[-0.02em]">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {scene.grid && (
        <div className="w-full max-w-md">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <span className="eyebrow-sm">{scene.grid.title}</span>
            {!scene.grid.hideStats && <RangeStats range={[...scene.grid.classes, ...(scene.grid.call ?? [])]} />}
          </div>
          <RangeGrid
            selected={new Set(scene.grid.classes)}
            call={scene.grid.call ? new Set(scene.grid.call) : undefined}
            compare={scene.grid.compare ? new Set(scene.grid.compare) : undefined}
            size="sm"
          />
          <p className="muted mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
            {scene.grid.compare ? (
              <>
                <Legend color="bg-green">richtig</Legend>
                <Legend color="bg-white" ring>
                  fehlt
                </Legend>
                <Legend color="bg-orange">zu viel</Legend>
              </>
            ) : (
              <>
                <Legend color="bg-purple">Raise</Legend>
                {scene.grid.call && <Legend color="bg-blue">Call</Legend>}
              </>
            )}
          </p>
        </div>
      )}
    </div>
  )
}
