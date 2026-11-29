import type { SourceTag } from './types'

/** Quellen-System: jedes Tag ist klickbar; MIT-Tags führen zur passenden OCW-Seite. */
export const OCW_BASE =
  'https://ocw.mit.edu/courses/15-s50-poker-theory-and-analytics-january-iap-2015/resources/'
export const MIT_PLAYLIST = 'https://www.youtube.com/playlist?list=PLUl4u3cNGP61kfOW3zAIfpNhf0piao8oo'

export interface SourceInfo {
  title: string
  lecturer?: string
  url?: string
}

export const SOURCES: Record<SourceTag, SourceInfo> = {
  'MIT L1': { title: 'Introduction to Poker Theory', lecturer: 'Kevin Desmond', url: `${OCW_BASE}introduction-to-poker-theory/` },
  'MIT L2': { title: 'Analytical Techniques', lecturer: 'Joel Fried', url: `${OCW_BASE}analytical-techniques/` },
  'MIT L3': { title: 'Basic Strategy', lecturer: 'Kevin Desmond', url: `${OCW_BASE}basic-strategy/` },
  'MIT L4': { title: 'Preflop Analysis', lecturer: 'Kevin Desmond', url: `${OCW_BASE}preflop-analysis/` },
  'MIT L5': { title: 'Tournament Play', lecturer: 'Kevin Desmond', url: `${OCW_BASE}tournament-play/` },
  'MIT L6': { title: 'Poker Economics', lecturer: 'Aaron Brown', url: `${OCW_BASE}poker-economics/` },
  'MIT L7': { title: 'Game Theory', lecturer: 'Bill Chen', url: `${OCW_BASE}game-theory/` },
  'MIT L8': { title: 'Decision Making', lecturer: 'Matt Hawrilenko', url: `${OCW_BASE}decision-making/` },
  Coach: { title: 'Coach-Wissen: modernes 6-max-Cash-Spiel, vereinfachte Heuristiken' },
}

/** Kontext-Badge für MIT-Inhalte [MIT L1]. */
export const MIT_CONTEXT =
  'MIT 15.S50 (2015): Sicht eines Online-MTT-Grinders mit Fokus auf Live-Turniere und konservativem, varianzarmem Spiel.'

export const COACH_CONTEXT = 'Coach: modernes 6-max-Cash-Spiel mit 100 $ Stack bei Blinds 0,50 $/1 $. Vereinfachte Heuristik, kein Solver.'

export const isMit = (tag: SourceTag): boolean => tag.startsWith('MIT')
