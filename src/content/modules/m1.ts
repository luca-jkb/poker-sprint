import type { Position } from '../../engine/betting'
import { type Card, parseCards } from '../../engine/cards'
import { RFI_CHART } from '../../engine/charts'
import { allCombos } from '../../engine/equity'
import { PAIR, bestFive, categoryOf, describeScore, evaluate, scoreRank } from '../../engine/evaluator'
import { effectiveStack } from '../../engine/math'
import { parseRange, rangePercent } from '../../engine/ranges'
import { type Rng, pick, randRange, sample, shuffle } from '../../engine/rng'
import { choice, numeric } from '../build'
import { usd, num } from '../format'
import { AT, POSTFLOP, PREFLOP, RANK_NAMES, deal, pretty, seats, until } from '../gen'
import { RANKING_LADDER } from '../rankings'
import type { Concept, DrillType, Lesson, ModuleDef } from '../types'

/** Modul 1, Fundament: Ablauf, Handrankings, Positionen, Stacks. */
export const concepts: Concept[] = [
  { id: 'm1-ablauf', moduleId: 1, title: 'Ablauf einer Hand' },
  { id: 'm1-rankings', moduleId: 1, title: 'Handrankings' },
  { id: 'm1-nuts', moduleId: 1, title: 'Nuts erkennen' },
  { id: 'm1-position', moduleId: 1, title: 'Positionen' },
  { id: 'm1-stack', moduleId: 1, title: 'Effektiver Stack' },
]

const openPct = (pos: 'UTG' | 'BTN'): string => num(rangePercent(parseRange(RFI_CHART[pos])))

// Beispielhände der Lektionen: was in der Hand liegt, was auf dem Board, und welche fünf Karten zählen.
const EX_STREETS = { hole: parseCards('As Kd'), board: parseCards('Kh 9s 4c 7d 2h') }
const EX_FIVE = { hole: parseCards('Ks 4d'), board: parseCards('Kh Qc 9s 7c 2d') }
const EX_KICKER = { hero: parseCards('As Kd'), villain: parseCards('Ah Qc'), board: parseCards('Ad 9h 7c 4s 2d') }
const EX_BOARD = { hero: parseCards('7c 7d'), villain: parseCards('3d 2c'), board: parseCards('As Ad Kc Kh Qs') }

