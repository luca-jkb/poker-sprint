import type { Position } from '../../engine/betting'
import { type Card, parseCards } from '../../engine/cards'
import {
  type OpenPosition, type PreflopSpot, RFI_CHART, VS_3BET_CHART, VS_OPEN_CHART, chartDecision, chartToken, isBorderline,
  isInPosition, nearAction, spotRanges,
} from '../../engine/charts'
import {
  ALL_CLASSES, type HandClass, TOTAL_COMBOS, classCombos, comboCount, countCombos, isPair, isSuited, parseRange, rangeCombos,
  rangePercent,
} from '../../engine/ranges'
import { type Rng, pick, randRange, sample } from '../../engine/rng'
import { choice, grid, numeric, order } from '../build'
import { num } from '../format'
import { AT, PREFLOP, comboGroup, comboOf, deal, highFirst, seats, until } from '../gen'
import type { Concept, DrillType, ItemBody, Lesson, ModuleDef, Scene, SceneSeat } from '../types'

/** Modul 2, Preflop: Starthände, Ranges, Charts [Coach], Combos und Merk-Ranges [MIT L4]. */
export const concepts: Concept[] = [
  { id: 'm2-notation', moduleId: 2, title: 'Range-Notation' },
  { id: 'm2-staerke', moduleId: 2, title: 'Starthand-Stärke' },
  { id: 'm2-combos', moduleId: 2, title: 'Combos zählen' },
  { id: 'm2-prozent', moduleId: 2, title: 'Range-Größen in Prozent' },
  { id: 'm2-rfi', moduleId: 2, title: 'Open-Raise-Ranges' },
  { id: 'm2-vsopen', moduleId: 2, title: 'Gegen ein Open' },
  { id: 'm2-vs3bet', moduleId: 2, title: 'Gegen eine 3-Bet' },
  { id: 'm2-exploit', moduleId: 2, title: 'Opens anpassen (Exploit)' },
]

const OPEN_POS: OpenPosition[] = ['UTG', 'HJ', 'CO', 'BTN', 'SB']
const rfi = (pos: OpenPosition): Set<HandClass> => parseRange(RFI_CHART[pos])
const pctOf = (range: Iterable<HandClass>, digits = 1): string => num(rangePercent(range), digits)
const openPct = (pos: OpenPosition): string => pctOf(rfi(pos))

/** [MIT L4] Sklansky-Top-10, von stark nach schwach. */
const SKLANSKY_TOP10: HandClass[] = ['AA', 'KK', 'AKs', 'QQ', 'AKo', 'JJ', 'AQs', 'TT', 'AQo', '99']
/** [MIT L4] Merk-Ranges mit ihrem Merkwert in Prozent. */
const MERK_RANGES = [
  { text: 'TT+, AQ+', approx: 5 },
  { text: '55+, AT+', approx: 10 },
  { text: '22+, A2+, KQ', approx: 20 },
  { text: '22+, A2+, Broadway', approx: 30 },
]

const c = (text: string): number => countCombos(parseRange(text))

/** Index der Chart-Aktion in einer Optionsliste (hält Lektionsfragen und Charts synchron). */
const chartIndex = (spot: PreflopSpot, cls: HandClass, labels: string[]): number => {
  const i = labels.indexOf(chartDecision(spot, cls).label)
  if (i < 0) throw new Error(`Chart-Antwort fehlt in den Optionen: ${cls}`)
  return i
}

const openGrid = (pos: OpenPosition): Scene => ({ grid: { title: `${pos} · Open-Raise`, classes: [...rfi(pos)] } })
const spotGrid = (title: string, spot: PreflopSpot): Scene => {
  const r = spotRanges(spot)
  return { grid: { title, classes: [...r.raise], call: [...r.call] } }
}

/** Beispielhand der Lektion „Card Removal“. */
const REMOVAL_HAND = parseCards('As Kd')

