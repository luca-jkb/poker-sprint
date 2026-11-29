import { describe, expect, it } from 'vitest'
import { getDrill } from '../content/registry'
import { LEAK_TITLES, type LeakId } from '../engine/coach'
import { LEAK_DRILLS, leakSession } from './leaks'

describe('Leaks aus dem Simulator → Drills', () => {
  it('jedes Leak hat passende, vorhandene Drills', () => {
    for (const id of Object.keys(LEAK_TITLES) as LeakId[]) {
      expect(LEAK_DRILLS[id].length).toBeGreaterThan(0)
      for (const drill of LEAK_DRILLS[id]) expect(getDrill(drill), drill).toBeDefined()
    }
  })

  it('baut eine Trainings-Session ohne doppelte Drills', () => {
    const s = leakSession(['pre-open', 'pre-defend', 'post-callfold'])
    expect(s.kind).toBe('training')
    expect(s.drillIds).toEqual(['m2-rapid', 'm2-painter', 'm3-callfold', 'm3-potodds'])
    expect(s.backTo).toBe('/simulator')
  })
})
