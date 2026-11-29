import { type DrawOuts, drawOuts, isPaired, maxSuitCount, winningRivers } from '../../engine/analysis'
import { type Card, RANK_CHARS, makeCard, parseCards, rankOf, suitOf } from '../../engine/cards'
import { HIGH_CARD, PAIR, STRAIGHT, categoryOf, evaluate } from '../../engine/evaluator'
import {
  breakEvenFoldPct, callEv, ev, impliedOddsNeeded, outsExact, outsRule, potOdds, semiBluffEv, semiBluffExactFoldPct,
  semiBluffRuleFoldPct,
} from '../../engine/math'
import { parseRange, rangeCombos } from '../../engine/ranges'
import { type Rng, pick, randRange, sample } from '../../engine/rng'
import { choice, numeric } from '../build'
import { num, pct, signed, signedUsd, usd } from '../format'
import { RANK_NAMES, deal, handScene, pretty, riverExample, until } from '../gen'
import type { CardGroup, Concept, DrillType, Lesson, ModuleDef, Scene } from '../types'

/** Modul 3, Mathematik & EV [MIT L3]. Beträge in den Drills sind Dollar. */
export const concepts: Concept[] = [
  { id: 'm3-outs', moduleId: 3, title: 'Outs zählen' },
  { id: 'm3-potodds', moduleId: 3, title: 'Pot Odds' },
  { id: 'm3-callfold', moduleId: 3, title: 'Call oder Fold' },
  { id: 'm3-ev', moduleId: 3, title: 'Erwartungswert (EV)' },
  { id: 'm3-implied', moduleId: 3, title: 'Implied Odds' },
  { id: 'm3-foldequity', moduleId: 3, title: 'Fold Equity' },
  { id: 'm3-semibluff', moduleId: 3, title: 'Semi-Bluff' },
]

const needAt = (betOverPot: number): string => pct(potOdds(1, betOverPot), betOverPot === 2 / 3 ? 1 : 0)
const foldAt = (betOverPot: number): string => pct(breakEvenFoldPct(betOverPot, 1))
const outsRow = (o: number): string =>
  `**${o} Outs:** eine Karte ${pct(outsRule(o, 1))} (exakt ${pct(outsExact(o, 46, 1), 1)}), zwei Karten ${pct(outsRule(o, 2))} (exakt ${pct(outsExact(o, 47, 2), 1)})`

// Semi-Bluff-Beispiel der MIT-Folien: Bet 450 in Pot 775 mit 16 % Win%.
const SB = { pot: 775, bet: 450, win: 0.16 }
const sbCalled = ev(SB.win, SB.pot + SB.bet, SB.bet)

/**
 * Bild zu einem Rechenbeispiel: Hand und Board, dazu die Outs auf Straight oder Flush als Karten.
 * (Steht vor den Lektionen, weil diese beim Laden des Moduls gebaut werden.)
 */
function exampleScene(hole: string, board: string, outs: CardGroup[] | 'draw' = 'draw'): Scene {
  const h = parseCards(hole)
  const b = parseCards(board)
  const sorted = (cards: readonly Card[]): Card[] => [...cards].sort((x, y) => rankOf(y) - rankOf(x) || suitOf(y) - suitOf(x))
  const d = drawOuts(h, b)
  const groups: CardGroup[] =
    outs !== 'draw'
      ? outs
      : [
          ...(d.flush.length ? [{ label: 'Outs zum Flush', note: `${d.flush.length} Karten`, cards: sorted(d.flush) }] : []),
          ...(d.straight.length ? [{ label: 'Outs zur Straight', note: `${d.straight.length} Karten`, cards: sorted(d.straight) }] : []),
        ]
  return { hands: [{ label: 'Du', cards: h }], board: b, groups }
}