export const lessons: Lesson[] = [
  {
    id: 'm2-notation',
    moduleId: 2,
    title: 'Starthände lesen',
    minutes: 5,
    cards: [
      {
        kind: 'concept',
        title: 'Range-Notation',
        question: { prompt: 'Was bedeutet „QQ+“?', options: ['QQ, KK und AA', 'Nur QQ', 'Alle Paare bis QQ', 'QQ und alle Damen'], correct: 0 },
        body: [
          'Hände schreibt man als zwei Ränge plus Suffix: **s** = suited (gleiche Farbe), **o** = offsuit. Ohne Suffix sind beide gemeint: AK = AKs und AKo.',
          'Das **+** heißt „und besser“: QQ+ = QQ, KK, AA. Bei ungepaarten Händen steigt der Kicker bis knapp unter die hohe Karte: K9s+ = K9s, KTs, KJs, KQs.',
          'Mehrere Einträge mit Komma ergeben eine **Range**: alle Hände, mit denen ein Spieler etwas tut.',
        ],
        rule: '„+“ heißt „und besser“: QQ+ = QQ, KK, AA; K9s+ = K9s bis KQs.',
        sources: ['MIT L4'],
      },
      {
        kind: 'concept',
        title: 'Paar 6, suited 4, offsuit 12',
        question: { prompt: 'Wie viel öfter bekommst du AKo als AKs?', options: ['Dreimal so oft', 'Gleich oft', 'Doppelt so oft', 'Viermal so oft'], correct: 0 },
        body: [
          'Jede Starthand gibt es in mehreren konkreten Karten-Kombinationen, den **Combos**: ein Paar in 6, eine suited Hand in 4 (eine je Farbe), eine offsuit Hand in 12.',
          `AK hat also 16 Combos, AA nur 6. Insgesamt gibt es ${num(TOTAL_COMBOS)} Starthände. Combos sind die Währung, in der man Ranges zählt.`,
        ],
        rule: `Paar 6, suited 4, offsuit 12: zusammen ${num(TOTAL_COMBOS)} Starthände.`,
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Die Sklansky-Top-10',
        question: { prompt: 'Welche Hand steht in der Sklansky-Rangliste höher?', options: ['AKs', 'QQ', 'Beide gleich'], correct: 0 },
        body: [
          `Die zehn stärksten Starthände nach Sklansky: **${SKLANSKY_TOP10.join(', ')}**.`,
          'Auffällig: AKs steht vor QQ, AKo vor JJ. AK dominiert jedes andere Ass und jeden anderen König und ist selbst gegen die meisten Paare nur knapper Außenseiter (Coinflip).',
        ],
        rule: `Top 10: ${SKLANSKY_TOP10.join(', ')}.`,
        sources: ['MIT L4'],
      },
    ],
  },
  {
    id: 'm2-combos',
    moduleId: 2,
    title: 'Combos zählen',
    minutes: 6,
    cards: [
      {
        kind: 'worked',
        title: 'Wie groß ist „TT+, AQ+“?',
        intro: 'Eine Range zählst du in drei Schritten: Paare, ungepaarte Hände, dann durch alle Starthände teilen.',
        steps: [
          { label: 'Paare TT, JJ, QQ, KK, AA', calc: '5 × 6', result: `${c('TT+')} Combos` },
          { label: 'AQ und AK, suited und offsuit', calc: '2 × 16', result: `${c('AQ+')} Combos` },
          { label: 'Zusammen', calc: `${c('TT+')} + ${c('AQ+')}`, result: `${c('TT+, AQ+')} Combos` },
          { label: 'Anteil an allen Starthänden', calc: `${c('TT+, AQ+')} / ${num(TOTAL_COMBOS)}`, result: `${pctOf(parseRange('TT+, AQ+'), 2)} %` },
        ],
        rule: 'Merkwert: TT+, AQ+ sind rund 5 % aller Hände.',
        sources: ['MIT L4'],
      },
      {
        kind: 'worked',
        title: 'Jetzt du: „55+, AT+“',
        intro: 'Gleiche Schritte, diesmal füllst du die Ergebnisse aus.',
        steps: [
          { label: 'Paare 55 bis AA (zehn Paare)', calc: '10 × 6', result: `${c('55+')} Combos`, blank: { answer: c('55+'), tolerance: 0, unit: 'Combos' } },
          { label: 'AT, AJ, AQ, AK, suited und offsuit', calc: '4 × 16', result: `${c('AT+')} Combos`, blank: { answer: c('AT+'), tolerance: 0, unit: 'Combos' } },
          { label: 'Zusammen', calc: 'Paare + Asse', result: `${c('55+, AT+')} Combos`, blank: { answer: c('55+, AT+'), tolerance: 0, unit: 'Combos' } },
          {
            label: 'Anteil an allen Starthänden',
            calc: `${c('55+, AT+')} / ${num(TOTAL_COMBOS)}`,
            result: `${pctOf(parseRange('55+, AT+'), 2)} %`,
            blank: { answer: rangePercent(parseRange('55+, AT+')), tolerance: 0.4, unit: '%' },
          },
        ],
        rule: 'Merkwert: 55+, AT+ sind rund 10 % aller Hände.',
        sources: ['MIT L4'],
      },
      {
        kind: 'concept',
        title: 'Card Removal',
        question: {
          prompt: 'Du hältst A♠ K♦. Wie viele AA-Combos kann dein Gegner noch haben?',
          options: ['3', '6', '4', '1'],
          correct: 0,
          scene: { hands: [{ label: 'Du', cards: REMOVAL_HAND }] },
        },
        body: [
          'Karten, die du siehst, kann der Gegner nicht haben. Ein Ass liegt bei dir, also bleiben drei Asse, und aus drei Assen lassen sich nur 3 Paare bilden statt 6.',
          'Genauso bei AK: Drei Asse mal drei Könige ergeben 9 Combos statt 16. Dieses Streichen von Combos heißt **Card Removal**; die Karte in deiner Hand ist ein **Blocker**.',
          'Im Bild sind alle Combos durchgestrichen, die eine deiner beiden Karten bräuchten.',
        ],
        scene: {
          hands: [{ label: 'Du', cards: REMOVAL_HAND }],
          groups: ['AA', 'AKs', 'AKo'].map((cls) => comboGroup(cls, REMOVAL_HAND)),
        },
        rule: 'Jede Karte, die du siehst, streicht Combos aus der Range des Gegners.',
        sources: ['MIT L8', 'Coach'],
      },
    ],
  },
  {
    id: 'm2-merk',
    moduleId: 2,
    title: 'Merk-Ranges und Prozente',
    minutes: 4,
    cards: [
      {
        kind: 'concept',
        title: 'Vier Ranges zum Merken',
        question: { prompt: 'Welche Range entspricht ungefähr den besten 10 % aller Hände?', options: ['55+, AT+', 'TT+, AQ+', '22+, A2+, KQ', 'Nur AA und KK'], correct: 0 },
        body: [
          'Prozentangaben wie „er spielt 20 % der Hände“ werden erst nützlich, wenn du ein Bild dazu hast. Der MIT-Kurs gibt vier Merk-Ranges vor:',
          ...MERK_RANGES.map((m) => `**${m.text}** ≈ ${m.approx} % (exakt per Combo-Zählung: ${pctOf(parseRange(m.text), 2)} %)`),
          'Die Merkwerte sind gerundet. Bei der größten Range liegt der exakte Wert spürbar unter 30 %. Zum Abschätzen am Tisch reicht das trotzdem.',
        ],
        rule: 'TT+, AQ+ ≈ 5 % · 55+, AT+ ≈ 10 % · 22+, A2+, KQ ≈ 20 % · 22+, A2+, Broadway ≈ 30 %.',
        sources: ['MIT L4'],
      },
      {
        kind: 'concept',
        title: '+EV ist noch nicht optimal',
        question: {
          prompt: 'Du weißt: Dein Gegner hält AQ. Welche Range ist gegen ihn die bessere?',
          options: ['22+, AQ+ (gewinnt 60 %)', '55+, AT+ (gewinnt 53 %)', 'Beide gleich gut, denn beide gewinnen über 50 %'],
          correct: 0,
        },
        body: [
          '55+, AT+ gewinnt gegen AQ in 53 % der Fälle, die Range ist also profitabel. Optimal ist sie nicht: AT und AJ sind von AQ dominiert und verlieren Geld. Sie werden von den Paaren mitgezogen.',
          'Streichst du AT und AJ und nimmst die kleinen Paare dazu (22+, AQ+), gewinnt die Range 60 %.',
          'Eine **optimale** Range maximiert den Gewinn, und das geht nur, wenn jede einzelne Hand darin für sich +EV ist.',
        ],
        rule: 'Eine Range ist erst optimal, wenn jede einzelne Hand darin +EV ist.',
        sources: ['MIT L4'],
      },
    ],
  },
  {
    id: 'm2-open',
    moduleId: 2,
    title: 'Open-Raise nach Position',
    minutes: 7,
    cards: [
      {
        kind: 'concept',
        title: 'First in: Raise oder Fold',
        question: {
          prompt: 'Alle folden zu dir, du hast eine spielbare Hand. Was ist der Standard?',
          options: ['Raise auf 2,50 $', 'Call (Limp) für 1 $', 'All-in', 'Check'],
          correct: 0,
        },
        body: [
          'Wer als Erster in den Pot geht, **raist auf 2,50 $** oder foldet. Gelimpt wird nicht: Mit einem Raise kannst du die Blinds sofort gewinnen, und wenn jemand callt, hast du die Initiative.',
          'Preflop ist praktisch immer Semi-Bluffing: Du setzt, ohne die beste Hand sicher zu haben, und gewinnst entweder durch Folds oder weil deine Hand sich entwickelt.',
        ],
        rule: 'First in gilt: Raise auf 2,50 $ oder Fold, nie limpen.',
        sources: ['Coach', 'MIT L3'],
      },
      {
        kind: 'concept',
        title: 'UTG: die engste Range',
        question: { prompt: 'Welche dieser Hände öffnest du UTG NICHT?', options: ['ATo', 'AJo', 'KQo', '55'], correct: 0 },
        body: [
          `UTG sitzen noch fünf Spieler hinter dir. Du öffnest nur ${openPct('UTG')} % der Hände: **${RFI_CHART.UTG}**.`,
          'Das Muster: mittlere bis hohe Paare, alle suited Asse, starke suited Broadways und nur die besten offsuit Hände.',
        ],
        scene: openGrid('UTG'),
        rule: `UTG: ${RFI_CHART.UTG}.`,
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Hijack: ein Schritt weiter',
        question: {
          prompt: 'Was kommt im HJ gegenüber UTG dazu?',
          options: ['44, ATo, KJo, QJo, 87s und mehr suited Könige, Damen, Buben', 'Alle Paare und alle Asse', 'Nichts, die Range ist gleich'],
          correct: 0,
        },
        body: [`Ein Spieler weniger hinter dir, also etwas weiter: ${openPct('HJ')} % der Hände. **${RFI_CHART.HJ}**.`],
        scene: openGrid('HJ'),
        rule: `HJ: ${RFI_CHART.HJ}.`,
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Cutoff: alle Paare',
        question: { prompt: 'Ab welcher Position öffnest du alle Paare (22+)?', options: ['Cutoff', 'UTG', 'Hijack', 'Erst am Button'], correct: 0 },
        body: [
          `Im CO sind es ${openPct('CO')} %: **${RFI_CHART.CO}**.`,
          'Neu sind die kleinen Paare, suited Connectors bis 65s und deutlich mehr offsuit Broadways. Hinter dir sitzt nur noch der Button mit Position auf dich.',
        ],
        scene: openGrid('CO'),
        rule: `CO: ${RFI_CHART.CO}.`,
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Button: die weiteste Range',
        question: { prompt: 'Welche Position öffnet am weitesten?', options: ['Button', 'Small Blind', 'Cutoff', 'UTG'], correct: 0 },
        body: [
          `Am Button öffnest du ${openPct('BTN')} %, also fast jede zweite Hand: **${RFI_CHART.BTN}**.`,
          'Du hast postflop garantiert Position, und es müssen nur noch zwei Spieler folden.',
        ],
        scene: openGrid('BTN'),
        rule: `BTN: ${RFI_CHART.BTN}.`,
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Small Blind: Raise oder Fold',
        question: {
          prompt: 'Was ist im Small Blind anders als am Button?',
          options: ['Etwas enger, weil du postflop out of position bist', 'Viel weiter, weil der halbe Blind ja schon liegt', 'Du limpst die schwachen Hände'],
          correct: 0,
        },
        body: [
          `Folden alle zu dir im SB, spielst du ${openPct('SB')} %: **${RFI_CHART.SB}**.`,
          'Nur ein Gegner ist übrig, aber du musst nach dem Flop immer zuerst handeln. Deshalb etwas enger als am Button, und auch hier gilt: Raise oder Fold.',
        ],
        scene: openGrid('SB'),
        rule: `SB: ${RFI_CHART.SB}.`,
        sources: ['Coach'],
      },
    ],
  },
  {
    id: 'm2-vsopen',
    moduleId: 2,
    title: 'Gegen ein Open',
    minutes: 5,
    cards: [
      {
        kind: 'concept',
        title: '3-Bet, Call oder Fold',
        question: {
          prompt: 'Der CO öffnet, du sitzt am BTN mit JJ. Was sagt das Chart?',
          options: ['Call', '3-Bet', 'Fold'],
          correct: chartIndex({ kind: 'vsOpen', hero: 'BTN', opener: 'CO' }, 'JJ', ['Call', '3-Bet', 'Fold']),
        },
        body: [
          `**3-Bet für Value:** ${VS_OPEN_CHART.threeBetValue}. **3-Bet als Bluff:** ${VS_OPEN_CHART.threeBetBluff}.`,
          `**Call** nur am Button oder im Big Blind: ${VS_OPEN_CHART.call}.`,
          'In allen anderen Positionen, auch im Small Blind, gibt es nur 3-Bet oder Fold. Ohne Position und mit Spielern hinter dir ist ein Call zu teuer.',
        ],
        scene: spotGrid('BTN gegen ein Open', { kind: 'vsOpen', hero: 'BTN', opener: 'CO' }),
        rule: 'Gegen ein Open: 3-Bet QQ+/AK und A5s/A4s. Call nur am BTN oder im BB.',
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Warum A5s und A4s bluffen',
        question: {
          prompt: 'Warum eignen sich gerade A5s und A4s als 3-Bet-Bluff?',
          options: ['Das Ass blockt AA und AK, und die Hand kann Nut Flush und Straight machen', 'Weil sie preflop Favorit gegen QQ sind', 'Weil niemand mit einem Ass rechnet'],
          correct: 0,
        },
        body: [
          'Wer nur mit QQ+ und AK 3-bettet, ist leicht zu lesen. Die Range braucht Bluffs, und die besten Bluffs sind Hände, die sonst folden müssten, aber Potenzial haben.',
          'A5s und A4s halten ein Ass: Damit sind AA und AK beim Gegner seltener. Wirst du gecallt, kannst du den Nut Flush oder die Wheel-Straight treffen.',
        ],
        rule: 'Gute Bluffs blocken die starken Hände des Gegners und haben Potenzial, wenn sie gecallt werden.',
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Big Blind: gegen späte Opens weit verteidigen',
        question: {
          prompt: 'Der BTN öffnet, du sitzt im BB mit K7s. Was sagt das Chart?',
          options: ['Call', '3-Bet', 'Fold'],
          correct: chartIndex({ kind: 'vsOpen', hero: 'BB', opener: 'BTN' }, 'K7s', ['Call', '3-Bet', 'Fold']),
        },
        body: [
          'Im Big Blind hast du schon 1 $ bezahlt und schließt die Action. Gegen ein Open von BTN oder SB, deren Ranges sehr weit sind, callst du zusätzlich:',
          `**${VS_OPEN_CHART.bbVsLateCall}**. Die 3-Bets bleiben dieselben.`,
          'Gegen frühe Positionen bleibt es bei der engen Call-Range: Deren Open-Ranges sind zu stark.',
        ],
        scene: spotGrid('BB gegen BTN-Open', { kind: 'vsOpen', hero: 'BB', opener: 'BTN' }),
        rule: 'Im BB gegen BTN oder SB weit callen, gegen frühe Positionen eng.',
        sources: ['Coach'],
      },
    ],
  },
  {
    id: 'm2-vs3bet',
    moduleId: 2,
    title: 'Gegen eine 3-Bet',
    minutes: 3,
    cards: [
      {
        kind: 'concept',
        title: '4-Bet, Call in Position oder Fold',
        question: {
          prompt: 'Du öffnest am CO mit AKo, der BB 3-bettet. Was sagt das Chart?',
          options: ['4-Bet', 'Call', 'Fold'],
          correct: chartIndex({ kind: 'vs3bet', hero: 'CO', threeBettor: 'BB' }, 'AKo', ['4-Bet', 'Call', 'Fold']),
        },
        body: [
          `**4-Bet:** ${VS_3BET_CHART.fourBet}. **Call, wenn du Position hast:** ${VS_3BET_CHART.callInPosition}. Alles andere foldet.`,
          'Das klingt eng, ist es auch: Eine 3-Bet-Range ist stark, und der Pot ist schon groß. Die meisten Hände, die du geöffnet hast, sind dagegen ein klarer Fold.',
        ],
        rule: `Gegen eine 3-Bet: 4-Bet ${VS_3BET_CHART.fourBet}; Call in Position ${VS_3BET_CHART.callInPosition}; Rest Fold.`,
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Ohne Position kein Call',
        question: {
          prompt: 'Du öffnest am CO mit JJ, der BTN 3-bettet. Was sagt das Chart?',
          options: ['Fold', 'Call', '4-Bet'],
          correct: chartIndex({ kind: 'vs3bet', hero: 'CO', threeBettor: 'BTN' }, 'JJ', ['Fold', 'Call', '4-Bet']),
        },
        body: [
          'Der Button handelt nach dem Flop hinter dir, du bist also out of position. Das vereinfachte Chart callt eine 3-Bet nur in Position, also wenn der 3-Bettor in den Blinds sitzt.',
          'Buben out of position zu folden fühlt sich tight an. Für den Anfang ist das Absicht: In großen Pots ohne Position passieren die teuersten Fehler.',
        ],
        rule: 'Eine 3-Bet callst du nur in Position, sonst 4-Bet oder Fold.',
        sources: ['Coach'],
      },
    ],
  },
  {
    id: 'm2-erklaeren',
    moduleId: 2,
    title: 'Erklär’s: Preflop',
    minutes: 2,
    cards: [
      {
        kind: 'teachback',
        title: 'Vom Chart zur Entscheidung',
        task: 'Erkläre in 60 Sekunden, wie du preflop entscheidest: first in, gegen ein Open und gegen eine 3-Bet.',
        checklist: [
          'First in: Raise auf 2,50 $ oder Fold, nie limpen',
          'Je später die Position, desto weiter die Range (UTG eng, BTN am weitesten)',
          'Gegen ein Open: 3-Bet QQ+/AK für Value, A5s/A4s als Bluff',
          'Call gegen ein Open nur am BTN oder im BB',
          'Gegen eine 3-Bet: 4-Bet QQ+/AK, Call nur in Position',
          'Combos: Paar 6, suited 4, offsuit 12',
        ],
        sources: ['Coach', 'MIT L4'],
      },
    ],
  },
]

