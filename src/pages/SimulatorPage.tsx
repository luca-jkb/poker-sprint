import { useEffect } from 'react'
import { useSim } from '../store/sim'
import { Play } from './sim/Play'
import { Review } from './sim/Review'
import { Setup } from './sim/Setup'

/** Hand-Simulator: Setup → Tisch → Leak-Review. Die Session lebt nur im Arbeitsspeicher. */
export function SimulatorPage() {
  const phase = useSim((s) => s.phase)
  // Setup, Tisch und Review beginnen jeweils oben.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [phase])
  if (phase === 'play') return <Play />
  if (phase === 'review') return <Review />
  return <Setup loading={phase === 'loading'} />
}