export const lessons: Lesson[] = [
  {
    id: 'm3-potodds',
    moduleId: 3,
    title: 'Pot Odds',
    minutes: 6,
    cards: [
      {
        kind: 'concept',
        title: 'Was kostet der Call, was gibt es zu gewinnen?',
        question: {
          prompt: 'Im Pot liegen 100, dein Gegner bettet 50. Wie viel Equity brauchst du mindestens für einen Call?',
          options: ['25 %', '33 %', '50 %', '20 %'],
          correct: 0,
        },
        body: [
          'Du zahlst den Call und spielst dafür um den **Endpot**: Pot + Bet + dein Call. Die nötige Equity ist dein Anteil daran: **Call / (Pot + Bet + Call)**.',
          'Hier: 50 / (100 + 50 + 50) = 25 %. Gewinnst du öfter als jedes vierte Mal, verdient der Call Geld, egal wie die einzelne Hand ausgeht.',
        ],
        rule: 'Call, wenn deine Gewinnchance größer ist als Call / (Pot + Bet + Call).',
        sources: ['MIT L3'],
      },
      {
        kind: 'worked',
        title: 'Flush Draw gegen ein All-in',
        intro: 'Du hältst A♥ T♥, der Flop ist 8♥ 3♥ K♣. Im Pot liegen 380, dein Gegner geht für 370 all-in.',
        scene: exampleScene('Ah Th', '8h 3h Kc'),
        steps: [
          { label: 'Endpot nach deinem Call', calc: '380 + 370 + 370', result: '1.120' },
          { label: 'Nötige Equity', calc: '370 / 1.120', result: pct(potOdds(380, 370)) },
          { label: 'Deine Trefferchance: 9 Outs, zwei Karten kommen noch', calc: '9 × 4 %', result: `${pct(outsRule(9, 2))} (exakt ${pct(outsExact(9, 47, 2), 1)})` },
          { label: 'Vergleich', calc: `${pct(outsRule(9, 2))} > ${pct(potOdds(380, 370))}`, result: 'Call' },
        ],
        rule: 'Erst den Endpot bilden, dann den Call dadurch teilen.',
        sources: ['MIT L3'],
      },
      {
        kind: 'worked',
        title: 'Jetzt du',
        intro: 'Du hältst 9♠ 8♠, der Flop ist A♠ 4♠ K♦: Flush Draw mit 9 Outs. Im Pot liegen 200, dein Gegner geht für 100 all-in.',
        scene: exampleScene('9s 8s', 'As 4s Kd'),
        steps: [
          { label: 'Endpot nach deinem Call', calc: '200 + 100 + 100', result: '400', blank: { answer: 400, tolerance: 0, unit: 'Chips' } },
          { label: 'Nötige Equity', calc: '100 / 400', result: '25 %', blank: { answer: 25, tolerance: 1, unit: '%' } },
          { label: 'Trefferchance nach 4er-Regel', calc: '9 × 4 %', result: '36 %', blank: { answer: 36, tolerance: 1, unit: '%' } },
          { label: 'Vergleich', calc: '36 % > 25 %', result: 'Call' },
        ],
        rule: 'Trefferchance über der nötigen Equity: Call.',
        sources: ['MIT L3'],
      },
      {
        kind: 'concept',
        title: 'Schnellwerte nach Bet-Größe',
        question: { prompt: 'Dein Gegner bettet genau den Pot. Wie viel Equity brauchst du?', options: ['33 %', '50 %', '25 %', '40 %'], correct: 0 },
        body: [
          'Die häufigsten Bet-Größen musst du nicht jedes Mal rechnen:',
          `**⅓ Pot** → ${needAt(1 / 3)} · **½ Pot** → ${needAt(0.5)} · **⅔ Pot** → ${needAt(2 / 3)} · **Pot** → ${needAt(1)} · **2× Pot** → ${needAt(2)}`,
          'Je größer die Bet im Verhältnis zum Pot, desto mehr Equity brauchst du.',
        ],
        rule: `Halber Pot ${needAt(0.5)}, voller Pot ${needAt(1)}, doppelter Pot ${needAt(2)}.`,
        sources: ['MIT L3'],
      },
    ],
  },
  {
    id: 'm3-outs',
    moduleId: 3,
    title: 'Outs und Trefferchancen',
    minutes: 5,
    cards: [
      {
        kind: 'concept',
        title: 'Outs zählen',
        question: { prompt: 'Du hast vier Karten einer Farbe. Wie viele Outs hast du auf den Flush?', options: ['9', '8', '13', '4'], correct: 0 },
        body: [
          'Ein **Out** ist eine Karte, die deine Hand zur vermutlich besten macht. Jede Farbe hat 13 Karten, vier siehst du schon: Es bleiben 9.',
          'Die wichtigsten Draws: **Flush Draw 9** · **Open-Ended Straight Draw 8** · **Gutshot 4** · **zwei Overcards 6** (auf ein Paar) · **Pocket Pair auf ein Set 2**.',
          'Bei Kombinationen nichts doppelt zählen: Flush Draw plus Open-Ender sind 9 + 8 − 2 = 15 Outs, weil zwei Straight-Karten zugleich Flush-Karten sind.',
        ],
        rule: 'Flush Draw 9, Open-Ender 8, Gutshot 4 Outs.',
        sources: ['MIT L3'],
      },
      {
        kind: 'concept',
        title: 'Die 2er- und 4er-Regel',
        question: {
          prompt: 'Flush Draw am Turn, es kommt noch eine Karte. Wie groß ist deine Trefferchance nach Faustregel?',
          options: ['18 %', '36 %', '9 %', '25 %'],
          correct: 0,
        },
        body: [
          'Jedes Out ist pro Karte etwa **2 %** wert. Kommt noch eine Karte: Outs × 2. Kommen noch zwei und du siehst sicher beide: Outs × 4.',
          outsRow(4),
          outsRow(8),
          outsRow(9),
          outsRow(15),
          'Mit vielen Outs überschätzt die 4er-Regel deutlich. Bei knappen Entscheidungen lohnt der exakte Wert.',
        ],
        rule: 'Etwa 2 % pro Out pro Karte: am Turn × 2, am Flop mit zwei Karten × 4.',
        sources: ['MIT L3'],
      },
      {
        kind: 'concept',
        title: 'Siehst du wirklich beide Karten?',
        question: {
          prompt: 'Flop: Dein Gegner bettet, ihr habt beide noch viel dahinter. Womit rechnest du?',
          options: ['Mit einer Karte (× 2), denn am Turn kann er wieder betten', 'Mit zwei Karten (× 4), es kommen ja noch zwei', 'Mit dem Durchschnitt aus beiden'],
          correct: 0,
        },
        body: [
          'Die 4er-Regel gilt nur, wenn du Turn und River garantiert siehst, also bei einem All-in. Sonst kostet der Turn noch einmal Geld, und dein Call am Flop kauft dir nur eine Karte.',
          'Zu oft anzunehmen, man sehe beide Karten, ist einer der häufigsten Rechenfehler.',
        ],
        rule: 'Die 4er-Regel gilt nur, wenn du garantiert Turn und River siehst.',
        sources: ['MIT L3'],
      },
    ],
  },
  {
    id: 'm3-ev',
    moduleId: 3,
    title: 'Erwartungswert',
    minutes: 5,
    cards: [
      {
        kind: 'concept',
        title: 'Was eine Entscheidung im Schnitt bringt',
        question: {
          prompt: 'Du gewinnst in 30 % der Fälle 100 und verlierst in 70 % der Fälle 40. Wie hoch ist dein EV?',
          options: ['+2', '+30', '−28', '0'],
          correct: 0,
        },
        body: [
          'Der **Expected Value** ist der Durchschnitt über sehr viele Wiederholungen: **EV = Win% × WinAmt − Lose% × LoseAmt**.',
          'Hier: 30 % × 100 − 70 % × 40 = 30 − 28 = +2. Du verlierst meistens und machst trotzdem Gewinn, weil die Gewinne groß genug sind.',
          'Gute Spieler bewerten ihre Entscheidung nach dem EV, nicht nach dem Ausgang der einen Hand.',
        ],
        rule: 'EV = Win% × WinAmt − Lose% × LoseAmt. Positiv heißt: machen.',
        sources: ['MIT L3'],
      },
      {
        kind: 'worked',
        title: 'Open-Ender gegen ein All-in',
        intro: 'Du hältst 6♦ 7♦, der Flop ist 8♠ 5♥ K♣: open-ended mit 8 Outs. Im Pot liegen 320, dein Gegner geht für 150 all-in.',
        scene: exampleScene('7d 6d', '8s 5h Kc'),
        steps: [
          { label: 'Win% nach 4er-Regel', calc: '8 × 4 %', result: '32 %' },
          { label: 'Was du gewinnst: Pot + seine Bet', calc: '320 + 150', result: '470' },
          { label: 'Was du verlierst: dein Call', calc: '', result: '150' },
          { label: 'EV des Calls', calc: '32 % × 470 − 68 % × 150', result: `+${num(ev(0.32, 470, 150), 1)}` },
        ],
        rule: 'Gewinn ist Pot plus Bet des Gegners, Verlust ist nur dein Call.',
        sources: ['MIT L3'],
      },
      {
        kind: 'worked',
        title: 'Jetzt du',
        intro: 'Du hast am Flop einen Flush Draw mit 9 Outs. Im Pot liegen 200, dein Gegner geht für 100 all-in.',
        steps: [
          { label: 'Win% nach 4er-Regel', calc: '9 × 4 %', result: '36 %', blank: { answer: 36, tolerance: 1, unit: '%' } },
          { label: 'Was du gewinnst', calc: '200 + 100', result: '300', blank: { answer: 300, tolerance: 0, unit: 'Chips' } },
          { label: 'EV des Calls', calc: '36 % × 300 − 64 % × 100', result: `+${num(ev(0.36, 300, 100))}`, blank: { answer: ev(0.36, 300, 100), tolerance: 1, unit: 'Chips' } },
        ],
        rule: 'Erst Win%, dann Gewinn und Verlust, dann einsetzen.',
        sources: ['MIT L3'],
      },
    ],
  },
  {
    id: 'm3-implied',
    moduleId: 3,
    title: 'Implied Odds',
    minutes: 5,
    cards: [
      {
        kind: 'concept',
        title: 'Chips, die noch kommen',
        question: {
          prompt: 'Nach Pot Odds ist dein Call knapp unprofitabel. Wann kann er trotzdem richtig sein?',
          options: ['Wenn du beim Treffer noch zusätzliche Chips gewinnst', 'Wenn du schon viel in den Pot gezahlt hast', 'Wenn du das Gefühl hast, dass die Karte kommt'],
          correct: 0,
        },
        body: [
          'Pot Odds zählen nur, was schon im Pot liegt. Triffst du deinen Draw, zahlt der Gegner oft noch nach. Das sind die **Implied Odds**.',
          'Wie viel muss noch dazukommen? **x = Call / Win% − (Pot + Bet + Call)**. Der erste Teil sagt, wie groß der Endpot sein müsste; abgezogen wird, was schon da ist.',
        ],
        rule: 'Zusätzlich nötige Chips: x = Call / Win% − (Pot + Bet + Call).',
        sources: ['MIT L3'],
      },
      {
        kind: 'worked',
        title: 'Lohnt der Call mit fünf Outs?',
        intro: 'Du hältst K♦ T♥, der Flop ist T♣ A♥ 6♦. Im Pot liegen 375, dein Gegner bettet 100. Du rechnest mit fünf Outs: zwei Zehnen und drei Könige.',
        scene: exampleScene('Kd Th', 'Tc Ah 6d', [
          { label: 'Outs zum Drilling', note: '2 Karten', cards: parseCards('Ts Td') },
          { label: 'Outs zu Two Pair', note: '3 Karten', cards: parseCards('Ks Kh Kc') },
        ]),
        steps: [
          { label: 'Win% mit einer Karte', calc: '5 × 2 %', result: '10 %' },
          { label: 'So groß müsste der Endpot sein', calc: '100 / 10 %', result: '1.000' },
          { label: 'Schon im Pot nach deinem Call', calc: '375 + 100 + 100', result: '575' },
          { label: 'Zusätzlich nötig', calc: '1.000 − 575', result: num(impliedOddsNeeded(375, 100, 0.1)) },
        ],
        rule: 'Der Call lohnt nur, wenn du beim Treffer im Schnitt noch 425 nachgewinnst.',
        sources: ['MIT L3'],
      },
      {
        kind: 'concept',
        title: 'Implied Odds nicht überschätzen',
        question: {
          prompt: 'Welcher Draw wird am ehesten ausbezahlt, wenn er ankommt?',
          options: [
            'Ein versteckter Draw gegen einen Gegner mit starker Hand und tiefem Stack',
            'Ein offensichtlicher Flush Draw, wenn die dritte Karte der Farbe fällt',
            'Jeder Draw gegen einen Gegner, der fast keine Chips mehr hat',
          ],
          correct: 0,
        },
        body: [
          'Implied Odds existieren nur, wenn der Gegner zahlen **kann** (genug Chips dahinter) und zahlen **will** (starke Hand, dein Treffer ist nicht offensichtlich).',
          'Fällt die dritte Karte einer Farbe, sieht das jeder. Und out of position ist es schwerer, den Pot aufzubauen. Die meisten Spieler rechnen sich diese Chips schön.',
        ],
        rule: 'Implied Odds gibt es nur, wenn der Gegner zahlen kann und zahlen will.',
        sources: ['MIT L3'],
      },
    ],
  },
  {
    id: 'm3-fold',
    moduleId: 3,
    title: 'Fold Equity und Semi-Bluff',
    minutes: 7,
    cards: [
      {
        kind: 'concept',
        title: 'Wie oft muss ein Bluff klappen?',
        question: {
          prompt: 'Du bluffst 150 in einen Pot von 350. Wie oft muss dein Gegner mindestens folden?',
          options: ['30 %', '43 %', '50 %', '15 %'],
          correct: 0,
        },
        body: [
          'Ein reiner Bluff gewinnt den Pot, wenn der Gegner foldet, und verliert die Bet, wenn er callt. Break-even ist er bei **Bet / (Pot + Bet)**, hier 150 / 500 = 30 %.',
          `Schnellwerte: **⅓ Pot** → ${foldAt(1 / 3)} · **½ Pot** → ${foldAt(0.5)} · **⅔ Pot** → ${foldAt(2 / 3)} · **Pot** → ${foldAt(1)}.`,
          'Zu groß gebettet riskierst du mehr als nötig, zu klein bekommst du zu wenige Folds.',
        ],
        rule: 'Break-even-Fold-Rate eines Bluffs = Bet / (Pot + Bet).',
        sources: ['MIT L3'],
      },
      {
        kind: 'worked',
        title: 'Semi-Bluff: Bluff mit Outs',
        intro: 'Du hältst 9♥ T♥, am Turn liegt 4♣ 8♠ 7♦ 2♥: open-ended, 8 Outs, 16 % mit einer Karte. Im Pot liegen 775, du bettest 450 und schätzt, dass dein Gegner in 20 % der Fälle foldet.',
        scene: exampleScene('Th 9h', '4c 8s 7d 2h'),
        steps: [
          { label: 'Er foldet: du gewinnst den Pot', calc: '20 % × 775', result: num(0.2 * SB.pot) },
          { label: 'Er callt und du triffst', calc: '16 % × (775 + 450)', result: `+${num(SB.win * (SB.pot + SB.bet))}` },
          { label: 'Er callt und du triffst nicht', calc: '84 % × 450', result: `−${num((1 - SB.win) * SB.bet)}` },
          { label: 'EV, wenn er callt', calc: '196 − 378', result: signed(sbCalled, 0) },
          { label: 'Semi-Bluff-Wert', calc: '155 + 80 % × (−182)', result: `+${num(semiBluffEv(0.2, SB.pot, SB.win, SB.pot + SB.bet, SB.bet), 1)}` },
        ],
        rule: 'Semi-Bluff-Wert = Fold% × Pot + (1 − Fold%) × EV bei Call.',
        sources: ['MIT L3'],
      },
      {
        kind: 'concept',
        title: 'Die Faustregel und ihr Haken',
        question: {
          prompt: 'Faustregel: nötige Fold% ≈ Bet / (Pot + Bet) − 1,5 × Win%. Was ergibt das für Bet 450, Pot 775, Win% 16 %?',
          options: ['≈ 13 %', '≈ 37 %', '≈ 21 %', '≈ 5 %'],
          correct: 0,
        },
        body: [
          `450 / 1.225 = 37 %, minus 1,5 × 16 % = 24 %: bleiben rund **${pct(semiBluffRuleFoldPct(SB.bet, SB.pot, SB.win))}**. Deine Outs „bezahlen“ einen Teil der nötigen Folds.`,
          `Rechnet man die volle Formel bis zur Nullstelle durch, sind es aber **${pct(semiBluffExactFoldPct(SB.pot, SB.win, SB.pot + SB.bet, SB.bet))}**. Die Faustregel ist hier zu optimistisch: Bei 15 % Folds wäre der Bet nach Regel profitabel, exakt gerechnet nicht.`,
          'Deshalb zeigt diese App nach Mathe-Antworten immer beides, Faustregel und exakten Wert, und sagt dir, ob die Entscheidung dadurch kippt.',
        ],
        rule: 'Faustregeln sind Startpunkte. Bei knappen Entscheidungen exakt nachrechnen.',
        sources: ['MIT L3', 'MIT L1'],
      },
      {
        kind: 'concept',
        title: 'Typische Bluff-Fehler',
        question: {
          prompt: 'Gegen wen solltest du am wenigsten bluffen?',
          options: ['Gegen eine Calling Machine, denn sie foldet einfach nicht', 'Gegen einen tighten Spieler', 'Gegen jemanden mit kleinem Stack'],
          correct: 0,
        },
        body: [
          'Ein Bluff braucht einen Gegner, der folden kann. Wer alles callt, wird mit Value-Bets geschlagen, nicht mit Bluffs.',
          'Zweiter Fehler: semi-bluffen, obwohl du die nächste Karte **umsonst** sehen könntest. Checkt der Gegner zu dir und du hast Position, bekommst du deinen Draw gratis. Eine Bet riskiert dann Chips für etwas, das du ohnehin hast.',
          'Und: Preflop ist praktisch immer Semi-Bluffing. Du raist, ohne die beste Hand sicher zu haben, und gewinnst durch Folds oder weil sich deine Hand entwickelt.',
        ],
        rule: 'Bluffe nur gegen Gegner, die folden, und nimm die Free Card, wenn sie angeboten wird.',
        sources: ['MIT L3'],
      },
    ],
  },
  {
    id: 'm3-workflow',
    moduleId: 3,
    title: 'Der Denk-Workflow',
    minutes: 3,
    cards: [
      {
        kind: 'concept',
        title: 'Fünf Schritte in jedem Draw-Spot',
        question: {
          prompt: 'Womit beginnt die Analyse, wenn du einen Draw hast und ein Gegner bettet?',
          options: ['Draw erkennen und Outs zählen', 'Mit dem EV', 'Mit der Frage, wie viel schon im Pot steckt'],
          correct: 0,
        },
        body: [
          'Immer dieselbe Reihenfolge: **Draw erkennen → Outs zählen → Trefferchance → mit Pot Odds vergleichen → EV berechnen**.',
          'Die ersten drei Schritte sagen dir, wie oft du gewinnst. Der vierte sagt, ob das reicht. Der fünfte sagt, wie viel die Entscheidung wert ist und ob Implied Odds oder Fold Equity sie noch drehen.',
        ],
        rule: 'Draw erkennen → Outs zählen → Trefferchance → Pot Odds → EV.',
        sources: ['MIT L3'],
      },
      {
        kind: 'teachback',
        title: 'Call oder Fold begründen',
        task: 'Erkläre in 60 Sekunden, wie du mit einem Flush Draw entscheidest, ob du eine Bet callst.',
        checklist: [
          'Outs zählen: Flush Draw = 9',
          'Trefferchance: etwa 2 % pro Out pro Karte',
          '× 4 nur, wenn du sicher beide Karten siehst',
          'Nötige Equity = Call / (Pot + Bet + Call)',
          'Call, wenn die Trefferchance darüber liegt',
          'Implied Odds können einen knappen Call retten, wenn der Gegner zahlen kann und will',
        ],
        sources: ['MIT L3'],
      },
    ],
  },
]