// ---------- Drills ----------

const RAISE_LABEL: Record<PreflopSpot['kind'], string> = { rfi: 'Raise 2,50 $', vsOpen: '3-Bet', vs3bet: '4-Bet' }

function makeSpot(rng: Rng, kind: PreflopSpot['kind']): PreflopSpot {
  if (kind === 'rfi') return { kind, hero: pick(rng, OPEN_POS) }
  if (kind === 'vsOpen') {
    const opener = pick(rng, OPEN_POS)
    const later = PREFLOP.slice(PREFLOP.indexOf(opener) + 1)
    // Häufiger die Plätze, an denen es alle drei Optionen gibt.
    const callers = later.filter((p) => p === 'BTN' || p === 'BB')
    return { kind, opener, hero: rng() < 0.6 ? pick(rng, callers) : pick(rng, later) }
  }
  const hero = pick(rng, OPEN_POS)
  return { kind, hero, threeBettor: pick(rng, PREFLOP.slice(PREFLOP.indexOf(hero) + 1)) }
}

function pickHand(rng: Rng, spot: PreflopSpot, borderShare: number): HandClass {
  const r = spotRanges(spot)
  const played = [...r.raise, ...r.call]
  // Gegen eine 3-Bet hat Hero selbst geöffnet: nur Hände aus der eigenen Open-Range.
  const pool = spot.kind === 'vs3bet' ? [...rfi(spot.hero)] : spot.kind === 'vsOpen' ? [...rfi('BTN')] : [...ALL_CLASSES]
  const border = pool.filter((cls) => isBorderline(spot, cls))
  const x = rng()
  if (x < borderShare && border.length) return pick(rng, border)
  if (x < borderShare + 0.3) return pick(rng, played.filter((cls) => pool.includes(cls)))
  return pick(rng, pool)
}

