import { useRef } from 'react'
import { type HandClass, classAt, countCombos, isPair } from '../engine/ranges'

interface Props {
  /** Raise-Range (lila). Im Mal-Modus die gemalte Range. */
  selected: ReadonlySet<HandClass>
  /** Call-Range (blau), nur zur Anzeige. */
  call?: ReadonlySet<HandClass>
  /** Wenn gesetzt, ist das Grid malbar (Klicken und Ziehen). */
  onChange?: (next: Set<HandClass>) => void
  /** Vergleich: `selected` ist die Lösung, `compare` die gemalte Range. */
  compare?: ReadonlySet<HandClass>
  /** Hebt eine einzelne Hand hervor. */
  mark?: HandClass
  size?: 'sm' | 'md'
}

/**
 * 13×13-Range-Grid. Diagonale = Paare, darüber suited, darunter offsuit.
 * Farben: Raise lila, Call blau. Im Vergleich: grün = richtig, gelb umrandet = fehlt, orange = zu viel.
 */
export function RangeGrid({ selected, call, onChange, compare, mark, size = 'md' }: Props) {
  const painting = useRef<boolean | null>(null)
  const cell = size === 'sm' ? 'h-[22px] text-[9px]' : 'h-7 text-[10.5px] sm:h-8 sm:text-[11.5px]'

  const paint = (cls: HandClass, on: boolean): void => {
    if (!onChange || selected.has(cls) === on) return
    const next = new Set(selected)
    if (on) next.add(cls)
    else next.delete(cls)
    onChange(next)
  }

  const cells = []
  for (let row = 0; row < 13; row++) {
    for (let col = 0; col < 13; col++) {
      const cls = classAt(row, col)
      const inTarget = selected.has(cls)
      const inMine = compare?.has(cls) ?? false
      let color: string
      if (compare) {
        color = inTarget && inMine
          ? 'bg-green text-ink'
          : inTarget
            ? 'bg-white text-ink ring-2 ring-amber ring-inset'
            : inMine
              ? 'bg-orange text-white'
              : 'bg-ink/4 text-ink/30'
      } else if (inTarget) {
        color = 'bg-purple text-ink'
      } else if (call?.has(cls)) {
        color = 'bg-blue text-white'
      } else {
        color = isPair(cls) ? 'bg-ink/8 text-ink/55' : 'bg-white text-ink/40'
      }
      cells.push(
        <div
          key={cls}
          data-cls={cls}
          className={`${cell} ${color} flex items-center justify-center rounded-[4px] font-medium tracking-tight select-none ${onChange ? 'cursor-pointer' : ''} ${mark === cls ? 'outline-2 outline-offset-1 outline-ink' : ''}`}
          onPointerDown={(e) => {
            if (!onChange) return
            e.preventDefault()
            ;(e.target as HTMLElement).releasePointerCapture?.(e.pointerId)
            painting.current = !selected.has(cls)
            paint(cls, painting.current)
          }}
          onPointerEnter={() => {
            if (painting.current !== null) paint(cls, painting.current)
          }}
        >
          {cls}
        </div>,
      )
    }
  }

  return (
    <div
      className="grid touch-none gap-[2px] rounded-xl bg-ink/4 p-1.5"
      style={{ gridTemplateColumns: 'repeat(13, minmax(0, 1fr))' }}
      onPointerUp={() => (painting.current = null)}
      onPointerLeave={() => (painting.current = null)}
      onPointerMove={(e) => {
        // Touch: Finger wandert über Zellen, ohne pointerenter auszulösen.
        if (painting.current === null || e.pointerType === 'mouse') return
        const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null
        const cls = el?.dataset.cls
        if (cls) paint(cls, painting.current)
      }}
    >
      {cells}
    </div>
  )
}

/** Combos und Prozent einer Range als kurze Zeile. */
export function RangeStats({ range }: { range: Iterable<HandClass> }) {
  const combos = countCombos(range)
  return (
    <span className="num muted">
      {combos} Combos · {((combos / 1326) * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })} %
    </span>
  )
}