// ---------- Drills ----------

/** Zahl in Schritten von 0,5 zwischen lo und hi. */
const half = (rng: Rng, lo: number, hi: number): number => randRange(rng, lo * 2, hi * 2) / 2
const round1 = (x: number): number => Math.round(x * 10) / 10
/** Auf den Cent genau. */
const round2 = (x: number): number => Math.round(x * 100) / 100
const byRank = (cards: readonly Card[]): Card[] => [...cards].sort((a, b) => rankOf(b) - rankOf(a) || suitOf(b) - suitOf(a))

interface DrawSpot {
  hole: Card[]
  board: Card[]
  d: DrawOuts
}

/**
 * Zufälliger Spot mit einem „sauberen“ Draw: ungepaartes Board, Hero hat höchstens ein Paar, der Draw gehört Hero.
 * Mit `classic` ist es ein Draw wie aus dem Lehrbuch: Hero hält noch kein Paar, und jedes Out braucht beide
 * Hole Cards (z. B. zwei Karten einer Farbe plus zwei auf dem Board, nicht eine einzelne Karte zu drei auf dem Board).
 */
function drawSpot(rng: Rng, boardSize: 3 | 4, wanted: readonly number[], classic = false): DrawSpot {
  return until(
    () => {
      const cards = deal(rng, 2 + boardSize)
      const hole = cards.slice(0, 2)
      const board = cards.slice(2)
      return { hole, board, d: drawOuts(hole, board) }
    },
    (s) =>
      wanted.includes(s.d.outs.length) &&
      !isPaired(s.board) &&
      categoryOf(evaluate([...s.hole, ...s.board])) <= (classic ? HIGH_CARD : PAIR) &&
      (!classic || s.d.outs.every((c) => s.hole.every((h) => categoryOf(evaluate([h, ...s.board, c])) < STRAIGHT))) &&
      // Am Turn darf das Board die Straight/den Flush nicht schon allein tragen.
      (boardSize === 3 || s.d.outs.every((c) => categoryOf(evaluate([...s.board, c])) < 4)),
  )
}