export const lessons: Lesson[] = [
  {
    // Einstieg ohne Vorwissen: erst die Wörter zeigen, geraten wird hier noch nicht.
    id: 'm1-woerter',
    moduleId: 1,
    title: 'Die ersten Wörter',
    minutes: 3,
    cards: [
      {
        kind: 'concept',
        title: 'Der Tisch',
        body: [
          'Poker hat eine eigene Sprache. Hier stehen die Wörter, die du für den Anfang brauchst. Raten musst du noch nichts.',
          'Der **Button** (im Bild „BTN“) ist die Dealer-Marke „D“. Er wandert nach jeder Hand einen Platz weiter. Die zwei Spieler links von ihm zahlen vor dem Austeilen Pflichteinsätze, die **Blinds**: erst der **Small Blind** (SB), dann der doppelt so große **Big Blind** (BB). Hier sind das 0,50 $ und 1 $.',
          'Alles, was in der Mitte liegt, ist der **Pot**. Deine eigenen Chips heißen **Stack**.',
          'Gepunktet unterstrichene Wörter erklären sich überall selbst: antippen oder mit der Maus darauf zeigen.',
        ],
        scene: {
          seats: seats('BTN', {
            UTG: { info: '100 $' },
            HJ: { info: '100 $' },
            CO: { info: '100 $' },
            BTN: { info: '100 $' },
            SB: { info: '99,50 $', action: '0,50 $' },
            BB: { info: '99 $', action: '1 $' },
          }),
          center: 'Pot 1,50 $',
        },
        rule: 'Button = Dealer-Marke. Blinds = Pflichteinsätze. Pot = die Mitte. Stack = deine Chips.',
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Die Karten',
        body: [
          'Jeder Spieler bekommt zwei verdeckte Karten, die nur er selbst sieht: die **Hole Cards**.',
          'In die Mitte kommen nach und nach fünf offene Karten, die allen gehören: das **Board**. Zuerst drei auf einmal: der **Flop**. Dann die vierte: der **Turn**. Dann die fünfte: der **River**.',
          '**Preflop** heißt die Phase davor: Die Hole Cards sind verteilt, in der Mitte liegt noch nichts.',
        ],
        scene: {
          hands: [{ label: 'Hole Cards', cards: EX_STREETS.hole }],
          board: EX_STREETS.board,
          groups: [
            { label: 'Flop', note: 'die ersten drei', cards: EX_STREETS.board.slice(0, 3) },
            { label: 'Turn', note: 'die vierte', cards: EX_STREETS.board.slice(3, 4) },
            { label: 'River', note: 'die fünfte', cards: EX_STREETS.board.slice(4) },
          ],
        },
        rule: 'Hole Cards gehören dir, das Board gehört allen: erst der Flop (drei Karten), dann Turn, dann River.',
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Was du tun kannst',
        body: [
          'Bist du an der Reihe, kommt es darauf an, ob vor dir schon jemand gesetzt hat.',
          'Niemand hat gesetzt: **Check** (weitergeben, ohne zu setzen) oder **Bet** (als Erster setzen).',
          'Jemand hat gesetzt: **Fold** (aufgeben), **Call** (den Einsatz mitgehen) oder **Raise** (erhöhen). Wer alle seine Chips setzt, ist **All-in**.',
          'Im Bild erhöht der Spieler im HJ, der Spieler im CO geht mit, drei geben auf. Jetzt bist du dran: Fold, Call oder Raise.',
        ],
        scene: {
          seats: seats('BB', {
            UTG: { action: 'Fold', folded: true },
            HJ: { action: 'Raise 2,50 $' },
            CO: { action: 'Call 2,50 $' },
            BTN: { action: 'Fold', folded: true },
            SB: { action: 'Fold', folded: true },
          }),
          center: 'Pot 6,50 $',
        },
        rule: 'Niemand hat gesetzt: Check oder Bet. Jemand hat gesetzt: Fold, Call oder Raise.',
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Wer gewinnt?',
        body: [
          'Geben alle bis auf einen auf, gewinnt er den Pot sofort. Sind am Ende noch mehrere dabei, decken sie auf. Das ist der **Showdown**.',
          'Dann gewinnt die beste Kombination aus fünf Karten. Jede hat einen festen Namen, von **Straight Flush** (am stärksten; reicht er bis zum Ass, heißt er Royal Flush) bis **High Card** (nichts getroffen).',
          'Auswendig können musst du die Liste nicht sofort: In jedem Drill liegt sie oben unter „Handrankings“ (Taste H).',
        ],
        scene: { groups: RANKING_LADDER },
        rule: 'Showdown = aufdecken. Es gewinnt die stärkere Kombination aus fünf Karten.',
        sources: ['Coach'],
      },
    ],
  },
  {
    id: 'm1-ablauf',
    moduleId: 1,
    title: 'So läuft eine Hand',
    minutes: 5,
    cards: [
      {
        kind: 'concept',
        title: 'Blinds starten jede Hand',
        question: {
          prompt: 'Wer muss Chips setzen, bevor überhaupt Karten ausgeteilt sind?',
          options: ['Niemand', 'Nur der Button', 'Small Blind und Big Blind', 'Alle Spieler am Tisch'],
          correct: 2,
        },
        body: [
          'Zwei Spieler zahlen Pflichteinsätze: der **Small Blind** (0,50 $) direkt links vom Button und der **Big Blind** (1 $) links daneben. Der Button wandert nach jeder Hand einen Platz weiter, jeder ist mal dran.',
          'Die Blinds sind der Grund, überhaupt zu spielen: Ohne sie läge nichts im Pot, und jeder könnte gefahrlos auf Asse warten.',
          'Danach bekommt jeder zwei verdeckte Karten, die Hole Cards.',
        ],
        scene: {
          seats: seats('BTN', { SB: { action: '0,50 $' }, BB: { action: '1 $' } }),
          hands: [{ label: 'Deine Hole Cards', cards: EX_STREETS.hole }],
        },
        rule: 'Ohne Blinds gäbe es nichts zu gewinnen: Small Blind 0,50 $, Big Blind 1 $.',
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Vier Setzrunden',
        question: {
          prompt: 'Wie viele Gemeinschaftskarten liegen offen, wenn der Turn gekommen ist?',
          options: ['Drei', 'Vier', 'Fünf', 'Zwei'],
          correct: 1,
        },
        body: [
          'Eine Hand hat bis zu vier Setzrunden: **Preflop** (nur die Hole Cards), **Flop** (drei Gemeinschaftskarten), **Turn** (die vierte) und **River** (die fünfte).',
          'Nach jeder neuen Karte wird gesetzt. Wer bis zum Ende dabei ist, deckt im Showdown auf.',
        ],
        scene: {
          groups: [
            { label: 'Preflop', note: 'nur deine Hole Cards', cards: EX_STREETS.hole },
            { label: 'Flop', note: 'drei Karten', cards: EX_STREETS.board.slice(0, 3) },
            { label: 'Turn', note: 'die vierte kommt dazu', cards: EX_STREETS.board.slice(0, 4) },
            { label: 'River', note: 'die fünfte kommt dazu', cards: EX_STREETS.board },
          ],
        },
        rule: 'Preflop, Flop, Turn, River: vier Setzrunden, fünf Gemeinschaftskarten.',
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Deine Optionen',
        question: {
          prompt: 'Vor dir hat jemand gesetzt. Was geht jetzt NICHT?',
          options: ['Fold', 'Call', 'Raise', 'Check'],
          correct: 3,
        },
        body: [
          'Ist kein Einsatz offen, kannst du **checken** (weitergeben) oder **betten**. Hat jemand gesetzt, bleiben **Fold**, **Call** oder **Raise**. Checken geht dann nicht mehr.',
          'Eine Setzrunde endet, sobald alle verbliebenen Spieler gleich viel eingezahlt oder gefoldet haben. Folden alle bis auf einen, gewinnt er den Pot ohne Showdown.',
        ],
        rule: 'Kein Einsatz offen: Check oder Bet. Einsatz offen: Fold, Call oder Raise.',
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Showdown: die besten fünf aus sieben',
        question: {
          prompt: 'Woraus besteht deine Hand am Showdown?',
          options: ['Aus den besten fünf von sieben Karten', 'Aus beiden Hole Cards plus drei Board-Karten', 'Aus allen sieben Karten', 'Nur aus den fünf Board-Karten'],
          correct: 0,
        },
        body: [
          'Du hast zwei Hole Cards, auf dem Board liegen fünf Karten. Es zählen die **besten fünf** dieser sieben, egal ob du beide, eine oder gar keine deiner Hole Cards dafür brauchst.',
          'Spielen zwei Spieler exakt dieselben fünf Karten, wird der Pot geteilt (Split).',
          'Im Beispiel zählen K-K-Q-9-7: Dein König spielt, die Vier nicht, und auch die Zwei auf dem Board bleibt außen vor.',
        ],
        scene: {
          hands: [{ label: 'Deine Hole Cards', cards: EX_FIVE.hole, note: describeScore(evaluate([...EX_FIVE.hole, ...EX_FIVE.board])) }],
          board: EX_FIVE.board,
          glow: bestFive([...EX_FIVE.hole, ...EX_FIVE.board]),
        },
        rule: 'Es zählen immer genau die besten fünf aus sieben Karten.',
        sources: ['Coach'],
      },
    ],
  },
  {
    id: 'm1-rankings',
    moduleId: 1,
    title: 'Handrankings',
    minutes: 6,
    cards: [
      {
        kind: 'concept',
        title: 'Die Rangfolge',
        question: {
          prompt: 'Flush gegen Straight: Wer gewinnt?',
          options: ['Der Flush', 'Die Straight', 'Split Pot'],
          correct: 0,
          scene: {
            hands: [
              { label: 'Flush', cards: RANKING_LADDER[3].cards },
              { label: 'Straight', cards: RANKING_LADDER[4].cards },
            ],
          },
        },
        body: [
          'Von stark nach schwach: **Straight Flush** (als Ass-hoch: Royal Flush) · **Four of a Kind** · **Full House** · **Flush** · **Straight** · **Three of a Kind** · **Two Pair** · **One Pair** · **High Card**.',
          'Die Logik dahinter: Je seltener eine Kombination ist, desto mehr ist sie wert. Fünf Karten einer Farbe sind seltener als fünf Karten in Folge, also schlägt der Flush die Straight.',
        ],
        scene: { groups: RANKING_LADDER },
        rule: 'Straight Flush > Quads > Full House > Flush > Straight > Drilling > Two Pair > Pair > High Card.',
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Kicker entscheiden',
        question: {
          prompt: 'Du hältst A♠ K♦, dein Gegner A♥ Q♣. Wer gewinnt auf diesem Board?',
          options: ['Du: Der König ist der bessere Kicker', 'Split: Beide haben ein Paar Asse', 'Der Gegner'],
          correct: 0,
          scene: { hands: [{ label: 'Du', cards: EX_KICKER.hero }, { label: 'Gegner', cards: EX_KICKER.villain }], board: EX_KICKER.board },
        },
        body: [
          'Beide haben ein Paar Asse. Dann zählen die Beikarten, die **Kicker**: Deine fünf Karten sind A-A-K-9-7, die des Gegners A-A-Q-9-7. Der König schlägt die Dame.',
          'Verglichen wird Karte für Karte von oben, bis sich etwas unterscheidet, höchstens bis zur fünften Karte.',
        ],
        scene: {
          hands: [
            { label: 'Du', cards: EX_KICKER.hero, note: 'A-A-K-9-7' },
            { label: 'Gegner', cards: EX_KICKER.villain, note: 'A-A-Q-9-7' },
          ],
          board: EX_KICKER.board,
          glow: bestFive([...EX_KICKER.hero, ...EX_KICKER.board]),
        },
        rule: 'Gleiche Kombination? Dann entscheidet der Kicker, notfalls bis zur fünften Karte.',
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Das Board spielt mit',
        question: {
          prompt: 'Du hältst 7♣ 7♦, dein Gegner 3♦ 2♣. Wer gewinnt auf diesem Board?',
          options: ['Split: Beide spielen das Board', 'Du, mit einem Paar mehr', 'Der Gegner'],
          correct: 0,
          scene: { hands: [{ label: 'Du', cards: EX_BOARD.hero }, { label: 'Gegner', cards: EX_BOARD.villain }], board: EX_BOARD.board },
        },
        body: [
          'Deine Siebenen zählen nicht. Die besten fünf Karten sind für euch beide A-A-K-K-Q: Two Pair mit Dame als Kicker, komplett vom Board. Ein drittes Paar gibt es im Poker nicht.',
          'Das passiert öfter, als man denkt: Ein kleines Paar in der Hand wird wertlos, sobald das Board zwei höhere Paare zeigt.',
        ],
        scene: {
          hands: [
            { label: 'Du', cards: EX_BOARD.hero, note: 'spielt das Board' },
            { label: 'Gegner', cards: EX_BOARD.villain, note: 'spielt das Board' },
          ],
          board: EX_BOARD.board,
          glow: bestFive([...EX_BOARD.hero, ...EX_BOARD.board]),
        },
        rule: 'Deine Hole Cards helfen nur, wenn sie die besten fünf Karten verbessern.',
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Straights und das Wheel',
        question: {
          prompt: 'Ist A-2-3-4-5 eine Straight?',
          options: ['Ja, die niedrigste: das „Wheel“', 'Nein, das Ass zählt nur hoch', 'Ja, und sie schlägt jede andere Straight'],
          correct: 0,
        },
        body: [
          'Das Ass darf oben (T-J-Q-K-A) oder unten (A-2-3-4-5) stehen. Unten ist es die niedrigste Straight: Sie reicht nur bis zur Fünf und verliert gegen 2-3-4-5-6.',
          'In der Mitte geht es nicht: Q-K-A-2-3 ist keine Straight.',
        ],
        scene: {
          groups: [
            { label: 'Höchste Straight', note: 'Ass oben', cards: parseCards('As Kd Qh Jc Ts') },
            { label: 'Niedrigste Straight', note: 'das Wheel, Ass unten', cards: parseCards('5d 4c 3h 2s As') },
            { label: 'Keine Straight', note: 'Ass in der Mitte', cards: parseCards('3h 2s As Kd Qh') },
          ],
        },
        rule: 'Das Ass zählt hoch oder niedrig, aber nie in der Mitte.',
        sources: ['Coach'],
      },
    ],
  },
  {
    id: 'm1-position',
    moduleId: 1,
    title: 'Positionen',
    minutes: 5,
    cards: [
      {
        kind: 'concept',
        title: 'Die sechs Plätze',
        question: { prompt: 'Wer handelt preflop als Erster?', options: ['UTG', 'BTN', 'SB', 'BB'], correct: 0 },
        body: [
          'Im 6-max heißen die Plätze im Uhrzeigersinn ab dem Dealer: **BTN** (Button), **SB**, **BB**, **UTG**, **HJ** (Hijack), **CO** (Cutoff).',
          'Preflop beginnt UTG, weil die Blinds schon gesetzt haben; der Big Blind ist zuletzt dran. Ab dem Flop dreht sich das: Der Small Blind beginnt, der Button handelt immer zuletzt.',
        ],
        scene: {
          seats: seats('BTN', {
            UTG: { info: 'preflop 1.' },
            HJ: { info: '2.' },
            CO: { info: '3.' },
            BTN: { info: '4.' },
            SB: { info: '5.' },
            BB: { info: 'zuletzt' },
          }),
        },
        rule: 'Preflop beginnt UTG, postflop der Small Blind. Der Button ist postflop immer zuletzt dran.',
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Position ist Information',
        question: {
          prompt: 'Warum spielt man am Button viel mehr Hände als UTG?',
          options: ['Weil man postflop zuletzt handelt und mehr weiß', 'Weil der Button bessere Karten bekommt', 'Weil der Button keine Blinds zahlt'],
          correct: 0,
        },
        body: [
          'Wer später handelt, hat schon gesehen, was die anderen tun. Diese Information ist bares Geld: Du kannst günstiger bluffen, dünner für Value setzen und die Potgröße steuern.',
          `Deshalb werden die Ranges mit jeder Position weiter. In den Charts dieser App öffnest du UTG rund ${openPct('UTG')} % aller Hände, am Button rund ${openPct('BTN')} %.`,
        ],
        rule: 'Position = Information. Je später du dran bist, desto mehr Hände kannst du spielen.',
        sources: ['MIT L3'],
      },
      {
        kind: 'concept',
        title: 'Die Blinds: schlechteste Position',
        question: {
          prompt: 'Welche Plätze sind nach dem Flop am schwächsten?',
          options: ['Small Blind und Big Blind', 'UTG und Hijack', 'Cutoff und Button'],
          correct: 0,
        },
        body: [
          'Die Blinds haben schon bezahlt und müssen auf jeder Straße nach dem Flop als Erste handeln, ohne zu wissen, was hinter ihnen passiert.',
          'Der halbe oder ganze Big Blind im Pot verleitet dazu, zu viele Hände zu verteidigen. Genau dort verlieren die meisten Spieler langfristig am meisten.',
        ],
        rule: 'Die Blinds sind postflop die schwächste Position.',
        sources: ['MIT L3'],
      },
    ],
  },
  {
    id: 'm1-stack',
    moduleId: 1,
    title: 'Stack und effektiver Stack',
    minutes: 4,
    cards: [
      {
        kind: 'concept',
        title: 'Was du wirklich verlieren kannst',
        question: {
          prompt: 'Du hast 100 $, dein einziger Gegner 35 $. Wie viel kannst du in dieser Hand höchstens verlieren?',
          options: ['35 $', '100 $', '65 $', '135 $'],
          correct: 0,
        },
        body: [
          'Niemand kann mehr gewinnen oder verlieren, als der Gegner vor sich hat. Für deine Entscheidung zählt deshalb nicht dein Stack, sondern der **effektive Stack**: der kleinere von deinem Stack und dem größten gegnerischen Stack, der noch im Spiel ist.',
          'Mit 100 $ gegen 35 $ spielst du nur um 35 $. Das verändert, welche Hände sich lohnen: Ein kleines Paar braucht tiefe Stacks, um sich auszuzahlen.',
        ],
        rule: 'Effektiver Stack = kleinerer von deinem Stack und dem größten gegnerischen Stack im Spiel.',
        sources: ['MIT L1'],
      },
      {
        kind: 'worked',
        title: 'Drei Spieler im Pot',
        intro: 'Du hast 80 $. Noch dabei sind der CO mit 150 $ und der BB mit 40 $.',
        steps: [
          { label: 'Größter gegnerischer Stack im Spiel', calc: 'max(150, 40)', result: '150 $' },
          { label: 'Kleinerer von deinem und diesem Stack', calc: 'min(80, 150)', result: '80 $' },
        ],
        rule: 'Erst den größten Gegner suchen, dann das Minimum mit deinem Stack nehmen, nicht den kleinsten Stack am Tisch.',
        sources: ['MIT L1'],
      },
      {
        kind: 'worked',
        title: 'Jetzt du',
        intro: 'Du hast 120 $. Noch dabei sind der HJ mit 60 $ und der BTN mit 45 $.',
        steps: [
          { label: 'Größter gegnerischer Stack im Spiel', calc: 'max(60, 45)', result: '60 $', blank: { answer: 60, tolerance: 0, unit: '$' } },
          { label: 'Effektiver Stack', calc: 'min(120, 60)', result: '60 $', blank: { answer: 60, tolerance: 0, unit: '$' } },
        ],
        rule: 'Du kannst nie mehr verlieren als den effektiven Stack.',
        sources: ['MIT L1'],
      },
    ],
  },
  {
    id: 'm1-erklaeren',
    moduleId: 1,
    title: 'Erklär’s: das Fundament',
    minutes: 2,
    cards: [
      {
        kind: 'teachback',
        title: 'Eine Hand von Anfang bis Ende',
        task: 'Erkläre in 60 Sekunden, wie eine Hand abläuft und warum der Button der beste Platz am Tisch ist.',
        checklist: [
          'Small Blind und Big Blind setzen vor dem Austeilen',
          'Vier Setzrunden: Preflop, Flop, Turn, River',
          'Am Showdown zählen die besten fünf aus sieben Karten',
          'Der Button handelt postflop zuletzt: Position ist Information',
          'Die Blinds sind postflop die schwächste Position',
          'Der effektive Stack begrenzt, was du verlieren kannst',
        ],
        sources: ['MIT L1', 'MIT L3', 'Coach'],
      },
    ],
  },
]

