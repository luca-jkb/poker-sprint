import { type Card, RANK_CHARS, SUIT_SYMBOLS, rankOf, suitOf } from '../engine/cards'

/** 4-Color-Deck des Design-Systems: ♣ grün, ♦ blau, ♥ orange, ♠ schwarz (Index = suit). */
export const SUIT_COLORS = ['#47d096', '#328efa', '#e16540', '#111111'] as const

const SIZES = { xs: 26, sm: 36, md: 48, lg: 64 } as const
export type CardSize = keyof typeof SIZES

/** SVG-Spielkarte: weiß, Radius 8. `null` = verdeckte Karte. */
export function PlayingCard({ card, size = 'md', dim = false, glow = false }: { card: Card | null; size?: CardSize; dim?: boolean; glow?: boolean }) {
  const w = SIZES[size]
  const h = Math.round(w * 1.4)
  const radius = Math.round((w / 48) * 8)
  const frame = { borderRadius: radius, opacity: dim ? 0.35 : 1 }
  if (card === null) {
    return (
      <svg width={w} height={h} viewBox="0 0 50 70" role="img" aria-label="verdeckte Karte" className="shrink-0 shadow-std" style={frame}>
        <rect width="50" height="70" fill="#272625" />
        <rect x="6" y="6" width="38" height="58" rx="4" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
        <path d="M25 27 33 35 25 43 17 35Z" fill="rgba(255,255,255,0.22)" />
      </svg>
    )
  }
  const rank = RANK_CHARS[rankOf(card)]
  const suit = suitOf(card)
  const color = SUIT_COLORS[suit]
  return (
    <svg
      width={w}
      height={h}
      viewBox="0 0 50 70"
      role="img"
      aria-label={`${rank}${SUIT_SYMBOLS[suit]}`}
      className="shrink-0 shadow-std"
      style={{ ...frame, boxShadow: glow ? '0 0 0 2px #111111, var(--shadow-elevated)' : undefined }}
    >
      <rect width="50" height="70" fill="#ffffff" />
      <text x="25" y="31" textAnchor="middle" fontSize="29" fontWeight="500" letterSpacing="-1.5" fill={color} fontFamily="'Inter Tight Variable', 'Inter Tight', system-ui, sans-serif">
        {rank === 'T' ? '10' : rank}
      </text>
      <text x="25" y="60" textAnchor="middle" fontSize="27" fill={color} fontFamily="'Apple Symbols', 'Segoe UI Symbol', 'Noto Sans Symbols2', sans-serif">
        {SUIT_SYMBOLS[suit]}
      </text>
    </svg>
  )
}

export function CardRow({ cards, size = 'md', glow, wrap = false, tight = false }: {
  cards: readonly (Card | null)[]
  size?: CardSize
  /** Hervorgehobene Karten; ist die Liste gesetzt, treten alle anderen Karten zurück. */
  glow?: readonly Card[]
  /** Lange Reihen (z. B. Outs) dürfen umbrechen. */
  wrap?: boolean
  /** Enger Abstand: zwei Karten, die als Combo zusammengehören. */
  tight?: boolean
}) {
  return (
    <span className={`inline-flex ${tight ? 'gap-0.5' : 'gap-1.5'} ${wrap ? 'flex-wrap' : ''}`}>
      {cards.map((c, i) => {
        const lit = c !== null && (glow?.includes(c) ?? false)
        return <PlayingCard key={i} card={c} size={size} glow={lit} dim={glow !== undefined && !lit} />
      })}
    </span>
  )
}

/** Karten im Fließtext, z. B. „A♠ K♠“. */
export function InlineCards({ cards }: { cards: readonly Card[] }) {
  return (
    <span className="num font-medium whitespace-nowrap">
      {cards.map((c, i) => (
        <span key={i} style={{ color: SUIT_COLORS[suitOf(c)] }} className={i ? 'ml-1' : ''}>
          {RANK_CHARS[rankOf(c)]}
          {SUIT_SYMBOLS[suitOf(c)]}
        </span>
      ))}
    </span>
  )
}