/** Die Outs als Karten für die Auflösung: erst die Flush-Karten, dann die Straight-Karten. */
function outsGroups(d: DrawOuts): CardGroup[] {
  const groups: CardGroup[] = []
  if (d.flush.length) groups.push({ label: 'Outs zum Flush', note: `${d.flush.length} Karten`, cards: byRank(d.flush) })
  if (d.straight.length) groups.push({ label: 'Outs zur Straight', note: `${d.straight.length} Karten`, cards: byRank(d.straight) })
  return groups
}

/** Hand und Board mit einer bestimmten Zahl Outs, dazu die Outs selbst als Karten für die Auflösung. */
interface OutsSpot {
  hole: Card[]
  board: Card[]
  groups: CardGroup[]
  /** Kurzbeschreibung des Draws für die Erklärung. */
  what: string
}

/**
 * Turn-Spot mit genau `n` Outs. 5 Outs = ein Paar unter der Top Card, das mit Two Pair oder Drilling in Führung geht
 * (wie im MIT-Beispiel K♦ T♥ auf T♣ A♥ 6♦); sonst ein Draw auf Straight oder Flush ohne Paar.
 */
function turnOuts(rng: Rng, n: number): OutsSpot {
  if (n !== 5) {
    const s = drawSpot(rng, 4, [n], true)
    return { hole: s.hole, board: s.board, groups: outsGroups(s.d), what: outsText(s.d) }
  }
  const s = until(
    () => {
      const cards = deal(rng, 6)
      return { hole: cards.slice(0, 2), board: cards.slice(2) }
    },
    ({ hole, board }) => {
      const ranks = board.map(rankOf)
      const top = Math.max(...ranks)
      const [a, b] = hole.map(rankOf)
      // Genau eine Hole Card paart das Board (nicht die Top Card), die andere ist ein freier Kicker.
      const pairs = (r: number): boolean => ranks.includes(r) && r !== top
      return !isPaired(board) && a !== b && pairs(a) !== pairs(b) && !ranks.includes(pairs(a) ? b : a) && drawOuts(hole, board).outs.length === 0 && maxSuitCount(board) <= 2
    },
  )
  const dead = [...s.hole, ...s.board]
  const paired = s.board.map(rankOf).includes(rankOf(s.hole[0])) ? s.hole[0] : s.hole[1]
  const kicker = paired === s.hole[0] ? s.hole[1] : s.hole[0]
  const of = (rank: number): Card[] => [0, 1, 2, 3].map((suit) => makeCard(rank, suit)).filter((c) => !dead.includes(c))
  return {
    hole: s.hole,
    board: s.board,
    groups: [
      { label: 'Outs zum Drilling', note: '2 Karten', cards: of(rankOf(paired)) },
      { label: 'Outs zu Two Pair', note: '3 Karten', cards: of(rankOf(kicker)) },
    ],
    what: `2 Karten zum Drilling (${RANK_NAMES[rankOf(paired)]}) plus 3 Karten zu Two Pair (${RANK_NAMES[rankOf(kicker)]}).`,
  }
}

function outsText(d: DrawOuts): string {
  const ranks = [...new Set(d.straight.map(rankOf))].sort((a, b) => b - a).map((r) => RANK_NAMES[r])
  const parts: string[] = []
  if (d.flush.length) parts.push(`${d.flush.length} Karten zum Flush`)
  if (d.straight.length) parts.push(`${d.straight.length} ${d.flush.length ? 'weitere ' : 'Karten '}zur Straight (${ranks.join(', ')})`)
  return `${parts.join(' plus ')}.${d.flush.length && d.straight.length ? ' Straight-Karten in der Flush-Farbe zählen nur einmal.' : ''}`
}

const outs: DrillType = {
  id: 'm3-outs',
  moduleId: 3,
  title: 'Outs-Counter',
  goal: 'Outs schnell und ohne Doppelzählung bestimmen.',
  levels: ['Ein Draw am Flop: Flush Draw, Open-Ender oder Gutshot', 'Kombi-Draws am Flop und Draws am Turn', 'Turn gegen eine offene Gegnerhand: Welche Karten gewinnen wirklich?'],
  concepts: ['m3-outs'],
  context: 'cash',
  sources: ['MIT L3'],
  feedbackTemplate: '9 Outs. 9 Karten zum Flush.',
  speedTargetMs: 8000,
  testTimeMs: 40_000,
  generate(rng, d) {
    if (d === 3) {
      const s = until(
        () => {
          const cards = deal(rng, 8)
          const hero = cards.slice(0, 2)
          const villain = cards.slice(2, 4)
          const board = cards.slice(4)
          return { hero, villain, board, wins: winningRivers(hero, villain, board) }
        },
        (x) =>
          x.wins.length >= 3 &&
          x.wins.length <= 14 &&
          evaluate([...x.hero, ...x.board]) < evaluate([...x.villain, ...x.board]) &&
          categoryOf(evaluate([...x.villain, ...x.board])) >= PAIR,
      )
      return numeric({
        prompt: 'Turn. Dein Gegner zeigt seine Hand. Wie viele River-Karten bringen dich in Führung?',
        scene: { hands: [{ label: 'Du', cards: s.hero }, { label: 'Gegner', cards: s.villain }], board: s.board },
        unit: 'Outs',
        answer: s.wins.length,
        tolerance: 0,
        nearTolerance: 1,
        explain: `Von den 44 unbekannten Karten gewinnen ${s.wins.length}: ${pretty(byRank(s.wins))}. Karten, die auch die Hand des Gegners verbessern, zählen nicht.`,
        reveal: { groups: [{ label: 'Diese Karten gewinnen', note: `${s.wins.length} Karten`, cards: byRank(s.wins) }] },
      })
    }
    const turn = d === 2 && rng() < 0.5
    const s = drawSpot(rng, turn ? 4 : 3, d === 1 ? [4, 8, 9] : turn ? [4, 8, 9, 12, 15] : [12, 15])
    return numeric({
      prompt: 'Wie viele Outs hast du auf Straight oder Flush?',
      scene: { hands: [{ label: 'Du', cards: s.hole }], board: s.board },
      unit: 'Outs',
      answer: s.d.outs.length,
      tolerance: 0,
      nearTolerance: 1,
      explain: outsText(s.d),
      reveal: { groups: outsGroups(s.d) },
    })
  },
}

const SIZES: [number, string][] = [[1 / 3, 'ein Drittel Pot'], [1 / 2, 'halber Pot'], [2 / 3, 'zwei Drittel Pot'], [1, 'voller Pot'], [2, 'doppelter Pot']]