// ---------- Drills ----------

/** Index der ersten Wertungskarte, in der sich zwei Scores unterscheiden (-1 = gleich). */
function firstDiff(a: number, b: number): number {
  for (let i = 0; i < 5; i++) if (scoreRank(a, i) !== scoreRank(b, i)) return i
  return -1
}

const showdown: DrillType = {
  id: 'm1-showdown',
  moduleId: 1,
  title: 'Showdown-Speed',
  goal: 'In unter 3 Sekunden sehen, wer den Showdown gewinnt.',
  levels: ['Verschiedene Kategorien, z. B. Flush gegen Straight', 'Gleiche Kategorie: Rang oder erster Kicker entscheidet', 'Split Pots und tiefe Kicker'],
  concepts: ['m1-rankings'],
  context: 'cash',
  sources: ['Coach'],
  feedbackTemplate: 'Spieler A. {Hand A} schlägt {Hand B}.',
  speedTargetMs: 3000,
  testTimeMs: 20_000,
  generate(rng, d) {
    const wantSplit = d === 3 && rng() < 0.4
    const spot = until(
      () => {
        const c = deal(rng, 9)
        const a = c.slice(0, 2)
        const b = c.slice(2, 4)
        const board = c.slice(4)
        return { a, b, board, sa: evaluate([...a, ...board]), sb: evaluate([...b, ...board]) }
      },
      ({ sa, sb }) => {
        const same = categoryOf(sa) === categoryOf(sb)
        if (d === 1) return !same && Math.max(categoryOf(sa), categoryOf(sb)) >= PAIR
        if (d === 2) return same && sa !== sb && firstDiff(sa, sb) <= 1 && categoryOf(sa) >= PAIR
        return wantSplit ? sa === sb : same && sa !== sb && firstDiff(sa, sb) >= 2
      },
    )
    const { a, b, board, sa, sb } = spot
    const correct = sa === sb ? 'split' : sa > sb ? 'a' : 'b'
    const [win, lose] = sa >= sb ? [sa, sb] : [sb, sa]
    const at = firstDiff(sa, sb)
    let explanation: string
    if (correct === 'split') {
      explanation = `Beide spielen dieselben fünf Karten: ${describeScore(sa)}. Die Hole Cards verbessern nichts.`
    } else if (describeScore(win) !== describeScore(lose)) {
      explanation = `${describeScore(win)} schlägt ${describeScore(lose)}.`
    } else {
      explanation = `Beide haben ${describeScore(win)}. Es entscheidet eine Beikarte weiter unten: ${RANK_NAMES[scoreRank(win, at)]} gegen ${RANK_NAMES[scoreRank(lose, at)]}.`
    }
    return choice({
      prompt: 'Wer gewinnt den Showdown?',
      scene: { hands: [{ label: 'Spieler A', cards: a }, { label: 'Spieler B', cards: b }], board },
      options: [
        { id: 'a', label: 'Spieler A' },
        { id: 'b', label: 'Spieler B' },
        { id: 'split', label: 'Split Pot' },
      ],
      correct,
      explain: explanation,
      // Auflösung: beide Hände benannt, hervorgehoben sind die fünf Karten der Gewinnerhand.
      reveal: {
        hands: [
          { label: correct === 'a' ? 'Spieler A gewinnt' : 'Spieler A', cards: a, note: describeScore(sa) },
          { label: correct === 'b' ? 'Spieler B gewinnt' : 'Spieler B', cards: b, note: describeScore(sb) },
        ],
        board,
        glow: bestFive(sb > sa ? [...b, ...board] : [...a, ...board]),
      },
    })
  },
}