function spotScene(spot: PreflopSpot, cards: readonly Card[]): Scene {
  const detail: Partial<Record<Position, Omit<SceneSeat, 'pos'>>> = {}
  const fold = (p: Position): void => void (detail[p] = { folded: true, action: 'Fold' })
  if (spot.kind === 'rfi') {
    PREFLOP.slice(0, PREFLOP.indexOf(spot.hero)).forEach(fold)
  } else if (spot.kind === 'vsOpen') {
    PREFLOP.slice(0, PREFLOP.indexOf(spot.hero)).forEach(fold)
    detail[spot.opener] = { action: 'Raise 2,50 $' }
  } else {
    PREFLOP.filter((p) => p !== spot.hero && p !== spot.threeBettor).forEach(fold)
    detail[spot.hero] = { action: 'Raise 2,50 $' }
    detail[spot.threeBettor] = { action: '3-Bet' }
  }
  return { seats: seats(spot.hero, detail), hands: [{ label: `Du · ${spot.hero}`, cards: [...cards] }] }
}

function spotPrompt(spot: PreflopSpot): string {
  if (spot.kind === 'rfi') return spot.hero === 'UTG' ? 'Du bist UTG als Erster dran. Was machst du?' : `Alle folden zu dir ${AT[spot.hero]}. Was machst du?`
  if (spot.kind === 'vsOpen') return `${spot.opener} öffnet auf 2,50 $. Was machst du ${AT[spot.hero]}?`
  return `Du öffnest ${AT[spot.hero]} auf 2,50 $, ${spot.threeBettor} 3-bettet. Was machst du?`
}