/** Kleiner Tisch zur Aufgabe: Der Gegner hat gebettet, du bist am Zug. Optional mit deinem Stack oder einem weiteren Caller. */
function betTable(pot: number, bet: number, facts: [string, string][], more: { stack?: number; caller?: boolean } = {}): Scene {
  return {
    seats: [
      { pos: 'BTN', hero: true, info: more.stack !== undefined ? `Stack ${usd(more.stack)}` : undefined },
      { pos: 'BB', action: `Bet ${usd(bet)}` },
      ...(more.caller ? [{ pos: 'CO' as const, action: `Call ${usd(bet)}` }] : []),
    ],
    center: `Pot ${usd(pot)}`,
    facts,
  }
}

const potodds: DrillType = {
  id: 'm3-potodds',
  moduleId: 3,
  title: 'Pot-Odds-Sprint',
  goal: 'Die nötige Equity für einen Call in Sekunden ausrechnen (±2 Punkte).',
  levels: ['Standardgrößen: ⅓, ½, ⅔, Pot, 2× Pot', 'Beliebige Beträge', 'Sonderfälle: Call für weniger und Mehrspieler-Pots'],
  concepts: ['m3-potodds'],
  context: 'cash',
  sources: ['MIT L3'],
  feedbackTemplate: '33 %. Call 370 / Endpot 1.120 (380 + 370 + 370).',
  speedTargetMs: 8000,
  testTimeMs: 40_000,
  generate(rng, d) {
    const prompt = 'Wie viel Equity brauchst du mindestens für den Call?'
    if (d === 1) {
      const pot = 6 * randRange(rng, 1, 6)
      const [f, name] = pick(rng, SIZES)
      const bet = Math.round(pot * f)
      const need = potOdds(pot, bet)
      return numeric({
        prompt,
        scene: betTable(pot, bet, [['Pot', usd(pot)], ['Bet', usd(bet)]]),
        unit: '%',
        answer: round1(need * 100),
        tolerance: 2,
        nearTolerance: 4,
        explain: `Call ${usd(bet)} / Endpot ${usd(pot + 2 * bet)} (${usd(pot)} + ${usd(bet)} + ${usd(bet)}) = ${pct(need, 1)}. Merke: ${name} → ${pct(need)}.`,
      })
    }
    const pot = half(rng, 4, 60)
    const bet = Math.max(1, Math.round(pot * (0.25 + rng() * 1.25) * 2) / 2)
    if (d === 2) {
      const need = potOdds(pot, bet)
      return numeric({
        prompt,
        scene: betTable(pot, bet, [['Pot', usd(pot)], ['Bet', usd(bet)]]),
        unit: '%',
        answer: round1(need * 100),
        tolerance: 2,
        nearTolerance: 4,
        explain: `Call ${usd(bet)} / Endpot ${usd(pot + 2 * bet)} (${usd(pot)} + ${usd(bet)} + ${usd(bet)}) = ${pct(need, 1)}.`,
      })
    }
    if (rng() < 0.5) {
      // Call für weniger: der Überschuss der Bet geht zurück.
      const stack = Math.max(0.5, Math.round(bet * (0.3 + rng() * 0.5) * 2) / 2)
      const need = potOdds(pot, stack, stack)
      return numeric({
        prompt: 'Dein Stack ist kleiner als die Bet deines Gegners. Wie viel Equity brauchst du für den All-in-Call?',
        scene: betTable(pot, bet, [['Pot', usd(pot)], ['Bet', usd(bet)], ['Dein Stack', usd(stack)]], { stack }),
        unit: '%',
        answer: round1(need * 100),
        tolerance: 2,
        nearTolerance: 4,
        explain: `Du kannst nur ${usd(stack)} callen, und nur so viel seiner Bet steht dagegen, der Rest geht an ihn zurück. Call ${usd(stack)} / Endpot ${usd(pot + 2 * stack)} (${usd(pot)} + ${usd(stack)} + ${usd(stack)}) = ${pct(need, 1)}.`,
      })
    }
    const need = potOdds(pot + bet, bet, bet)
    return numeric({
      prompt: 'Dein Gegner bettet, ein weiterer Spieler callt. Wie viel Equity brauchst du für deinen Call?',
      scene: betTable(pot, bet, [['Pot', usd(pot)], ['Bet', usd(bet)], ['Caller', usd(bet)]], { caller: true }),
      unit: '%',
      answer: round1(need * 100),
      tolerance: 2,
      nearTolerance: 4,
      explain: `Im Endpot liegen Pot, Bet, der Call des anderen Spielers und dein Call: ${usd(pot)} + 3 × ${usd(bet)} = ${usd(pot + 3 * bet)}. ${usd(bet)} / ${usd(pot + 3 * bet)} = ${pct(need, 1)}.`,
    })
  },
}

const CALL_FOLD = [
  { id: 'fold', label: 'Fold', hotkey: 'f' },
  { id: 'call', label: 'Call', hotkey: 'c' },
]

/** Ab diesem EV-Abstand (in Dollar) gilt ein Spot als klar genug für eine Übungsaufgabe. */
const CLEAR_EV = 0.3

/** Bewertung einer Call/Fold-Entscheidung über den EV des Calls (in Dollar). */
function decide(callEvBb: number): { correct: string; evLoss: (chosen: string | null) => number | undefined } {
  const correct = callEvBb > 0 ? 'call' : 'fold'
  return { correct, evLoss: (chosen) => (chosen === null || chosen === correct ? undefined : Math.abs(callEvBb)) }
}

/** Starke Made Hands auf einem Board als Range-Notation: Sets, Overpairs, Top Pair mit Top-Kicker. */
function madeRange(board: readonly Card[]): string[] {
  const ranks = [...new Set(board.map(rankOf))].sort((a, b) => b - a)
  const top = ranks[0]
  const r = (x: number): string => RANK_CHARS[x]
  const tokens = ranks.slice(0, 3).map((x) => r(x) + r(x))
  if (top < 12) tokens.push('AA')
  if (top < 11) tokens.push('KK')
  tokens.push(top === 12 ? 'AK' : `A${r(top)}`)
  return tokens
}

const BLUFF_POOL = ['AQo', 'AJs', 'KQs', 'KJs', 'QJs', 'JTs', 'T9s', '98s', '87s', '76s', '65s', '54s']