const nuts: DrillType = {
  id: 'm1-nuts',
  moduleId: 1,
  title: 'Nuts-Finder',
  goal: 'Auf jedem Board die bestmögliche Hand erkennen.',
  levels: ['Boards ohne Paar und ohne Flush-Möglichkeit', 'Drei oder mehr Karten einer Farbe', 'Gepaarte Boards: Full House und Vierling'],
  concepts: ['m1-nuts', 'm1-rankings'],
  context: 'cash',
  sources: ['Coach'],
  feedbackTemplate: 'A♠ K♠. Die Nuts sind {Hand}, weil {Board-Eigenschaft}.',
  speedTargetMs: 8000,
  testTimeMs: 40_000,
  generate(rng, d) {
    const paired = (b: Card[]): boolean => new Set(b.map((c) => c >> 2)).size < b.length
    const maxSuit = (b: Card[]): number => Math.max(...[0, 1, 2, 3].map((s) => b.filter((c) => (c & 3) === s).length))
    const build = (): { board: Card[]; ranked: { combo: readonly [Card, Card]; score: number }[]; distinct: number[] } => {
      const board = deal(rng, 5)
      const ranked = allCombos(board)
        .map((combo) => ({ combo, score: evaluate([...combo, ...board]) }))
        .sort((x, y) => y.score - x.score)
      return { board, ranked, distinct: [...new Set(ranked.map((r) => r.score))] }
    }
    const { board, ranked, distinct } = until(build, (x) => {
      if (x.distinct.length < 8) return false
      if (d === 1) return !paired(x.board) && maxSuit(x.board) <= 2
      if (d === 2) return !paired(x.board) && maxSuit(x.board) >= 3
      return paired(x.board)
    })
    const withScore = (score: number): readonly [Card, Card] => pick(rng, ranked.filter((r) => r.score === score)).combo
    const nutCombo = withScore(distinct[0])
    const others = [distinct[1], ...sample(rng, distinct.slice(2, 7), 2)].map(withScore)
    const high = (c: readonly [Card, Card]): Card[] => [...c].sort((x, y) => (y >> 2) - (x >> 2))
    const opts = shuffle(rng, [
      { id: 'ok', label: pretty(nutCombo, true), cards: high(nutCombo) },
      ...others.map((c, i) => ({ id: `w${i}`, label: pretty(c, true), cards: high(c) })),
    ])
    const why = paired(board)
      ? 'Das Board ist gepaart, damit sind Full House und Vierling möglich.'
      : maxSuit(board) >= 3
        ? 'Drei oder mehr Karten einer Farbe liegen aus: Ein Flush ist möglich und schlägt jede Straight.'
        : 'Kein Paar und kein Flush möglich: Hier ist die beste Straight oder, falls keine geht, das höchste Set die Obergrenze.'
    return choice({
      prompt: 'Welche Hole Cards sind auf diesem Board die Nuts?',
      scene: { board },
      options: opts,
      correct: 'ok',
      headline: pretty(nutCombo, true),
      explain: `Die Nuts sind hier ${describeScore(distinct[0])}. ${why}`,
      reveal: {
        hands: [{ label: 'Die Nuts', cards: high(nutCombo), note: describeScore(distinct[0]) }],
        board,
        glow: bestFive([...nutCombo, ...board]),
      },
    })
  },
}

