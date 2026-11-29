import { useEffect, useRef, useState } from 'react'
import type { Answer, Input, Item, Option } from '../content/types'
import type { HandClass } from '../engine/ranges'
import { RangeGrid, RangeStats } from './RangeGrid'
import { SceneView } from './SceneView'
import { CardRow } from './cards'
import { useKey, useNarrow } from './hooks'
import { Rich } from './text'

export type Confidence = 'sure' | 'unsure' | null

interface Props {
  item: Item
  /** Nach der Antwort: Eingabe gesperrt, gewählte Antwort bleibt sichtbar. */
  locked: boolean
  /** Confidence-Klick abfragen (sicher/unsicher). Sonst zählt die Auswahl sofort. */
  askConfidence: boolean
  allowSkip: boolean
  onAnswer: (answer: Answer, confidence: Confidence) => void
}

const optionKey = (o: Option, i: number): string => (o.hotkey ?? String(i + 1)).toLowerCase()

function parseNumber(text: string): number | null {
  const cleaned = text
    .replace(/\s|%|\$|bb/gi, '')
    .replace(/\./g, text.includes(',') ? '' : '.')
    .replace(',', '.')
    .replace('−', '-')
  if (cleaned === '' || cleaned === '-') return null
  const x = Number(cleaned)
  return Number.isFinite(x) ? x : null
}

const picked = 'bg-ink text-white shadow-none hover:bg-ink'

