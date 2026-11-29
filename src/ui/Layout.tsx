import type { ReactNode } from 'react'
import { MIT_PLAYLIST } from '../content/sources'
import { Link, usePath } from './router'

const NAV: [string, string][] = [
  ['/', 'Bibliothek'],
  ['/simulator', 'Simulator'],
  ['/pruefung', 'Prüfung'],
]

function Logo() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
      <rect width="26" height="26" rx="7" fill="#111111" />
      <path
        d="M13 5.5c2.4 3.2 5.6 5.2 5.6 8.1a2.9 2.9 0 0 1-5 2c.15 1.5.65 2.6 1.45 3.7h-4.1c.8-1.1 1.3-2.2 1.45-3.7a2.9 2.9 0 0 1-5-2c0-2.9 3.2-4.9 5.6-8.1Z"
        fill="#ffffff"
      />
    </svg>
  )
}

/** App-Rahmen: Kopfzeile mit Navigation, Inhalt, Fußzeile. */
export function Layout({ children }: { children: ReactNode }) {
  const path = usePath()
  const active = (to: string): boolean =>
    to === '/' ? path === '/' || ['/modul', '/lektion', '/arena', '/regret', '/rechner'].some((p) => path.startsWith(p)) : path.startsWith(to)
  return (
    <div className="flex min-h-screen flex-col">
      <header className="z-40 bg-page/85 backdrop-blur-md sm:sticky sm:top-0">
        <div className="mx-auto flex h-16 max-w-[1120px] items-center gap-4 px-5">
          <Link to="/" className="flex items-center gap-2.5 text-[18px] font-medium tracking-[-0.04em]">
            <Logo />
            Poker Sprint
          </Link>
          <nav className="ml-auto flex items-center gap-1" aria-label="Hauptnavigation oben">
            {NAV.map(([to, label]) => (
              <Link
                key={to}
                to={to}
                aria-current={active(to) ? 'page' : undefined}
                className={`hidden h-9 items-center rounded-lg px-3 text-[13px] font-medium transition-colors duration-150 ease-out sm:flex ${active(to) ? 'text-ink' : 'text-ink/60 hover:text-ink'}`}
              >
                {label}
              </Link>
            ))}
            <Link to="/training" className="btn btn-primary ml-2">
              Freies Training
            </Link>
          </nav>
        </div>
        {/* Handy: Navigation als zweite Zeile; die Kopfzeile scrollt dort mit weg. */}
        <nav className="mx-auto flex max-w-[1120px] gap-1.5 px-5 pb-2 sm:hidden" aria-label="Hauptnavigation">
          {NAV.map(([to, label]) => (
            <Link
              key={to}
              to={to}
              aria-current={active(to) ? 'page' : undefined}
              className={`flex h-9 flex-1 items-center justify-center rounded-full text-[13px] font-medium transition-colors duration-150 ease-out ${active(to) ? 'bg-ink text-white' : 'bg-white text-ink/70 shadow-std'}`}
            >
              {label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-5 pb-20">{children}</main>
      <footer className="mx-auto w-full max-w-[1120px] px-5 pb-10 text-[12px] text-ink/45">
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink/8 pt-5">
          <span>Nichts wird gespeichert, ein Reload startet frisch.</span>
          <span>
            Inhalte nach MIT 15.S50 und Coach-Wissen ·{' '}
            <a href={MIT_PLAYLIST} target="_blank" rel="noreferrer" className="underline decoration-ink/20 underline-offset-2 hover:text-ink">
              MIT-Videos als Deep-Dive
            </a>
          </span>
        </div>
      </footer>
    </div>
  )
}