const SPOT_QUESTIONS: { q: string; a: Position }[] = [
  { q: 'Wer handelt preflop als Erster?', a: 'UTG' },
  { q: 'Wer handelt preflop als Letzter?', a: 'BB' },
  { q: 'Wer handelt nach dem Flop als Erster?', a: 'SB' },
  { q: 'Wer handelt nach dem Flop als Letzter?', a: 'BTN' },
  { q: 'Welche Position sitzt direkt rechts vom Button?', a: 'CO' },
  { q: 'Welche Position sitzt direkt links vom Button?', a: 'SB' },
  { q: 'Welche Position sitzt direkt links vom Big Blind?', a: 'UTG' },
  { q: 'Welche Position liegt zwischen UTG und Cutoff?', a: 'HJ' },
]
const ORDER_TEXT = `Reihenfolge preflop: ${PREFLOP.join(', ')}. Ab dem Flop: ${POSTFLOP.join(', ')}.`

const position: DrillType = {
  id: 'm1-position',
  moduleId: 1,
  title: 'Positions-Quiz',
  goal: 'Positionen und Reihenfolge sicher kennen und wissen, wer Position hat.',
  levels: ['Namen und Reihenfolge der sechs Plätze', 'Zwei Spieler: Wer hat Position?', 'Mehrere Spieler: Wer handelt nach dem Flop zuerst oder zuletzt?'],
  concepts: ['m1-position'],
  context: 'cash',
  sources: ['MIT L3', 'Coach'],
  feedbackTemplate: 'BTN. {Reihenfolge}. Position = Information.',
  speedTargetMs: 4000,
  testTimeMs: 25_000,
  generate(rng: Rng, d) {
    if (d === 1) {
      const { q, a } = pick(rng, SPOT_QUESTIONS)
      const wrong = sample(rng, PREFLOP.filter((p) => p !== a), 3)
      return choice({
        prompt: q,
        scene: { seats: seats('BTN') },
        options: shuffle(rng, [a, ...wrong]).map((p) => ({ id: p, label: p })),
        correct: a,
        explain: ORDER_TEXT,
      })
    }
    if (d === 2) {
      const [hero, villain] = sample(rng, PREFLOP, 2)
      const heroIp = POSTFLOP.indexOf(hero) > POSTFLOP.indexOf(villain)
      const active = Object.fromEntries(PREFLOP.filter((p) => p !== hero && p !== villain).map((p) => [p, { folded: true }]))
      return choice({
        prompt: `Du sitzt ${AT[hero]}, dein Gegner ${AT[villain]}. Wer hat nach dem Flop Position?`,
        scene: { seats: seats(hero, { ...active, [villain]: { info: 'Gegner' } }) },
        options: [
          { id: 'hero', label: 'Du' },
          { id: 'villain', label: 'Der Gegner' },
        ],
        correct: heroIp ? 'hero' : 'villain',
        headline: heroIp ? 'Du' : 'Der Gegner',
        explain: `Position hat, wer später handelt. Ab dem Flop gilt die Reihenfolge ${POSTFLOP.join(', ')}. ${heroIp ? hero : villain} ist nach ${heroIp ? villain : hero} dran und sieht dessen Aktion zuerst.`,
      })
    }
    const inHand = sample(rng, PREFLOP, randRange(rng, 3, 4))
    const hero = pick(rng, inHand)
    const first = rng() < 0.5
    const ordered = POSTFLOP.filter((p) => inHand.includes(p))
    const answer = first ? ordered[0] : ordered[ordered.length - 1]
    const folded = Object.fromEntries(PREFLOP.filter((p) => !inHand.includes(p)).map((p) => [p, { folded: true }]))
    return choice({
      prompt: `Flop. Noch dabei: ${PREFLOP.filter((p) => inHand.includes(p)).join(', ')}. Wer handelt als ${first ? 'Erster' : 'Letzter'}?`,
      scene: { seats: seats(hero, folded) },
      options: PREFLOP.filter((p) => inHand.includes(p)).map((p) => ({ id: p, label: p })),
      correct: answer,
      explain: `Ab dem Flop gilt die Reihenfolge ${POSTFLOP.join(', ')}. Von den verbliebenen Spielern ist das ${ordered.join(' → ')}. ${first ? 'Wer zuerst handeln muss, hat die schlechteste Position.' : 'Wer zuletzt handelt, hat Position auf alle anderen.'}`,
    })
  },
}