function spotExplain(spot: PreflopSpot, cls: HandClass, chosen: string | null): string {
  const dec = chartDecision(spot, cls)
  let text: string
  if (spot.kind === 'rfi') {
    const token = chartToken(RFI_CHART[spot.hero], cls)
    if (dec.action === 'raise') {
      text = `${cls} gehört ${AT[spot.hero]} zur Open-Range (${openPct(spot.hero)} % der Hände${token ? `, Eintrag ${token}` : ''}).`
    } else {
      text = `${cls} ist ${AT[spot.hero]} zu schwach. ${token ? `Auf dieser Linie öffnest du erst ${token}.` : 'Hände dieser Art öffnest du hier gar nicht.'}`
    }
    if (chosen === 'call') text += ' Gelimpt wird nie: first in gilt Raise oder Fold.'
  } else if (spot.kind === 'vsOpen') {
    const canCall = spot.hero === 'BTN' || spot.hero === 'BB'
    if (dec.kind === 'value') text = `${cls} ist eine 3-Bet für Value (${VS_OPEN_CHART.threeBetValue}).`
    else if (dec.kind === 'bluff') text = `${cls} ist einer der beiden 3-Bet-Bluffs (${VS_OPEN_CHART.threeBetBluff}): Das Ass blockt AA und AK, und die Hand bleibt spielbar, wenn du gecallt wirst.`
    else if (dec.action === 'call') {
      const late = spot.hero === 'BB' && (spot.opener === 'BTN' || spot.opener === 'SB')
      text = spot.hero === 'BTN'
        ? `Am BTN callst du ${VS_OPEN_CHART.call}, denn du hast nach dem Flop Position.`
        : `Im BB schließt du die Action${late ? ` und verteidigst gegen ein ${spot.opener}-Open weit` : ''}: ${cls} ist ein Call.`
    } else if (canCall) {
      text = `${cls} liegt ${AT[spot.hero]} gegen ein ${spot.opener}-Open außerhalb von Call- und 3-Bet-Range.`
    } else {
      text = `${AT[spot.hero].replace(/^./, (x) => x.toUpperCase())} gibt es gegen ein Open nur 3-Bet (${VS_OPEN_CHART.threeBetValue}, ${VS_OPEN_CHART.threeBetBluff}) oder Fold. Gecallt wird nur am BTN und im BB.`
    }
  } else {
    const ip = isInPosition(spot.hero, spot.threeBettor)
    if (dec.action === 'raise') text = `Gegen eine 3-Bet 4-bettest du ${VS_3BET_CHART.fourBet}.`
    else if (dec.action === 'call') text = `Du hast Position auf ${spot.threeBettor}: In Position callst du ${VS_3BET_CHART.callInPosition}.`
    else if (ip) text = `${cls} ist gegen eine 3-Bet zu schwach: 4-Bet ${VS_3BET_CHART.fourBet}, Call ${VS_3BET_CHART.callInPosition}, der Rest foldet.`
    else text = `${spot.threeBettor} handelt nach dem Flop hinter dir. Out of position callt das Chart keine 3-Bet: 4-Bet ${VS_3BET_CHART.fourBet} oder Fold.`
  }
  if (dec.borderline) text += ' Grenzhand direkt an der Kante der Range: Eine Abweichung kostet hier wenig.'
  return text
}

const SPOT_CONCEPT: Record<PreflopSpot['kind'], string> = { rfi: 'm2-rfi', vsOpen: 'm2-vsopen', vs3bet: 'm2-vs3bet' }

function spotItem(rng: Rng, spot: PreflopSpot, cls: HandClass): ItemBody {
  const dec = chartDecision(spot, cls)
  const near = nearAction(spot, cls)
  return choice({
    prompt: spotPrompt(spot),
    scene: spotScene(spot, comboOf(rng, cls)),
    options: [
      { id: 'fold', label: 'Fold', hotkey: 'f' },
      { id: 'call', label: spot.kind === 'rfi' ? 'Call (Limp)' : 'Call', hotkey: 'c' },
      { id: 'raise', label: RAISE_LABEL[spot.kind], hotkey: 'r' },
    ],
    correct: dec.action,
    acceptable: near ? [near] : [],
    headline: dec.label,
    explain: (chosen) => spotExplain(spot, cls, chosen),
    concepts: [SPOT_CONCEPT[spot.kind]],
  })
}