const callfold: DrillType = {
  id: 'm3-callfold',
  moduleId: 3,
  title: 'Call-or-Fold',
  goal: 'Equity gegen Pot Odds stellen und die richtige Entscheidung treffen.',
  levels: ['Equity ist gegeben: nur vergleichen', 'Draw gegen eine Range starker Hände, All-in', 'River: Bluff-Catcher gegen eine Range aus Value und Bluffs'],
  concepts: ['m3-callfold', 'm3-potodds'],
  context: 'cash',
  sources: ['MIT L3'],
  feedbackTemplate: 'Fold. Du brauchst X % Equity, hast Y %. −Z $.',
  speedTargetMs: 12_000,
  testTimeMs: 60_000,
  async generate(rng, d, env) {
    if (d === 1) {
      // Ein Draw ohne Paar: Die Equity ist die Chance, ihn zu treffen. Am Flop geht der Gegner all-in (zwei Karten kommen).
      const flop = rng() < 0.5
      const s = drawSpot(rng, flop ? 3 : 4, [4, 8, 9, 12, 15], true)
      const n = s.d.outs.length
      const eq = outsExact(n, flop ? 47 : 46, flop ? 2 : 1)
      const pot = randRange(rng, 6, 40)
      // Bet-Größe so wählen, dass der Abstand zu den Pot Odds klar ist.
      const sizes = [1 / 3, 1 / 2, 2 / 3, 1, 1.5].map((f) => Math.max(2, Math.round(pot * f)))
      const clear = sizes.filter((x) => Math.abs(eq - potOdds(pot, x)) >= 0.04 && Math.abs(eq - potOdds(pot, x)) <= 0.2)
      const bet = pick(rng, clear.length ? clear : sizes)
      const need = potOdds(pot, bet)
      const value = callEv(eq, pot, bet)
      const { correct, evLoss } = decide(value)
      const cards = flop ? 'zwei Karten kommen noch' : 'eine Karte kommt noch'
      return choice({
        prompt: flop ? 'Flop: Dein Gegner geht all-in. Call oder Fold?' : 'Turn: Dein Gegner bettet. Call oder Fold?',
        scene: handScene(s, [['Pot', usd(pot)], [flop ? 'All-in' : 'Bet', usd(bet)], ['Outs', String(n)], ['Deine Equity', pct(eq)]]),
        options: CALL_FOLD,
        correct,
        explain: `Du brauchst ${pct(need, 1)} Equity, hast ${pct(eq, 1)}: ${n} Outs, ${cards}. EV des Calls: ${signedUsd(value)}. Gerechnet ist, dass du mit jedem Out gewinnst und sonst verlierst.`,
        evLoss,
        reveal: { groups: outsGroups(s.d) },
      })
    }
    for (let attempt = 0; d === 2; attempt++) {
      const flop = rng() < 0.5
      const s = drawSpot(rng, flop ? 3 : 4, [8, 9, 12, 15])
      const tokens = madeRange(s.board)
      const villain = rangeCombos(parseRange(tokens.join(', ')), [...s.hole, ...s.board])
      const pot = half(rng, 8, 40)
      const bet = Math.max(2, Math.round(pot * (0.4 + rng() * 1.1) * 2) / 2)
      const eq = (await env.equity([s.hole[0], s.hole[1]], villain, s.board)).equity
      const need = potOdds(pot, bet)
      const rule = outsRule(s.d.outs.length, flop ? 2 : 1)
      const value = callEv(eq, pot, bet)
      // Zu knappe Spots taugen nicht als Übung: neu würfeln.
      if (Math.abs(value) < CLEAR_EV && attempt < 40) continue
      const { correct, evLoss } = decide(value)
      return choice({
        prompt: `${flop ? 'Flop' : 'Turn'}: Dein Gegner geht all-in. Call oder Fold?`,
        scene: {
          hands: [{ label: 'Du', cards: s.hole }],
          board: s.board,
          facts: [['Pot', usd(pot)], ['All-in', usd(bet)], ['Seine Range', tokens.join(', ')]],
        },
        options: CALL_FOLD,
        correct,
        explain: `Du brauchst ${pct(need, 1)} Equity, hast ${pct(eq, 1)} gegen seine Range (${s.d.outs.length} Outs). EV des Calls: ${signedUsd(value)}.`,
        evLoss,
        ruleCheck: {
          rule: `${flop ? '4er' : '2er'}-Regel (${s.d.outs.length} Outs)`,
          ruleValue: pct(rule),
          exactValue: `${pct(eq, 1)} gegen seine Range`,
          flips: rule > need !== eq > need,
          note: 'Exakt heißt: jeder mögliche Ausgang gegen jede Combo seiner Range. Sets können sich zum Full House verbessern, deshalb gewinnt nicht jedes Out.',
        },
      })
    }
    // River: Hero hält Top Pair mit mittlerem Kicker, Villain eine Range aus Value und Bluffs.
    const s = until(
      () => {
        const board = deal(rng, 5)
        const ranks = [...new Set(board.map(rankOf))].sort((a, b) => b - a)
        const top = ranks[0]
        const topCard = board.find((c) => rankOf(c) === top)!
        const kickers = [6, 7, 8, 9, 10].filter((k) => k !== top && !ranks.includes(k))
        const kicker = pick(rng, kickers.length ? kickers : [0])
        const hero = [makeCard(top, (suitOf(topCard) + 1) % 4), makeCard(kicker, (suitOf(topCard) + 2) % 4)]
        const dead = [...hero, ...board]
        const mine = evaluate(dead)
        const beats = (tok: string): boolean | null => {
          const cs = rangeCombos(parseRange(tok), dead)
          if (cs.length === 0) return null
          const results = cs.map((x) => evaluate([...x, ...board]) > mine)
          return results.every(Boolean) ? true : results.some(Boolean) ? null : false
        }
        const value = madeRange(board).filter((t) => beats(t) === true)
        // Bluffs sind reine Luft: kein Rang des Boards, und jede Combo verliert gegen Hero.
        const onBoard = ranks.map((x) => RANK_CHARS[x])
        const bluffs = BLUFF_POOL.filter((t) => !onBoard.includes(t[0]) && !onBoard.includes(t[1]) && beats(t) === false)
        const usable = !isPaired(board) && maxSuitCount(board) <= 2 && kickers.length > 0 && value.length >= 2 && bluffs.length >= 2
        if (!usable) return null
        const pickedValue = sample(rng, value, randRange(rng, 2, Math.min(3, value.length)))
        const pickedBluffs = sample(rng, bluffs, randRange(rng, 1, Math.min(3, bluffs.length)))
        const nValue = rangeCombos(parseRange(pickedValue.join(', ')), dead).length
        const nBluff = rangeCombos(parseRange(pickedBluffs.join(', ')), dead).length
        const pot = randRange(rng, 10, 40)
        const bet = Math.round(pot * pick(rng, [0.5, 0.75, 1, 1.5]))
        const eq = nBluff / (nValue + nBluff)
        return { board, hero, value: pickedValue, bluffs: pickedBluffs, nValue, nBluff, pot, bet, eq, result: callEv(eq, pot, bet) }
      },
      (x) => x !== null && Math.abs(x.result) >= CLEAR_EV,
    )!
    const { value, bluffs, nValue, nBluff, pot, bet, eq, result } = s
    const need = potOdds(pot, bet)
    const { correct, evLoss } = decide(result)
    return choice({
      prompt: 'River: Dein Gegner bettet. Du kennst seine Range. Call oder Fold?',
      scene: {
        hands: [{ label: 'Du', cards: s.hero }],
        board: s.board,
        facts: [['Pot', usd(pot)], ['Bet', usd(bet)], ['Value', value.join(', ')], ['Bluffs', bluffs.join(', ')]],
      },
      options: CALL_FOLD,
      correct,
      explain: `Seine Range hat ${nValue} Value-Combos und ${nBluff} Bluff-Combos (Card Removal eingerechnet): Du gewinnst ${pct(eq, 1)}. Nötig sind ${pct(need, 1)}. EV des Calls: ${signedUsd(result)}.`,
      evLoss,
      sources: ['MIT L3', 'MIT L8'],
    })
  },
}

