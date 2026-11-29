import { type CSSProperties, Fragment, type ReactNode, useRef, useState } from 'react'
import { GLOSSARY, GLOSSARY_RE } from '../content/glossary'
import { COACH_CONTEXT, MIT_CONTEXT, SOURCES, isMit } from '../content/sources'
import type { Context, SourceTag } from '../content/types'
import { Tag } from './kit'

/** Glossar-Begriff mit Tooltip (Hover oder Fokus). */
export function Term({ name, children }: { name: string; children?: ReactNode }) {
  const tip = useRef<HTMLSpanElement>(null)
  const [shift, setShift] = useState(0)
  // Der Tooltip sitzt mittig über dem Begriff; ragt er über den Bildschirmrand, wird er ins Bild geschoben.
  const place = (): void => {
    const r = tip.current?.getBoundingClientRect()
    if (!r || r.width === 0) return
    const natural = r.left - shift
    const wanted = Math.max(8, Math.min(document.documentElement.clientWidth - 8 - r.width, natural))
    setShift(Math.round(wanted - natural))
  }
  return (
    <span className="term" tabIndex={0} onMouseEnter={place} onFocus={place}>
      {children ?? name}
      <span ref={tip} className="tip" role="tooltip" style={{ '--shift': `${shift}px` } as CSSProperties}>
        <b className="font-medium">{name}:</b> {GLOSSARY[name]}
      </span>
    </span>
  )
}

/** Markiert in einem Textstück jeden Glossar-Begriff beim ersten Vorkommen. */
function glossed(text: string, seen: Set<string>, keyBase: string): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(GLOSSARY_RE)) {
    const term = m[1]
    if (seen.has(term)) continue
    seen.add(term)
    const at = m.index
    if (at > last) out.push(text.slice(last, at))
    out.push(<Term key={`${keyBase}-${at}`} name={term} />)
    last = at + term.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

/** Fließtext: **fett** wird hervorgehoben, Pokerbegriffe bekommen einen Glossar-Tooltip. */
export function Rich({ text, glossary = true }: { text: string; glossary?: boolean }) {
  const seen = new Set<string>()
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return (
    <>
      {parts.map((part, i) => {
        const bold = part.startsWith('**') && part.endsWith('**')
        const inner = bold ? part.slice(2, -2) : part
        const nodes = glossary ? glossed(inner, seen, String(i)) : [inner]
        return bold ? (
          <strong key={i} className="font-medium text-ink">
            {nodes}
          </strong>
        ) : (
          <Fragment key={i}>{nodes}</Fragment>
        )
      })}
    </>
  )
}

/** Quellen-Tag: MIT-Tags öffnen die passende OCW-Seite, [Coach] erklärt den Kontext. */
export function SourceBadge({ tag }: { tag: SourceTag }) {
  const info = SOURCES[tag]
  if (isMit(tag)) {
    return (
      <Tag dot="blue" href={info.url} title={`${info.title} (${info.lecturer}). Öffnet MIT OpenCourseWare.\n${MIT_CONTEXT}`}>
        {tag}
      </Tag>
    )
  }
  return (
    <Tag dot="purple" title={COACH_CONTEXT}>
      {tag}
    </Tag>
  )
}

export function ContextBadge({ context }: { context: Context }) {
  return (
    <Tag
      dot={context === 'cash' ? 'green' : 'orange'}
      title={context === 'cash' ? 'Cash-Kontext: [Coach]-Heuristiken, 6-max, 100 $ Stack' : 'Turnier-Kontext: Regeln nach [MIT L4/L5]'}
    >
      {context === 'cash' ? 'Cash' : 'Turnier'}
    </Tag>
  )
}

export function SourceTags({ tags, context }: { tags: readonly SourceTag[]; context?: Context }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 align-middle">
      {context && <ContextBadge context={context} />}
      {tags.map((t) => (
        <SourceBadge key={t} tag={t} />
      ))}
    </span>
  )
}

/** Hinweis, der bei MIT- bzw. Coach-Inhalten den Blickwinkel der Quelle nennt. */
export function SourceNote({ tags }: { tags: readonly SourceTag[] }) {
  const hasMit = tags.some(isMit)
  const hasCoach = tags.includes('Coach')
  return (
    <p className="text-[12px] leading-snug text-ink/45">
      {hasMit && <>{MIT_CONTEXT} </>}
      {hasCoach && <>Coach-Inhalte: vereinfachte Heuristik, kein Solver.</>}
    </p>
  )
}