const rapid: DrillType = {
  id: 'm2-rapid',
  moduleId: 2,
  title: 'Preflop Rapid-Fire',
  goal: 'Fold, Call oder Raise: jede Preflop-Entscheidung chartgenau und schnell.',
  levels: ['Nur Open-Raise (first in)', 'Open-Raise und Reaktion auf ein Open', 'Dazu 3-Bet-Spots und viele Grenzhände'],
  concepts: ['m2-rfi', 'm2-vsopen', 'm2-vs3bet'],
  context: 'cash',
  sources: ['Coach'],
  feedbackTemplate: 'Raise. {Hand} gehört {Position} zur Open-Range (X % der Hände).',
  speedTargetMs: 4000,
  testTimeMs: 20_000,
  generate(rng, d) {
    const x = rng()
    const kind: PreflopSpot['kind'] = d === 1 ? 'rfi' : d === 2 ? (x < 0.5 ? 'rfi' : 'vsOpen') : x < 0.3 ? 'rfi' : x < 0.7 ? 'vsOpen' : 'vs3bet'
    const spot = makeSpot(rng, kind)
    return spotItem(rng, spot, pickHand(rng, spot, [0.25, 0.4, 0.55][d - 1]))
  },
}

const painter: DrillType = {
  id: 'm2-painter',
  moduleId: 2,
  title: 'Range-Painter',
  goal: 'Die Open-Ranges aus dem Gedächtnis ins 13×13-Grid malen.',
  levels: ['UTG und HJ, ab 80 % Übereinstimmung richtig', 'CO und SB, ab 85 %', 'BTN und die BB-Verteidigung gegen den BTN, ab 90 %'],
  concepts: ['m2-rfi'],
  context: 'cash',
  sources: ['Coach'],
  feedbackTemplate: 'X % Übereinstimmung. {Position} öffnet {Range} ({Combos} Combos, {Prozent} %).',
  testTimeMs: 150_000,
  sessionLength: 5,
  generate(rng, d) {
    const hint = 'Klicken und ziehen. Diagonale = Paare, rechts oben suited, links unten offsuit.'
    const passScore = [0.8, 0.85, 0.9][d - 1]
    if (d === 3 && rng() < 0.5) {
      const spot: PreflopSpot = { kind: 'vsOpen', hero: 'BB', opener: 'BTN' }
      const r = spotRanges(spot)
      const target = new Set([...r.raise, ...r.call])
      return grid({
        prompt: 'Der BTN öffnet. Male alle Hände, die du im BB spielst (Call und 3-Bet).',
        hint,
        target,
        title: 'BB gegen BTN-Open: gespielte Hände',
        passScore,
        explain: `Gegen ein BTN-Open verteidigst du im BB ${pctOf(target)} % der Hände. 3-Bet: ${VS_OPEN_CHART.threeBetValue}, ${VS_OPEN_CHART.threeBetBluff}. Call: ${VS_OPEN_CHART.bbVsLateCall}.`,
        concepts: ['m2-vsopen'],
      })
    }
    const pos: OpenPosition = d === 1 ? pick(rng, ['UTG', 'HJ']) : d === 2 ? pick(rng, ['CO', 'SB']) : 'BTN'
    const target = rfi(pos)
    return grid({
      prompt: `Male die Open-Raise-Range ${AT[pos]} (first in, 2,50 $).`,
      hint,
      target,
      title: `${pos} · Open-Raise`,
      passScore,
      explain: `${pos} öffnet ${RFI_CHART[pos]}. Das sind ${countCombos(target)} Combos oder ${pctOf(target)} % der Hände. Fehlende und zu viel gemalte Combos kosten gleich viel.`,
    })
  },
}

/** Zerlegt eine Range in „Paare × 6 + suited × 4 + offsuit × 12“. */
function breakdown(range: ReadonlySet<HandClass>): string {
  const pairs = [...range].filter(isPair).length
  const suited = [...range].filter((x) => !isPair(x) && isSuited(x)).length
  const offsuit = range.size - pairs - suited
  const parts = [
    pairs ? `${pairs} Paar${pairs > 1 ? 'e' : ''} × 6 = ${pairs * 6}` : '',
    suited ? `${suited} suited × 4 = ${suited * 4}` : '',
    offsuit ? `${offsuit} offsuit × 12 = ${offsuit * 12}` : '',
  ].filter(Boolean)
  return `${parts.join(', ')}${parts.length > 1 ? `, zusammen ${countCombos(range)}` : ''}.`
}

const EASY_TOKENS = ['AA', 'AKs', 'AKo', 'AK', 'QQ+', 'JJ+', 'AQs+', 'KQ', 'TT', 'A5s', 'T9s', 'KQo', '22-55', 'AQ+']
const PAIR_TOKENS = ['TT+', '77+', '22-66', '55+', 'JJ+', '88-JJ']
const SUITED_TOKENS = ['AKs', 'AQs+', 'ATs+', 'KQs', 'A2s-A5s', 'K9s+', 'QTs+', 'JTs', 'T9s']
const OFFSUIT_TOKENS = ['AKo', 'AQo+', 'AJo+', 'KQo', 'KJo+']
const VALUE_TOKENS = ['AA', 'KK', 'QQ+', 'AK', 'AKs', 'AA, KK, AK', 'JJ+, AK', 'AQ+', 'KK+', 'AA, AK']

const randomRange = (rng: Rng, tokens: number): string =>
  [pick(rng, PAIR_TOKENS), pick(rng, SUITED_TOKENS), pick(rng, OFFSUIT_TOKENS), pick(rng, SUITED_TOKENS)]
    .filter((t, i, all) => all.indexOf(t) === i)
    .slice(0, tokens)
    .join(', ')