const evDrill: DrillType = {
  id: 'm3-ev',
  moduleId: 3,
  title: 'EV-Rechner',
  goal: 'Den Erwartungswert einer Entscheidung berechnen.',
  levels: ['Glatte Zahlen: Win%, Gewinn, Verlust', 'EV eines Calls aus Pot, Bet und Equity', 'Mit Outs und Faustregel, plus Abgleich mit dem exakten Wert'],
  concepts: ['m3-ev'],
  context: 'cash',
  sources: ['MIT L3'],
  feedbackTemplate: '+48,40 $. 32 % × 470 − 68 % × 150.',
  speedTargetMs: 15_000,
  testTimeMs: 60_000,
  generate(rng, d) {
    if (d === 1) {
      const w = pick(rng, [20, 25, 30, 40, 50, 60, 75])
      const win = 5 * randRange(rng, 2, 12)
      const lose = 5 * randRange(rng, 1, 8)
      const value = ev(w / 100, win, lose)
      return numeric({
        prompt: `Du gewinnst in ${w} % der Fälle ${usd(win)} und verlierst sonst ${usd(lose)}. Wie hoch ist dein EV?`,
        unit: '$',
        hint: 'Negative Werte mit Minus eingeben',
        answer: round2(value),
        tolerance: 0.3,
        nearTolerance: 1,
        format: signedUsd,
        explain: `${w} % × ${win} − ${100 - w} % × ${lose} = ${usd((w / 100) * win)} − ${usd((1 - w / 100) * lose)} = ${signedUsd(value)}. ${value > 0 ? 'Positiv: langfristig ein Gewinn.' : value < 0 ? 'Negativ: langfristig ein Verlust.' : 'Genau null: egal.'}`,
      })
    }
    const pot = randRange(rng, 6, 40)
    const bet = randRange(rng, 2, pot)
    if (d === 2) {
      const e = 5 * randRange(rng, 3, 12)
      const value = callEv(e / 100, pot, bet)
      return numeric({
        prompt: 'Wie hoch ist der EV deines Calls?',
        scene: { facts: [['Pot', usd(pot)], ['Bet', usd(bet)], ['Deine Equity', `${e} %`]] },
        unit: '$',
        hint: 'Negative Werte mit Minus eingeben',
        answer: round2(value),
        tolerance: 0.3,
        nearTolerance: 1,
        format: signedUsd,
        explain: `Du gewinnst Pot + Bet = ${pot + bet}, du verlierst deinen Call ${bet}. ${e} % × ${pot + bet} − ${100 - e} % × ${bet} = ${signedUsd(value)}.`,
      })
    }
    const n = pick(rng, [4, 8, 9, 12, 15])
    const flop = rng() < 0.5
    const rule = outsRule(n, flop ? 2 : 1)
    const exact = outsExact(n, flop ? 47 : 46, flop ? 2 : 1)
    const value = callEv(rule, pot, bet)
    const exactValue = callEv(exact, pot, bet)
    return numeric({
      prompt: `${flop ? 'Flop' : 'Turn'}, dein Gegner ist all-in. Du hast ${n} Outs. Rechne mit der ${flop ? '4er' : '2er'}-Regel: Wie hoch ist der EV deines Calls?`,
      scene: { facts: [['Pot', usd(pot)], ['All-in', usd(bet)], ['Outs', String(n)]] },
      unit: '$',
      hint: 'Negative Werte mit Minus eingeben',
      answer: round2(value),
      tolerance: 0.5,
      nearTolerance: 1.5,
      format: signedUsd,
      explain: `Win% nach Faustregel: ${n} × ${flop ? 4 : 2} % = ${pct(rule)}. ${pct(rule)} × ${pot + bet} − ${pct(1 - rule)} × ${bet} = ${signedUsd(value)}.`,
      ruleCheck: {
        rule: `EV mit ${flop ? '4er' : '2er'}-Regel (${pct(rule)})`,
        ruleValue: signedUsd(value),
        exactValue: `${signedUsd(exactValue)} (Win% ${pct(exact, 1)})`,
        flips: value > 0 !== exactValue > 0,
      },
    })
  },
}

/** Szenario am Turn, bei dem Call / Win% glatt aufgeht. */
function impliedSpot(rng: Rng): { n: number; w: number; pot: number; bet: number; need: number } {
  const [n, bets] = pick(rng, [[4, [2, 4, 6, 8]], [5, [2, 3, 4, 5, 6, 8]], [8, [4, 8]], [9, [9]]] as [number, number[]][])
  const bet = pick(rng, bets)
  const w = outsRule(n, 1)
  const target = bet / w
  const pot = randRange(rng, bet, Math.max(bet, Math.floor(target - 2 * bet - 2)))
  return { n, w, pot, bet, need: impliedOddsNeeded(pot, bet, w) }
}

const implied: DrillType = {
  id: 'm3-implied',
  moduleId: 3,
  title: 'Implied-Odds-Rechner',
  goal: 'Ausrechnen, wie viel du beim Treffer noch gewinnen musst und ob das realistisch ist.',
  levels: ['Win% ist gegeben', 'Aus den Outs mit der 2er-Regel', 'Entscheidung: Reicht der Stack dahinter?'],
  concepts: ['m3-implied'],
  context: 'cash',
  sources: ['MIT L3'],
  feedbackTemplate: '425. Call / Win% = 1.000, schon im Pot 575.',
  speedTargetMs: 15_000,
  testTimeMs: 60_000,
  generate(rng, d) {
    const prompt = 'Wie viel musst du nach dem Call zusätzlich gewinnen, damit er sich lohnt?'
    const s = impliedSpot(rng)
    const spot = turnOuts(rng, s.n)
    const reveal: Scene = { groups: spot.groups }
    if (d === 1) {
      return numeric({
        prompt: `Turn, eine Karte kommt noch. ${prompt}`,
        scene: handScene(spot, [['Pot', usd(s.pot)], ['Bet', usd(s.bet)], ['Outs', String(s.n)], ['Deine Win%', pct(s.w)]]),
        unit: '$',
        answer: round1(s.need),
        tolerance: 0.5,
        nearTolerance: 2,
        explain: `Call / Win% = ${s.bet} / ${pct(s.w)} = ${num(s.bet / s.w, 1)}. Schon im Pot: ${s.pot} + ${s.bet} + ${s.bet} = ${s.pot + 2 * s.bet}. Es fehlen ${usd(round1(s.need))}. Deine Outs: ${spot.what}`,
        reveal,
      })
    }
    const exactW = outsExact(s.n, 46, 1)
    const exactNeed = impliedOddsNeeded(s.pot, s.bet, exactW)
    const calc = `Win% = ${s.n} × 2 % = ${pct(s.w)}. Call / Win% = ${s.bet} / ${pct(s.w)} = ${num(s.bet / s.w, 1)}. Schon im Pot: ${s.pot} + ${s.bet} + ${s.bet} = ${s.pot + 2 * s.bet}.`
    const scene = handScene(spot, [['Pot', usd(s.pot)], ['Bet', usd(s.bet)], ['Outs', String(s.n)]])
    const ruleCheck = {
      rule: 'Mit 2er-Regel',
      ruleValue: usd(round1(s.need)),
      exactValue: `${usd(round1(Math.max(0, exactNeed)))} (Win% ${pct(exactW, 1)})`,
      note: 'Die 2er-Regel rundet die Trefferchance etwas ab, der exakte Bedarf ist etwas kleiner.',
    }
    if (d === 2) {
      return numeric({
        prompt: `Turn, eine Karte kommt noch. Du hast ${s.n} Outs. ${prompt}`,
        scene,
        unit: '$',
        answer: round1(s.need),
        tolerance: 1,
        nearTolerance: 3,
        explain: `${calc} Es fehlen ${usd(round1(s.need))}.`,
        ruleCheck,
        reveal,
      })
    }
    const enough = rng() < 0.5
    const behind = Math.max(1, Math.round(s.need * (enough ? 3 + rng() * 3 : 0.3 + rng() * 0.4)))
    return choice({
      prompt: `Turn, du hast ${s.n} Outs. Nach Pot Odds reicht es nicht. Lohnt der Call wegen der Implied Odds?`,
      scene: { ...scene, facts: [...scene.facts!, ['Sein Stack dahinter', usd(behind)]] },
      options: [
        { id: 'call', label: 'Call', hotkey: 'c' },
        { id: 'fold', label: 'Fold', hotkey: 'f' },
      ],
      correct: enough ? 'call' : 'fold',
      explain: enough
        ? `${calc} Du musst zusätzlich ${usd(round1(s.need))} gewinnen, er hat ${usd(behind)} dahinter: genug Luft, auch wenn er nicht jedes Mal auszahlt.`
        : `${calc} Du müsstest zusätzlich ${usd(round1(s.need))} gewinnen, er hat aber nur ${usd(behind)} dahinter. Selbst wenn er jedes Mal alles zahlt, reicht es nicht.`,
      leak: (chosen) => (chosen === 'call' ? 'Implied Odds überschätzt' : undefined),
      ruleCheck: { ...ruleCheck, flips: s.need <= behind !== exactNeed <= behind },
      reveal,
    })
  },
}

const VILLAINS = [
  { name: 'Calling Machine', lo: 8, hi: 20 },
  { name: 'unbekannter Gegner', lo: 30, hi: 45 },
  { name: 'Tight-Passive', lo: 55, hi: 72 },
]