/** Zeigt ein Item mit passender Eingabe. Tastatur: 1 bis 9 bzw. F/C/R, Enter = sicher, U = unsicher. */
export function ItemView({ item, locked, askConfidence, allowSkip, onAnswer }: Props) {
  const input: Input = item.input
  const [choiceId, setChoiceId] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [classes, setClasses] = useState<Set<HandClass>>(new Set())
  const [orderIds, setOrderIds] = useState<string[]>([])
  const [map, setMap] = useState<Record<string, string>>({})
  const numberRef = useRef<HTMLInputElement>(null)
  // Auf dem Handy kleinere Karten, damit fünf Board-Karten in die Breite passen.
  const narrow = useNarrow()

  useEffect(() => {
    if (input.kind === 'number' && !locked) numberRef.current?.focus()
  }, [input.kind, locked, item.id])

  const draft = (): Answer | null => {
    switch (input.kind) {
      case 'choice':
        return choiceId === null ? null : { kind: 'choice', id: choiceId }
      case 'number': {
        const value = parseNumber(text)
        return value === null ? null : { kind: 'number', value }
      }
      case 'grid':
        return { kind: 'grid', classes: [...classes] }
      case 'order':
        return orderIds.length === input.items.length ? { kind: 'order', ids: orderIds } : null
      case 'assign':
        return input.items.every((it) => map[it.id]) ? { kind: 'assign', map } : null
    }
  }

  const submit = (confidence: Confidence): void => {
    const answer = draft()
    if (locked || !answer) return
    onAnswer(answer, askConfidence ? confidence : null)
  }

  const pick = (id: string): void => {
    if (locked) return
    setChoiceId(id)
    if (!askConfidence) onAnswer({ kind: 'choice', id }, null)
  }

  useKey((key, e) => {
    if (locked) return
    if (input.kind === 'choice') {
      const idx = input.options.findIndex((o, i) => optionKey(o, i) === key)
      if (idx >= 0) {
        e.preventDefault()
        pick(input.options[idx].id)
        return
      }
    }
    if (input.kind === 'assign' && /^[1-9]$/.test(key)) {
      // Ziffer ordnet das nächste offene Item dem Bucket zu.
      const open = input.items.find((it) => !map[it.id])
      const bucket = input.buckets[Number(key) - 1]
      if (open && bucket) setMap({ ...map, [open.id]: bucket.id })
      return
    }
    if (key === 'Enter') {
      e.preventDefault()
      submit(e.shiftKey ? 'unsure' : 'sure')
    } else if (key === 'u' && askConfidence) {
      submit('unsure')
    } else if (key === ' ' && allowSkip) {
      e.preventDefault()
      onAnswer({ kind: 'skip' }, null)
    }
  })

  const ready = draft() !== null

  return (
    <div className="flex flex-col gap-6">
      <h2 className="title mx-auto max-w-2xl text-center text-balance">
        <Rich text={item.prompt} glossary={!item.plainPrompt} />
      </h2>
      {item.scene && <SceneView scene={item.scene} size={narrow ? 'md' : 'lg'} />}

      {input.kind === 'choice' && (
        <div className={`mx-auto grid w-full max-w-2xl gap-2 ${input.options.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
          {input.options.map((o, i) => (
            <button
              key={o.id}
              type="button"
              disabled={locked}
              onClick={() => pick(o.id)}
              className={`btn h-auto min-h-[48px] justify-start px-3 py-2.5 text-left text-[15px] font-normal whitespace-normal disabled:opacity-100 ${choiceId === o.id ? picked : ''}`}
            >
              <span className={`kbd uppercase ${choiceId === o.id ? 'bg-white/16 text-white' : ''}`}>{optionKey(o, i)}</span>
              {o.cards ? (
                <span aria-label={o.label} className="py-0.5">
                  <CardRow cards={o.cards} size="sm" />
                </span>
              ) : (
                <span>{o.label}</span>
              )}
            </button>
          ))}
        </div>
      )}

      {input.kind === 'number' && (
        <div className="mx-auto flex flex-col items-center gap-2">
          <div className="flex items-center gap-2.5">
            <input
              ref={numberRef}
              className="input num h-14 w-40 text-center text-[26px] tracking-[-0.03em]"
              inputMode="decimal"
              autoComplete="off"
              placeholder="?"
              value={text}
              disabled={locked}
              onChange={(e) => setText(e.target.value)}
              aria-label={`Antwort in ${input.unit}`}
            />
            <span className="text-[17px] text-ink/60">{input.unit}</span>
          </div>
          {input.hint && <p className="muted text-[13px]">{input.hint}</p>}
        </div>
      )}

      {input.kind === 'grid' && (
        <div className="mx-auto w-full max-w-xl">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <p className="muted text-[13px]">{input.hint}</p>
            <RangeStats range={classes} />
          </div>
          <RangeGrid selected={classes} onChange={locked ? undefined : setClasses} />
          {!locked && (
            <button type="button" className="btn btn-ghost mt-2 h-8" onClick={() => setClasses(new Set())}>
              Leeren
            </button>
          )}
        </div>
      )}

      {input.kind === 'order' && (
        <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-3">
          <p className="muted text-[13px]">{input.hint}</p>
          <div className="flex flex-wrap justify-center gap-2.5">
            {input.items.map((it) => {
              const rank = orderIds.indexOf(it.id)
              return (
                <button
                  key={it.id}
                  type="button"
                  disabled={locked}
                  onClick={() => setOrderIds(rank >= 0 ? orderIds.filter((x) => x !== it.id) : [...orderIds, it.id])}
                  className={`btn relative h-auto flex-col gap-1.5 px-3 py-2.5 disabled:opacity-100 ${rank >= 0 ? 'ring-2 ring-ink' : ''}`}
                >
                  {rank >= 0 && (
                    <span className="num absolute -top-2 -left-2 flex h-5 w-5 items-center justify-center rounded-full bg-ink text-[11px] text-white">{rank + 1}</span>
                  )}
                  {it.cards && <CardRow cards={it.cards} size="sm" />}
                  <span className="num text-[14px]">{it.label}</span>
                </button>
              )
            })}
          </div>
          {!locked && orderIds.length > 0 && (
            <button type="button" className="btn btn-ghost h-8" onClick={() => setOrderIds([])}>
              Zurücksetzen
            </button>
          )}
        </div>
      )}

      {input.kind === 'assign' && (
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-2">
          {input.items.map((it) => (
            <div key={it.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-ink/4 px-3 py-2">
              <span className="flex items-center gap-2.5">
                {it.cards && <CardRow cards={it.cards} size="xs" />}
                <span className="text-[15px]">{it.label}</span>
              </span>
              <span className="flex flex-wrap gap-1.5">
                {input.buckets.map((b, i) => (
                  <button
                    key={b.id}
                    type="button"
                    disabled={locked}
                    onClick={() => setMap({ ...map, [it.id]: b.id })}
                    className={`btn h-8 px-2.5 disabled:opacity-100 ${map[it.id] === b.id ? picked : ''}`}
                  >
                    <span className={`kbd ${map[it.id] === b.id ? 'bg-white/16 text-white' : ''}`}>{i + 1}</span>
                    {b.label}
                  </button>
                ))}
              </span>
            </div>
          ))}
        </div>
      )}

      {!locked && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {askConfidence ? (
            <>
              <button type="button" className="btn btn-primary btn-lg" disabled={!ready} onClick={() => submit('sure')}>
                Sicher <span className="kbd">Enter</span>
              </button>
              <button type="button" className="btn btn-lg" disabled={!ready} onClick={() => submit('unsure')}>
                Unsicher <span className="kbd">U</span>
              </button>
            </>
          ) : (
            input.kind !== 'choice' && (
              <button type="button" className="btn btn-primary btn-lg" disabled={!ready} onClick={() => submit(null)}>
                Antworten <span className="kbd">Enter</span>
              </button>
            )
          )}
          {allowSkip && (
            <button type="button" className="btn btn-ghost btn-lg" onClick={() => onAnswer({ kind: 'skip' }, null)}>
              Weiß ich nicht <span className="kbd">Leertaste</span>
            </button>
          )}
        </div>
      )}
    </div>
  )
}
