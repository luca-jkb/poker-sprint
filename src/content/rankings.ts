import { parseCards } from '../engine/cards'
import type { CardGroup } from './types'

/** Die Rangfolge der Hände mit je einem Beispiel, von stark nach schwach, für die Lektion und den Spickzettel. */
export const RANKING_LADDER: CardGroup[] = [
  { label: 'Straight Flush', note: 'fünf in Folge, eine Farbe', cards: parseCards('9s 8s 7s 6s 5s') },
  { label: 'Four of a Kind', note: 'vier gleiche', cards: parseCards('Qs Qh Qd Qc 4s') },
  { label: 'Full House', note: 'Drilling plus Paar', cards: parseCards('Ks Kh Kd 8c 8s') },
  { label: 'Flush', note: 'fünf einer Farbe', cards: parseCards('Ah Jh 9h 4h 2h') },
  { label: 'Straight', note: 'fünf in Folge', cards: parseCards('9c 8d 7h 6s 5d') },
  { label: 'Three of a Kind', note: 'drei gleiche', cards: parseCards('7s 7h 7d Kc 3s') },
  { label: 'Two Pair', note: 'zwei Paare', cards: parseCards('As Ad 9h 9c 5s') },
  { label: 'One Pair', note: 'ein Paar', cards: parseCards('Js Jd Ac 8h 3d') },
  { label: 'High Card', note: 'nichts davon', cards: parseCards('As Jd 8c 6h 2s') },
]