const foldequity: DrillType = {
  id: 'm3-foldequity',
  moduleId: 3,
  title: 'Fold-Equity-Rechner',
  goal: 'Wissen, wie oft ein Bluff klappen muss und gegen wen er sich lohnt.',
  levels: ['Standardgrößen: ⅓, ½, ⅔, Pot', 'Beliebige Beträge', 'Entscheidung gegen verschiedene Spielertypen'],
  concepts: ['m3-foldequity'],
  context: 'cash',
  sources: ['MIT L3'],
  feedbackTemplate: '30 %. 150 / (350 + 150).',
  speedTargetMs: 8000,
  testTimeMs: 40_000,
  generate(rng, d) {
    // Zur Anschauung: eine River-Hand, die nichts getroffen hat.
    const air = riverExample(rng, 'air')
    if (d < 3) {
      const pot = d === 1 ? 6 * randRange(rng, 1, 6) : half(rng, 4, 60)
      const bet = d === 1 ? Math.round(pot * pick(rng, [1 / 3, 1 / 2, 2 / 3, 1])) : Math.max(1, Math.round(pot * (0.25 + rng()) * 2) / 2)
      const be = breakEvenFoldPct(bet, pot)
      return numeric({
        prompt: 'River: Du hast nichts getroffen und bluffst. Wie oft muss dein Gegner mindestens folden, damit sich das lohnt?',
        scene: handScene(air, [['Pot', usd(pot)], ['Deine Bet', usd(bet)]]),
        unit: '%',
        answer: round1(be * 100),
        tolerance: 2,
        nearTolerance: 4,
        explain: `Bet / (Pot + Bet) = ${usd(bet)} / (${usd(pot)} + ${usd(bet)}) = ${pct(be, 1)}. Foldet er öfter, verdient der Bluff Geld.`,
      })
    }
    const s = until(
      () => {
        const pot = randRange(rng, 8, 40)
        const bet = Math.max(2, Math.round(pot * pick(rng, [0.5, 0.75, 1])))
        const villain = pick(rng, VILLAINS)
        return { pot, bet, villain, f: randRange(rng, villain.lo, villain.hi) / 100, be: breakEvenFoldPct(bet, pot) }
      },
      (x) => Math.abs(x.f - x.be) >= 0.05,
    )
    const value = s.f * s.pot - (1 - s.f) * s.bet
    return choice({
      prompt: `River, du hast nichts. Dein Gegner (${s.villain.name}) foldet geschätzt in ${pct(s.f)} der Fälle. Bluffst du?`,
      scene: handScene(air, [['Pot', usd(s.pot)], ['Deine Bet', usd(s.bet)], ['Er foldet', pct(s.f)]]),
      options: [
        { id: 'bet', label: 'Bluffen', hotkey: 'r' },
        { id: 'check', label: 'Check', hotkey: 'c' },
      ],
      correct: value > 0 ? 'bet' : 'check',
      explain: `Break-even: ${usd(s.bet)} / (${usd(s.pot)} + ${usd(s.bet)}) = ${pct(s.be, 1)}. Er foldet ${pct(s.f)}, also ${s.f > s.be ? 'öfter als nötig' : 'zu selten'}. EV des Bluffs: ${signedUsd(value)}.`,
      evLoss: (chosen) => (chosen === null ? undefined : Math.abs(value)),
      leak: (chosen) => (chosen === 'bet' && s.villain.name === 'Calling Machine' ? 'Calling Machine geblufft' : undefined),
      sources: ['MIT L3', 'MIT L1'],
    })
  },
}

const semibluff: DrillType = {
  id: 'm3-semibluff',
  moduleId: 3,
  title: 'Semi-Bluff-Rechner',
  goal: 'Den Wert eines Bluffs mit Outs berechnen und die Faustregel prüfen.',
  levels: ['Nötige Fold% nach Faustregel', 'Semi-Bluff-Wert bei gegebener Fold-Rate', 'Entscheidung: +EV oder nicht? Mit Faustregel-Check'],
  concepts: ['m3-semibluff', 'm3-foldequity'],
  context: 'cash',
  sources: ['MIT L3'],
  feedbackTemplate: '13 %. 450 / 1.225 = 37 % − 1,5 × 16 % = 13 %.',
  speedTargetMs: 20_000,
  testTimeMs: 75_000,
  generate(rng, d) {
    const n = pick(rng, d === 1 ? [4, 8, 9] : [8, 9, 12, 15])
    const spot = turnOuts(rng, n)
    const reveal: Scene = { groups: spot.groups }
    const w = outsRule(n, 1)
    const pot = randRange(rng, 8, 40)
    const bet = Math.max(2, Math.round(pot * pick(rng, [0.5, 2 / 3, 0.75, 1])))
    const rule = semiBluffRuleFoldPct(bet, pot, w)
    const exact = semiBluffExactFoldPct(pot, w, pot + bet, bet)
    const facts: [string, string][] = [['Pot', usd(pot)], ['Deine Bet', usd(bet)], ['Outs', `${n} (${pct(w)})`]]
    const ruleText = `${bet} / (${pot} + ${bet}) = ${pct(breakEvenFoldPct(bet, pot), 1)}, minus 1,5 × ${pct(w)} = ${pct(1.5 * w)}`
    const check = { rule: 'Faustregel', ruleValue: pct(rule, 1), exactValue: `${pct(exact, 1)} (volle Formel)` }
    if (d === 1) {
      return numeric({
        prompt: 'Turn, du semi-bluffst. Wie oft muss dein Gegner nach der Faustregel mindestens folden?',
        scene: handScene(spot, facts),
        reveal,
        unit: '%',
        hint: 'Bet / (Pot + Bet) − 1,5 × Win%',
        answer: round1(rule * 100),
        tolerance: 2,
        nearTolerance: 4,
        explain: `${ruleText}: bleiben ${pct(rule, 1)}.`,
        ruleCheck: { ...check, note: 'Die Faustregel ist meist etwas zu optimistisch. Bei knappen Spots exakt rechnen.' },
      })
    }
    const called = ev(w, pot + bet, bet)
    if (d === 2) {
      const f = pick(rng, [10, 20, 25, 30, 40, 50]) / 100
      const value = semiBluffEv(f, pot, w, pot + bet, bet)
      return numeric({
        prompt: `Turn, du semi-bluffst. Dein Gegner foldet in ${pct(f)} der Fälle. Wie hoch ist der Wert des Semi-Bluffs?`,
        scene: handScene(spot, [...facts, ['Er foldet', pct(f)]]),
        reveal,
        unit: '$',
        hint: 'Fold% × Pot + (1 − Fold%) × EV bei Call',
        answer: round2(value),
        tolerance: 0.4,
        nearTolerance: 1.5,
        format: signedUsd,
        explain: `EV bei Call: ${pct(w)} × ${pot + bet} − ${pct(1 - w)} × ${bet} = ${signedUsd(called)}. Gesamt: ${pct(f)} × ${pot} + ${pct(1 - f)} × (${signedUsd(called)}) = ${signedUsd(value)}.`,
      })
    }
    // Häufig liegt die Fold-Rate genau zwischen Faustregel und exaktem Wert, dann kippt die Entscheidung.
    const s = until(
      () => {
        const between = rng() < 0.45 && exact - rule > 0.03
        const f = between ? rule + (exact - rule) * (0.3 + rng() * 0.4) : rng() < 0.5 ? Math.max(0.01, rule - 0.03 - rng() * 0.1) : exact + 0.04 + rng() * 0.2
        return { f: Math.round(f * 100) / 100, value: semiBluffEv(Math.round(f * 100) / 100, pot, w, pot + bet, bet) }
      },
      (x) => Math.abs(x.value) >= 0.25 && x.f > 0 && x.f < 0.95,
    )
    return choice({
      prompt: `Turn, du überlegst einen Semi-Bluff. Dein Gegner foldet geschätzt in ${pct(s.f)} der Fälle. Ist der Bet +EV?`,
      scene: handScene(spot, [...facts, ['Er foldet', pct(s.f)]]),
      reveal,
      options: [
        { id: 'yes', label: 'Ja, +EV' },
        { id: 'no', label: 'Nein, −EV' },
      ],
      correct: s.value > 0 ? 'yes' : 'no',
      explain: `EV bei Call: ${signedUsd(called)}. Gesamt: ${pct(s.f)} × ${pot} + ${pct(1 - s.f)} × (${signedUsd(called)}) = ${signedUsd(s.value)}.`,
      evLoss: (chosen) => (chosen === null ? undefined : Math.abs(s.value)),
      ruleCheck: { ...check, flips: s.f > rule !== s.f > exact, note: `Nötige Fold-Rate: nach Faustregel ${pct(rule, 1)}, exakt ${pct(exact, 1)}. Er foldet ${pct(s.f)}.` },
      sources: ['MIT L3', 'MIT L1'],
    })
  },
}

export const drills: DrillType[] = [outs, potodds, callfold, evDrill, implied, foldequity, semibluff]
export const tools: NonNullable<ModuleDef['tools']> = []
