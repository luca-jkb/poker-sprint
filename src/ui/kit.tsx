import type { CSSProperties, ReactNode } from 'react'
import type { Pastel } from '../content/types'
import { Link } from './router'

/** Bausteine des Design-Systems: Icons, Tag, Segmented Control, Listen-Zeile. */

const ICONS = {
  book: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H16v12H6.5A2.5 2.5 0 0 0 4 17.5v-12ZM4 17.5A2.5 2.5 0 0 0 6.5 20H16v-5',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-4a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0-4a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
  bolt: 'M13 3 5 13h6l-1 8 8-10h-6l1-8Z',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0V4Zm0 2H5a3 3 0 0 0 3 4m8-4h3a3 3 0 0 1-3 4m-4 3v4m-3 3h6',
  cards: 'M4 8.5 12.5 6l3 11L7 19.5l-3-11ZM13 6h6v11h-3',
  chart: 'M4 19V5m0 14h16M8 15l3-4 3 2 4-6',
  calc: 'M6 3h12v18H6V3Zm3 4h6M9 11h.01M12 11h.01M15 11h.01M9 14h.01M12 14h.01M15 14h.01M9 17h.01M12 17h3',
  swords: 'm5 4 9 9m-3 3 3-3m-9 7 3-3m9-13-9 9m3 3-3-3m9 7-3-3',
  arrowUpRight: 'M7 17 17 7m-8 0h8v8',
  chevron: 'm9 6 6 6-6 6',
  back: 'm15 6-6 6 6 6',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'm5 12 5 5 9-10',
  repeat: 'M4 12a8 8 0 0 1 14-5l2 2m0-5v5h-5m5 3a8 8 0 0 1-14 5l-2-2m0 5v-5h5',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-14v5l3 2',
  spark: 'M12 3v5m0 8v5M3 12h5m8 0h5M6 6l3 3m6 6 3 3M6 18l3-3m6-6 3-3',
} as const
export type IconName = keyof typeof ICONS

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <path d={ICONS[name]} />
    </svg>
  )
}

/** Tailwind-Klassen der Pastellflächen (ausgeschrieben, damit sie im Build landen). */
export const PASTEL_BG: Record<Pastel, string> = {
  lavender: 'bg-lavender',
  pink: 'bg-pink',
  mint: 'bg-mint',
  yellow: 'bg-yellow',
  rose: 'bg-rose',
}

export const ACCENT = {
  purple: '#b180ff',
  blue: '#328efa',
  green: '#47d096',
  cyan: '#00ced5',
  orange: '#e16540',
  amber: '#fbc768',
  ink: '#111111',
} as const
export type Accent = keyof typeof ACCENT

/** Tag: weiß, Versalien, farbiger Rauten-Punkt. Mit `href` als Link. */
export function Tag({ children, dot = 'ink', href, title }: { children: ReactNode; dot?: Accent; href?: string; title?: string }) {
  const style = { '--dot': ACCENT[dot] } as CSSProperties
  const inner = (
    <>
      <span className="dot" />
      {children}
    </>
  )
  return href ? (
    <a className="tag" style={style} href={href} target="_blank" rel="noreferrer" title={title}>
      {inner}
    </a>
  ) : (
    <span className="tag" style={style} title={title}>
      {inner}
    </span>
  )
}

export interface Segment<T extends string> {
  value: T
  label: ReactNode
  /** Als Link (Hash-Route) statt als Button. */
  to?: string
}

/** Segmented Control: weiß, aktives Segment schwarz mit weißer Schrift. */
export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T
  options: Segment<T>[]
  onChange?: (v: T) => void
  label: string
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) =>
        o.to ? (
          <Link key={o.value} to={o.to} aria-current={o.value === value ? 'page' : undefined}>
            {o.label}
          </Link>
        ) : (
          <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange?.(o.value)}>
            {o.label}
          </button>
        ),
      )}
    </div>
  )
}

/**
 * Listen-Zeile: Icon-Kachel, Titel, Tags, „Starten ›“. Beim Hover weiße Karte mit Schatten.
 * Die ganze Zeile ist klickbar; Tags und Zusatz-Aktionen liegen darüber und bleiben eigene Ziele.
 */
export function Row({ icon, tile, title, text, tags, action, to, onClick }: {
  /** Inhalt der Icon-Kachel: ein Icon oder z. B. eine Nummer. */
  icon: ReactNode
  /** Farbe der Icon-Kachel. */
  tile: Pastel
  title: string
  text?: string
  tags?: ReactNode
  /** Zusätzliche Aktionen rechts (neben „Starten ›“). */
  action?: ReactNode
  to?: string
  onClick?: () => void
}) {
  const cover = 'absolute inset-0 cursor-pointer rounded-[14px]'
  return (
    <li className="row relative">
      {to ? (
        <Link to={to} className={cover} aria-label={`${title} starten`} />
      ) : (
        <button type="button" onClick={onClick} className={cover} aria-label={`${title} starten`} />
      )}
      <span className={`icon-tile ${PASTEL_BG[tile]}`}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="card-title block truncate text-[17px]">{title}</span>
        {text && <span className="muted mt-0.5 block truncate">{text}</span>}
      </span>
      {tags && <span className="relative z-10 hidden flex-wrap justify-end gap-1.5 md:flex">{tags}</span>}
      {action && <span className="relative z-10 flex">{action}</span>}
      <span className="flex items-center gap-0.5 text-[13px] font-medium whitespace-nowrap" aria-hidden="true">
        Starten <Icon name="chevron" size={16} />
      </span>
    </li>
  )
}

/** Kennzahl-Kachel aus Glas (auf Pastell- oder Verlaufsflächen). */
export function GlassStat({ value, label, to }: { value: ReactNode; label: string; to?: string }) {
  const body = (
    <>
      <span className="num block text-[28px] leading-none tracking-[-0.04em]">{value}</span>
      <span className="mt-6 block text-[13px] text-ink/60">{label}</span>
    </>
  )
  const cls = 'glass relative z-10 block flex-1 p-3 transition-colors duration-150 ease-out'
  return to ? (
    <Link to={to} className={`${cls} hover:bg-white/85`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}
