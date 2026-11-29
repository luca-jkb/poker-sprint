import { type AnchorHTMLAttributes, useSyncExternalStore } from 'react'

/** Minimaler Hash-Router: funktioniert offline und aus jedem Verzeichnis. */
const subscribe = (cb: () => void): (() => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}
const getPath = (): string => window.location.hash.replace(/^#/, '') || '/'

/** Aktueller Pfad, z. B. "/drill/m1-showdown". */
export function usePath(): string {
  return useSyncExternalStore(subscribe, getPath)
}

export function navigate(to: string): void {
  window.location.hash = to
}

export function Link({ to, ...rest }: { to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a href={`#${to}`} {...rest} />
}