const combos: DrillType = {
  id: 'm2-combos',
  moduleId: 2,
  title: 'Combo-Counter',
  goal: 'Combos einer Hand oder Range im Kopf zählen, auch mit Card Removal.',
  levels: ['Einzelne Hände und einfache Einträge', 'Ranges aus mehreren Einträgen', 'Mit Card Removal: Karten in deiner Hand und auf dem Board'],
  concepts: ['m2-combos'],
  context: 'cash',
  sources: ['Coach', 'MIT L4'],
  feedbackTemplate: '62 Combos. 5 Paare × 6 = 30, 2 × 16 = 32.',
  speedTargetMs: 10_000,
  testTimeMs: 60_000,
  generate(rng, d) {
    if (d < 3) {
      const text = d === 1 ? pick(rng, EASY_TOKENS) : randomRange(rng, randRange(rng, 2, 3))
      const range = parseRange(text)
      const classes = [...range]
      return numeric({
        prompt: `Wie viele Combos hat „${text}“?`,
        // Eine Combo als Beispiel: zwei konkrete Karten. Gesucht ist, wie viele solche Paare es gibt.
        scene: { hands: [{ label: 'Eine der Combos', cards: highFirst(comboOf(rng, pick(rng, classes))) }] },
        unit: 'Combos',
        hint: 'Paar 6 · suited 4 · offsuit 12',
        answer: countCombos(range),
        tolerance: 0,
        nearTolerance: d === 2 ? 2 : 0,
        explain: breakdown(range),
        // Auflösung: wenige Combos einzeln als Kartenpaare, größere Ranges als Raster.
        reveal: countCombos(range) <= 24 ? { groups: classes.map((cls) => comboGroup(cls)) } : { grid: { title: `„${text}“ im Raster`, classes } },
      })
    }
    const spot = until(
      () => {
        const text = pick(rng, VALUE_TOKENS)
        const dead = deal(rng, rng() < 0.5 ? 2 : 5)
        const range = parseRange(text)
        return { text, dead, range, left: rangeCombos(range, dead).length }
      },
      (s) => s.left < countCombos(s.range) && s.left > 0,
    )
    const hero = spot.dead.slice(0, 2)
    const board = spot.dead.slice(2)
    const detail = [...spot.range]
      .map((cls) => ({ cls, left: classCombos(cls).filter(([a, b]) => !spot.dead.includes(a) && !spot.dead.includes(b)).length }))
      .filter((x) => x.left < comboCount(x.cls))
      .map((x) => `${x.cls} ${x.left} statt ${comboCount(x.cls)}`)
      .join(', ')
    return numeric({
      prompt: `Card Removal: Wie viele Combos von „${spot.text}“ kann dein Gegner noch haben?`,
      scene: { hands: [{ label: 'Deine Hand', cards: hero }], board: board.length ? board : undefined },
      unit: 'Combos',
      answer: spot.left,
      tolerance: 0,
      nearTolerance: 1,
      explain: `Sichtbare Karten streichen Combos: ${detail}. Ohne Card Removal wären es ${countCombos(spot.range)}.`,
      sources: ['MIT L8', 'Coach'],
      // Auflösung: die betroffenen Hände als Kartenpaare; gestrichen ist, was eine sichtbare Karte bräuchte.
      reveal: {
        groups: [...spot.range]
          .filter((cls) => classCombos(cls).some(([a, b]) => spot.dead.includes(a) || spot.dead.includes(b)))
          .map((cls) => comboGroup(cls, spot.dead)),
      },
    })
  },
}

const sklansky: DrillType = {
  id: 'm2-sklansky',
  moduleId: 2,
  title: 'Sklansky-Sortierer',
  goal: 'Die zehn stärksten Starthände in die richtige Reihenfolge bringen.',
  levels: ['Drei Hände mit klarem Abstand', 'Vier Hände', 'Sechs Hände, auch direkte Nachbarn'],
  concepts: ['m2-staerke'],
  context: 'cash',
  sources: ['MIT L4'],
  feedbackTemplate: 'AA > AKs > QQ. Sklansky-Top-10: …',
  speedTargetMs: 8000,
  testTimeMs: 45_000,
  generate(rng, d) {
    const n = [3, 4, 6][d - 1]
    const picked = until(
      () => sample(rng, SKLANSKY_TOP10, n).sort((a, b) => SKLANSKY_TOP10.indexOf(a) - SKLANSKY_TOP10.indexOf(b)),
      // Stufe 1: keine direkten Nachbarn in der Liste.
      (hs) => d > 1 || hs.every((h, i) => i === 0 || SKLANSKY_TOP10.indexOf(h) - SKLANSKY_TOP10.indexOf(hs[i - 1]) >= 2),
    )
    return order({
      prompt: 'Sortiere von stark nach schwach (Sklansky-Rangliste).',
      ordered: picked.map((h) => ({ id: h, label: h, cards: [...comboOf(rng, h)] })),
      hint: 'Klicke die Hände in der richtigen Reihenfolge an, die stärkste zuerst.',
      explain: `Sklansky-Top-10: ${SKLANSKY_TOP10.join(', ')}.`,
      rng,
    })
  },
}

const percent: DrillType = {
  id: 'm2-percent',
  moduleId: 2,
  title: 'Range-%-Schätzer',
  goal: 'Zu jeder Range sofort wissen, wie viel Prozent aller Hände sie umfasst.',
  levels: ['Die vier Merk-Ranges', 'Die Open-Ranges der fünf Positionen (±3 Punkte)', 'Beliebige Ranges (±2 Punkte)'],
  concepts: ['m2-prozent', 'm2-combos'],
  context: 'cash',
  sources: ['MIT L4', 'Coach'],
  feedbackTemplate: '10 %. 55+, AT+ = 124 Combos von 1.326 = 9,35 %.',
  speedTargetMs: 8000,
  testTimeMs: 60_000,
  generate(rng, d) {
    if (d === 1) {
      const m = pick(rng, MERK_RANGES)
      const range = parseRange(m.text)
      const reverse = rng() < 0.5
      return choice({
        prompt: reverse ? `Welche Range entspricht ungefähr ${m.approx} % aller Starthände?` : `Wie viel Prozent aller Starthände sind ungefähr „${m.text}“?`,
        // Die Range als Raster, ohne Combo-Zahl, denn die ist gefragt. Umgekehrt gefragt kommt das Raster erst in der Auflösung.
        scene: reverse ? undefined : { grid: { title: `„${m.text}“ im Raster`, classes: [...range], hideStats: true } },
        reveal: reverse ? { grid: { title: `„${m.text}“ im Raster`, classes: [...range] } } : undefined,
        options: MERK_RANGES.map((x) => ({ id: String(x.approx), label: reverse ? x.text : `≈ ${x.approx} %` })),
        correct: String(m.approx),
        headline: reverse ? m.text : `≈ ${m.approx} %`,
        explain: `${m.text} = ${countCombos(range)} Combos von ${num(TOTAL_COMBOS)}. ${breakdown(range)}`,
        ruleCheck: {
          rule: 'Merkwert',
          ruleValue: `${m.approx} %`,
          exactValue: `${pctOf(range, 2)} %`,
          flips: false,
          note: 'Zum Abschätzen am Tisch reicht der Merkwert; die App zählt immer exakt per Combo.',
        },
        sources: ['MIT L4'],
      })
    }
    if (d === 2) {
      const pos = pick(rng, OPEN_POS)
      const range = rfi(pos)
      return numeric({
        prompt: `Wie viel Prozent aller Hände öffnest du ${AT[pos]}?`,
        unit: '%',
        hint: 'Schätzen genügt: ±3 Prozentpunkte',
        answer: Math.round(rangePercent(range) * 10) / 10,
        tolerance: 3,
        nearTolerance: 6,
        explain: `${pos} öffnet ${RFI_CHART[pos]}: ${countCombos(range)} Combos von ${num(TOTAL_COMBOS)} = ${pctOf(range)} %.`,
        concepts: ['m2-prozent', 'm2-rfi'],
        sources: ['Coach'],
        reveal: { grid: { title: `Open-Range ${pos}`, classes: [...range] } },
      })
    }
    const text = randomRange(rng, randRange(rng, 2, 4))
    const range = parseRange(text)
    return numeric({
      prompt: `Wie viel Prozent aller Starthände sind „${text}“?`,
      scene: { grid: { title: `„${text}“ im Raster`, classes: [...range], hideStats: true } },
      unit: '%',
      hint: `Combos zählen und durch ${num(TOTAL_COMBOS)} teilen: ±2 Prozentpunkte`,
      answer: Math.round(rangePercent(range) * 10) / 10,
      tolerance: 2,
      nearTolerance: 4,
      explain: `${breakdown(range)} ${countCombos(range)} / ${num(TOTAL_COMBOS)} = ${pctOf(range)} %.`,
    })
  },
}

