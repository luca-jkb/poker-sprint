import { useEffect, useReducer, useRef, useSyncExternalStore } from 'react'

/** Tastatur-Shortcuts. Tippen in Eingabefeldern löst nur Enter/Escape aus. */
export function useKey(handler: (key: string, e: KeyboardEvent) => void, active = true): void {
  const ref = useRef(handler)
  ref.current = handler
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target as HTMLElement | null
      const typing = t !== null && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')
      if (typing && e.key !== 'Enter' && e.key !== 'Escape') return
      ref.current(e.key.length === 1 ? e.key.toLowerCase() : e.key, e)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active])
}

/** Aktuelle Zeit; rendert im Sekundentakt (oder im angegebenen Intervall) neu. Für Timer. */
export function useNow(intervalMs = 1000): number {
  const [, tick] = useReducer((x: number) => x + 1, 0)
  useEffect(() => {
    const id = window.setInterval(tick, intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return Date.now()
}

const NARROW = '(max-width: 639px)'
/** true auf schmalen Bildschirmen (Handy). */
export function useNarrow(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(NARROW)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => window.matchMedia(NARROW).matches,
  )
}
