import { useEffect } from 'react'
import { ArenaPage } from './pages/ArenaPage'
import { CalcPage } from './pages/CalcPage'
import { ExamPage } from './pages/ExamPage'
import { LessonPage } from './pages/LessonPage'
import { Library } from './pages/Library'
import { ModulePage, type ModuleTab } from './pages/ModulePage'
import { RegretPage } from './pages/RegretPage'
import { SessionPage } from './pages/SessionPage'
import { SimulatorPage } from './pages/SimulatorPage'
import { TrainingPage } from './pages/TrainingPage'
import { Layout } from './ui/Layout'
import { Link, usePath } from './ui/router'

function NotFound() {
  return (
    <div className="py-24 text-center">
      <p className="eyebrow muted">Nicht gefunden</p>
      <h1 className="display mt-4">Diese Seite gibt es nicht.</h1>
      <Link to="/" className="btn btn-primary btn-lg mt-8">
        Zur Bibliothek
      </Link>
    </div>
  )
}

const TABS: Record<string, ModuleTab> = { '': 'lektionen', drills: 'drills', boss: 'boss' }

function route(path: string) {
  const [, head, a, b] = path.split('/')
  if (!head) return <Library />
  if (head === 'modul' && TABS[b ?? ''] !== undefined) return <ModulePage id={Number(a)} tab={TABS[b ?? '']} />
  if (head === 'training') return <TrainingPage />
  if (head === 'session') return <SessionPage />
  if (head === 'lektion') return <LessonPage key={a} id={a ?? ''} />
  if (head === 'arena') return <ArenaPage />
  if (head === 'regret') return <RegretPage />
  if (head === 'rechner' && (a === 'm' || a === 'icm' || a === 'bankroll')) return <CalcPage id={a} />
  if (head === 'simulator') return <SimulatorPage />
  if (head === 'pruefung') return <ExamPage />
  return <NotFound />
}

export default function App() {
  const path = usePath()
  // Jede neue Seite beginnt oben. (Geschweifte Klammern: scrollTo liefert in manchen Browsern ein Promise.)
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [path])
  return <Layout>{route(path)}</Layout>
}
