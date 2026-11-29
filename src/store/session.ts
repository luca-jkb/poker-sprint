import { create } from 'zustand'
import type { SessionConfig } from '../learn/session'
import { navigate } from '../ui/router'

/**
 * Laufende Session, nur im Arbeitsspeicher. Nichts wird gespeichert; ein Reload startet frisch.
 */
interface SessionStore {
  config: SessionConfig | null
  /** Startet eine Session und öffnet den Player. */
  start: (config: SessionConfig) => void
  clear: () => void
}

export const useSession = create<SessionStore>((set) => ({
  config: null,
  start: (config) => {
    set({ config })
    navigate('/session')
  },
  clear: () => set({ config: null }),
}))