const stack: DrillType = {
  id: 'm1-stack',
  moduleId: 1,
  title: 'Effektiver-Stack-Quiz',
  goal: 'Den effektiven Stack in jeder Situation sofort bestimmen.',
  levels: ['Heads-up: zwei Stacks', 'Drei Spieler im Pot', 'Vier bis fünf Spieler, einige haben schon gefoldet'],
  concepts: ['m1-stack'],
  context: 'cash',
  sources: ['MIT L1'],
  feedbackTemplate: '35 $. Größter Gegner-Stack im Spiel: X; kleinerer von deinem Stack und X.',
  speedTargetMs: 6000,
  testTimeMs: 30_000,
  generate(rng: Rng, d) {
    const players = d === 1 ? 2 : d === 2 ? 3 : randRange(rng, 4, 5)
    const foldedCount = d === 3 ? randRange(rng, 1, players - 2) : 0
    const positions = sample(rng, PREFLOP, players)
    const hero = positions[0]
    const size = (): number => 5 * randRange(rng, 3, 40)
    const stacks = until(
      () => positions.map(size),
      (xs) => new Set(xs).size === xs.length,
    )
    const folded = new Set(positions.slice(1, 1 + foldedCount))
    const live = positions.slice(1).filter((p) => !folded.has(p))
    const liveStacks = live.map((p) => stacks[positions.indexOf(p)])
    const biggest = Math.max(...liveStacks)
    const answer = effectiveStack(stacks[0], liveStacks)
    const detail = Object.fromEntries(
      PREFLOP.map((p) => {
        const i = positions.indexOf(p)
        return [p, i < 0 ? { folded: true } : { info: usd(stacks[i]), folded: folded.has(p), action: folded.has(p) ? 'Fold' : undefined }]
      }),
    )
    const smallestAtTable = Math.min(...stacks)
    return numeric({
      prompt: 'Wie groß ist dein effektiver Stack in dieser Hand?',
      scene: { seats: seats(hero, detail) },
      unit: '$',
      answer,
      tolerance: 0,
      explain: (value) => {
        const base = `Größter gegnerischer Stack im Spiel: ${usd(biggest)}. Der kleinere von deinen ${usd(stacks[0])} und ${usd(biggest)} ist ${usd(answer)}. Mehr kannst du nicht verlieren.`
        if (value !== null && value !== answer && value === smallestAtTable) {
          return `${base} Es zählt nicht der kleinste Stack am Tisch, sondern der größte Gegner, der noch dabei ist.`
        }
        if (value !== null && value !== answer && foldedCount > 0 && stacks.includes(value)) {
          return `${base} Stacks von Spielern, die gefoldet haben, spielen keine Rolle.`
        }
        return base
      },
    })
  },
}

export const drills: DrillType[] = [showdown, nuts, position, stack]
export const tools: NonNullable<ModuleDef['tools']> = []