type Read = 'fold' | 'call' | 'none'
const READ_TEXT: Record<Read, string> = { fold: 'folden zu viel gegen Steals', call: 'callen zu viel', none: 'sind unbekannt' }
const READ_INFO: Record<Read, string> = { fold: 'foldet zu viel', call: 'callt zu viel', none: 'unbekannt' }

const exploit: DrillType = {
  id: 'm2-exploit',
  moduleId: 2,
  title: 'Exploit-Open',
  goal: 'Open-Ranges an die Blinds anpassen, aber nur an den Rändern.',
  levels: ['Viele klare Hände: Die Range bleibt, wie sie ist', 'Vor allem Grenzhände mit klarem Read', 'Grenzhände, auch ohne Read'],
  concepts: ['m2-exploit', 'm2-rfi'],
  context: 'cash',
  sources: ['MIT L8', 'Coach'],
  feedbackTemplate: 'Raise. Die Blinds folden zu viel: Die knapp nicht gespielte Hand wird zum Steal.',
  advanced: true,
  speedTargetMs: 6000,
  testTimeMs: 30_000,
  generate(rng, d) {
    const hero = pick(rng, ['CO', 'BTN', 'SB'] as const)
    const spot: PreflopSpot = { kind: 'rfi', hero }
    const range = rfi(hero)
    const border = rng() < [0.4, 0.75, 0.85][d - 1]
    const read: Read = d === 3 && rng() < 0.3 ? 'none' : pick(rng, ['fold', 'call'] as const)
    const cls = pick(rng, ALL_CLASSES.filter((x) => isBorderline(spot, x) === border))
    const inRange = range.has(cls)
    let correct: 'fold' | 'raise' = inRange ? 'raise' : 'fold'
    let acceptable: string[] = []
    let why: string
    if (!border) {
      why = inRange
        ? `${cls} ist ${AT[hero]} ein klares Open, egal wie die Blinds spielen. Angepasst wird nur an den Rändern der Range.`
        : `${cls} ist ${AT[hero]} klar zu schwach. Auch gegen Blinds, die zu viel folden, erweiterst du nur um die Hände knapp außerhalb der Range.`
    } else if (read === 'none') {
      why = `Ohne Read spielst du das Chart: ${cls} ist ${inRange ? 'die schwächste gespielte Hand ihrer Linie, also Raise' : 'knapp draußen, also Fold'}.`
    } else if (inRange && read === 'call') {
      correct = 'fold'
      acceptable = ['raise']
      why = `${cls} ist ein Open an der Kante und lebt von Fold Equity. Gegen Blinds, die zu viel callen, fällt genau die weg: mehr Value, weniger Bluffs, also die schwächsten Opens streichen.`
    } else if (!inRange && read === 'fold') {
      correct = 'raise'
      acceptable = ['fold']
      why = `${cls} liegt knapp außerhalb der Range. Gegen Blinds, die zu viel folden, wird die Hand zum profitablen Steal: mehr bluffen, aber nur an den Rändern.`
    } else {
      why = inRange
        ? `${cls} gehört zur Range, und die Blinds folden zu viel: Der Steal wird noch besser. Raise.`
        : `${cls} ist schon im Chart ein Fold, und gegen Blinds, die zu viel callen, erst recht: Ohne Fold Equity bleibt wenig übrig.`
    }
    const blinds: Partial<Record<Position, Omit<SceneSeat, 'pos'>>> = {}
    PREFLOP.slice(0, PREFLOP.indexOf(hero)).forEach((p) => (blinds[p] = { folded: true, action: 'Fold' }))
    if (hero !== 'SB') blinds.SB = { info: READ_INFO[read] }
    blinds.BB = { info: READ_INFO[read] }
    return choice({
      prompt: `Alle folden zu dir ${AT[hero]}. ${hero === 'SB' ? 'Der Big Blind' : 'Die Blinds'} ${hero === 'SB' ? READ_TEXT[read].replace('folden', 'foldet').replace('callen', 'callt').replace('sind', 'ist') : READ_TEXT[read]}. Was machst du?`,
      scene: { seats: seats(hero, blinds), hands: [{ label: `Du · ${hero}`, cards: [...comboOf(rng, cls)] }] },
      options: [
        { id: 'fold', label: 'Fold', hotkey: 'f' },
        { id: 'raise', label: 'Raise 2,50 $', hotkey: 'r' },
      ],
      correct,
      acceptable,
      explain: `${why} Vereinfachte Heuristik, kein Solver.`,
    })
  },
}

export const drills: DrillType[] = [rapid, painter, combos, sklansky, percent, exploit]
export const tools: NonNullable<ModuleDef['tools']> = []
