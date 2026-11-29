/** Quellen- und Kontext-Kennzeichen. Jede Regel, jedes Feedback und jede Coach-Bewertung trägt sie. */
export type SourceTag =
  | 'MIT L1' | 'MIT L2' | 'MIT L3' | 'MIT L4' | 'MIT L5' | 'MIT L6' | 'MIT L7' | 'MIT L8'
  | 'Coach'
export type Context = 'cash' | 'tournament'
/** Ampel: grün = richtig, gelb = vertretbar/Grenzfall, rot = Fehler. */
export type Rating = 'green' | 'yellow' | 'red'
