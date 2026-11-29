import type { Position } from '../../engine/betting'
import { type Combo, parseCards } from '../../engine/cards'
import { icm } from '../../engine/icm'
import { effectiveStack, ev, mRatio, pushEv } from '../../engine/math'
import { type HandRanking, topPercentOf, topRange } from '../../engine/ranking'
import { ALL_CLASSES, type HandClass, parseRange, rangeCombos, rangePercent } from '../../engine/ranges'
import { type Rng, pick, randRange, sample } from '../../engine/rng'
import {
  BB_CALL_MULTIPLIER, BROADWAY_RANGE, CALL_VS_PUSH, M_ZONES, TOP_10, TOURNAMENT_SIZING, bbCallMultiplier, bbCallPct,
  callRangeMultiplier, mZone, pushAmounts, pushRule, requiredEquityVsPush, ruleRange, sbPushPct, startingPot,
} from '../../engine/tournament'
import { choice, numeric } from '../build'
import { bigBlinds, num, pct, signed } from '../format'
import { AT, PREFLOP, comboOf, seats, until } from '../gen'
import type { Concept, DrillType, Env, ItemBody, Lesson, ModuleDef, Scene, SceneSeat } from '../types'

/** Modul 6: Turnier & Push/Fold [MIT L1, L4, L5]. Turnier-Kontext: Chips statt Dollar, Regeln nach MIT. */
export const concepts: Concept[] = [
  { id: 'm6-m', moduleId: 6, title: 'M-Ratio' },
  { id: 'm6-zonen', moduleId: 6, title: 'M-Zonen' },
  { id: 'm6-push', moduleId: 6, title: 'Push oder Fold' },
  { id: 'm6-call', moduleId: 6, title: 'Call gegen einen Push' },
  { id: 'm6-icm', moduleId: 6, title: 'ICM: Chip-EV und $EV' },
]

// MIT-Beispiel „Scenario A“ [MIT L4]: Heads-up, Blinds 125/250, Ante 25, effektiver Stack 1.100.
const A = { stack: 1100, sb: 125, bb: 250, ante: 25, players: 2, heroPosted: 150, callerPosted: 275 }
const A_AMT = pushAmounts(A)
const A_CALL = 0.276
const A_WIN = 0.3426
const A_CALLED = ev(A_WIN, A_AMT.winAmt, A_AMT.loseAmt)

const zoneLine = (i: number): string => {
  const z = M_ZONES[i]
  const span = z.max === Infinity ? `M über ${z.min}` : z.min === 0 ? `M unter ${z.max}` : `M ${z.min} bis ${z.max}`
  return `**${span}: ${z.name}.** ${z.advice}`
}

const ICM3 = icm([5000, 2500, 2500], [1000, 600, 400])

export const lessons: Lesson[] = [
  {
    id: 'm6-m',
    moduleId: 6,
    title: 'M-Ratio und Tempo',
    minutes: 5,
    cards: [
      {
        kind: 'concept',
        title: 'Wie viele Runden überlebst du?',
        question: { prompt: 'Dein Stack: 3.000. Blinds 100/200, keine Antes. Wie groß ist dein M?', options: ['10', '15', '30', '6'], correct: 0 },
        body: [
          'Im Turnier zählt nicht, wie viele Big Blinds du hast, sondern wie teuer eine Runde ist. **M = effektiver Stack / (Small Blind + Big Blind + alle Antes)**.',
          'M sagt dir, wie viele Runden du ohne zu spielen überstehst. Hier: 3.000 / 300 = 10 Runden.',
        ],
        rule: 'M = effektiver Stack / (Small Blind + Big Blind + alle Antes).',
        sources: ['MIT L1'],
      },
      {
        kind: 'worked',
        title: 'Antes machen jede Runde teurer',
        intro: 'Derselbe Stack von 3.000 bei Blinds 100/200. Jetzt zahlen neun Spieler je 25 Ante.',
        steps: [
          { label: 'Antes pro Runde', calc: '9 × 25', result: '225' },
          { label: 'Kosten einer Runde', calc: '100 + 200 + 225', result: num(startingPot({ sb: 100, bb: 200, ante: 25, players: 9 })) },
          { label: 'M', calc: '3.000 / 525', result: num(mRatio(3000, 100, 200, 225), 1) },
        ],
        rule: 'Mit Antes schrumpft dein M, ohne dass dein Stack kleiner wird.',
        sources: ['MIT L1'],
      },
      {
        kind: 'concept',
        title: 'Tempo',
        question: {
          prompt: 'Was nennt der MIT-Kurs das wichtigste Konzept im Turnier?',
          options: ['Tempo: den Stack ohne Showdowns aufbauen', 'Möglichst früh verdoppeln', 'Bis zur Bubble jede Hand folden'],
          correct: 0,
        },
        body: [
          'Ein Turnier hat drei Phasen: **Early** (spielt sich fast wie Cash, Chip-EV ≈ $EV), **Bubble und frühe Cashes**, dann **Late Game und Final Table**.',
          'Weil die Blinds steigen, musst du ständig Chips dazugewinnen, nur um dein M zu halten. Das Ziel heißt **Tempo**: den Stack mit Steals aufbauen, ohne Showdown. Freiwillige Coinflips sind unnötiges Risiko, solange du anders an Chips kommst.',
        ],
        rule: 'Tempo: den Stack ohne Showdowns aufbauen und freiwillige Coinflips meiden.',
        sources: ['MIT L5'],
      },
    ],
  },
  {
    id: 'm6-zonen',
    moduleId: 6,
    title: 'Die M-Zonen',
    minutes: 4,
    cards: [
      {
        kind: 'concept',
        title: 'Fünf Zonen, fünf Spielweisen',
        question: {
          prompt: 'Dein M ist 5. Welche Optionen hast du preflop?',
          options: ['Nur All-in oder Fold', 'Raise auf 3 Big Blinds oder Fold', 'Limpen und den Flop ansehen', 'Mit kleinen Paaren auf ein Set callen'],
          correct: 0,
        },
        body: [zoneLine(0), zoneLine(1), zoneLine(2), zoneLine(3), zoneLine(4)],
        rule: 'M unter 2 Dead Zone · 2 bis 8 nur All-in oder Fold · 8 bis 12 Steal/Re-Steal · 12 bis 30 Value · über 30 Set-Mining.',
        sources: ['MIT L5'],
      },
      {
        kind: 'concept',
        title: 'Warum du nie in die Dead Zone fallen darfst',
        question: {
          prompt: 'Was verlierst du, wenn dein M unter 2 fällt?',
          options: ['Die Fold Equity: Jeder callt deinen kleinen Push', 'Das Recht zu raisen', 'Deine Position'],
          correct: 0,
        },
        body: [
          'Ein Push gewinnt auf zwei Wegen: Alle folden, oder du gewinnst den Showdown. Mit M unter 2 ist dein All-in so klein, dass die Gegner fast immer callen. Der erste Weg ist weg.',
          'Deshalb pushst du rechtzeitig, solange dein Stack noch jemanden zum Folden bringt. Unter M = 1 solltest du nie fallen.',
        ],
        rule: 'Pushe, solange dein Stack noch Folds erzwingt, und falle nie unter M = 1.',
        sources: ['MIT L5'],
      },
    ],
  },
  {
    id: 'm6-pushev',
    moduleId: 6,
    title: 'Push-EV',
    minutes: 6,
    cards: [
      {
        kind: 'concept',
        title: 'Zwei Wege zum Gewinn',
        question: {
          prompt: 'Heads-up, M 8, du hältst 9♠ 6♥. Dein Gegner callt einen Push mit rund 28 % seiner Hände. Push oder Fold?',
          options: ['Push: Er foldet so oft, dass selbst 96o Gewinn macht', 'Fold: 96o ist zu schwach', 'Egal'],
          correct: 0,
          scene: { hands: [{ label: 'Du', cards: parseCards('9s 6h') }] },
        },
        body: [
          '**EV(Push) = Fold% × Pot + Call% × [Win% × WinAmt − (1 − Win%) × LoseAmt]**. Ein Fold hat EV 0: Was du schon gesetzt hast, ist weg.',
          'Die Annahmen dahinter: Der Gegner callt mit seinen besten x % der Hände, es zählen nur Chips, ICM bleibt außen vor.',
          'Der erste Teil ist oft so groß, dass die Qualität deiner Hand kaum zählt.',
        ],
        rule: 'EV(Push) = Fold% × Pot + Call% × [Win% × WinAmt − (1 − Win%) × LoseAmt]; EV(Fold) = 0.',
        sources: ['MIT L4'],
      },
      {
        kind: 'worked',
        title: '96o heads-up pushen',
        intro:
          'Blinds 125/250, Ante 25. Der Big Blind hat 1.100, du deckst ihn. Du hältst 9♠ 6♥ im Small Blind; er callt mit 22+, A2+ und allen Broadway-Händen: 27,6 % der Hände.',
        scene: {
          seats: [
            { pos: 'SB', hero: true, action: 'SB 125', info: '3.400' },
            { pos: 'BB', action: 'BB 250', info: '1.100' },
          ],
          center: `Pot ${num(A_AMT.pot)}`,
          hands: [{ label: 'Du', cards: parseCards('9s 6h') }],
        },
        steps: [
          { label: 'Pot: Blinds und Antes', calc: '125 + 250 + 25 + 25', result: num(A_AMT.pot) },
          { label: 'Er foldet', calc: `72,4 % × ${num(A_AMT.pot)}`, result: `+${num((1 - A_CALL) * A_AMT.pot, 1)}` },
          { label: 'WinAmt: Pot plus sein Rest', calc: '425 + (1.100 − 275)', result: num(A_AMT.winAmt) },
          { label: 'LoseAmt: dein Rest bis 1.100', calc: '1.100 − 150', result: num(A_AMT.loseAmt) },
          { label: 'EV, wenn er callt (Win% 34,26 %)', calc: '34,26 % × 1.250 − 65,74 % × 950', result: num(A_CALLED, 1) },
          { label: 'Er callt', calc: `27,6 % × (${num(A_CALLED, 1)})`, result: num(A_CALL * A_CALLED, 1) },
          { label: 'EV(Push)', calc: '307,7 − 54,2', result: `+${num(pushEv(A_CALL, A_AMT.pot, A_WIN, A_AMT.winAmt, A_AMT.loseAmt), 1)}` },
        ],
        rule: 'Selbst mit 34 % Equity ist der Push klar profitabel, die Fold Equity trägt ihn.',
        sources: ['MIT L4'],
      },
      {
        kind: 'worked',
        title: 'Jetzt du',
        intro: 'Pot 400. Dein Gegner callt in 25 % der Fälle. Wenn er callt, gewinnst du in 40 % der Fälle 1.400 und verlierst sonst 1.000.',
        steps: [
          { label: 'Er foldet', calc: '75 % × 400', result: '+300', blank: { answer: 300, tolerance: 1, unit: 'Chips' } },
          { label: 'EV, wenn er callt', calc: '40 % × 1.400 − 60 % × 1.000', result: '−40', blank: { answer: -40, tolerance: 2, unit: 'Chips' } },
          { label: 'EV(Push)', calc: '300 + 25 % × (−40)', result: `+${num(pushEv(0.25, 400, 0.4, 1400, 1000))}`, blank: { answer: pushEv(0.25, 400, 0.4, 1400, 1000), tolerance: 2, unit: 'Chips' } },
        ],
        rule: 'Erst den Fold-Teil rechnen, dann den Call-Teil, am Ende beides addieren.',
        sources: ['MIT L4'],
      },
    ],
  },
  {
    id: 'm6-regeln',
    moduleId: 6,
    title: 'Push-Faustregeln',
    minutes: 5,
    cards: [
      {
        kind: 'concept',
        title: 'Wann pushen, aus welcher Position?',
        question: {
          prompt: 'M = 7, du sitzt UTG. Mit welcher Range pushst du laut Faustregel?',
          options: [`Top 10 % (${TOP_10})`, 'Mit jeder Hand', 'Nur mit QQ+ und AK', 'Gar nicht'],
          correct: 0,
        },
        body: [
          `**Bei M < 10 immer die Top 10 %** (${TOP_10}; exakt ${num(rangePercent(parseRange(TOP_10)), 2)} %), aus jeder Position.`,
          `**Bei M < 5 aus Late Position die Broadway-Range** (${BROADWAY_RANGE}; exakt ${num(rangePercent(parseRange(BROADWAY_RANGE)), 2)} %).`,
          '**Bei M < 1 sehr weit aus jeder Position**: Du hast kaum noch etwas zu verlieren.',
        ],
        rule: 'M < 10: Top 10 % · M < 5 in Late Position: Broadway · M < 1: sehr weit.',
        sources: ['MIT L4'],
      },
      {
        kind: 'concept',
        title: 'Blind gegen Blind',
        question: {
          prompt: 'Alle folden zu dir im Small Blind, M = 10. Wie viele Hände pushst du mindestens?',
          options: ['Die Hälfte', 'Die besten 10 %', 'Die besten 25 %', 'Alle'],
          correct: 0,
        },
        body: [
          'Im Small Blind gegen den Big Blind steht nur noch ein Gegner im Weg. Die optimale Push-Range ist **100 % bei M = 1** und sinkt langsam bis auf **50 % bei M = 10**.',
          'Der größte Fehler in diesem Spot: weniger als 50 % der Hände zu pushen.',
          'Heads-up gilt Ähnliches: gegen tighte Gegner immer 100 %, sonst M 1 → 100 %, M 5 → 75 %, M 10 → 50 %.',
        ],
        rule: 'SB gegen BB: 100 % bei M = 1, 50 % bei M = 10, nie weniger als die Hälfte.',
        sources: ['MIT L4'],
      },
    ],
  },
  {
    id: 'm6-call',
    moduleId: 6,
    title: 'Callen ist schwerer als Pushen',
    minutes: 6,
    cards: [
      {
        kind: 'concept',
        title: 'Das Gap-Konzept',
        question: {
          prompt: 'Warum brauchst du zum Callen eine stärkere Hand als zum Pushen?',
          options: ['Beim Call fehlt die Fold Equity: Du musst den Showdown gewinnen', 'Weil Calls mehr Chips kosten', 'Weil der Pusher immer Asse hat'],
          correct: 0,
        },
        body: [
          'Der Pusher gewinnt, wenn alle folden **oder** wenn er den Showdown gewinnt. Der Caller hat nur den zweiten Weg.',
          'Die Lücke zwischen den Händen, mit denen man pushen kann, und denen, mit denen man callen kann, heißt **Gap**. Sie wird größer, je mehr Spieler noch hinter dir sitzen.',
        ],
        rule: 'Callen braucht eine deutlich stärkere Hand als Pushen.',
        sources: ['MIT L5'],
      },
      {
        kind: 'concept',
        title: 'Big Blind gegen einen Small-Blind-Push',
        question: {
          prompt: 'M = 6, der Small Blind pusht 60 % seiner Hände. Wie weit callst du im Big Blind?',
          options: ['Mit rund 40 %', 'Mit rund 60 %', 'Mit rund 20 %', 'Mit allem'],
          correct: 0,
        },
        body: [
          'Faustregel: **Call% = Push% × Multiplikator**, höchstens 100 %. Der Multiplikator hängt an deinem M:',
          BB_CALL_MULTIPLIER.map((r) => `**M ${r.m}:** ${r.text}`).join(' · '),
          `Bei M = 6 und einem Push mit 60 % also 60 % × 2/3 = ${num(bbCallPct(60, 6))} %. Mit sehr kleinem M callst du fast alles, denn du bekommst riesige Pot Odds.`,
        ],
        rule: 'BB-Call% = Push% × Multiplikator: M 1 → 10×, M 2 → 2×, M 4 → 1×, M 6 → 2/3×, M 9 → 1/2×.',
        sources: ['MIT L4'],
      },
      {
        kind: 'concept',
        title: 'Calls aus anderen Positionen',
        question: {
          prompt: 'Vor dir pusht jemand, hinter dir sitzen noch zwei Spieler. Wie viel Equity brauchst du etwa?',
          options: ['60 %', '50 %', '55 %', '75 %'],
          correct: 0,
        },
        body: [
          'Jeder Spieler hinter dir kann mit einer starken Hand aufwachen. Deshalb: **nötige Equity ≈ 50 % + 5 % je Spieler, der nach dir noch handelt**.',
          `Als Range gerechnet gilt **Call-Range = Push-Range × Multiplikator**: ${CALL_VS_PUSH.map((r) => `${r.behind} dahinter: ${pct(r.mult)}`).join(' · ')}.`,
        ],
        rule: 'Nötige Equity für den Call ≈ 50 % + 5 % je Spieler hinter dir.',
        sources: ['MIT L4'],
      },
    ],
  },
  {
    id: 'm6-icm',
    moduleId: 6,
    title: 'ICM: Chips sind kein Geld',
    minutes: 6,
    cards: [
      {
        kind: 'concept',
        title: 'Chip-EV und $EV',
        question: {
          prompt: 'Drei Spieler, Preise 1.000 / 600 / 400. Du hast die Hälfte aller Chips. Wie viel vom Preisgeld gehört dir rechnerisch?',
          options: ['Weniger als die Hälfte', 'Genau die Hälfte', 'Mehr als die Hälfte'],
          correct: 0,
        },
        body: [
          'Im Cash Game ist jeder Chip gleich viel wert. Im Turnier nicht: Der Sieger bekommt nie das ganze Preisgeld, also ist ein doppelter Stack nicht doppelt so viel wert.',
          'Das **Independent Chip Model** rechnet Stacks in Geld um: Die Chance auf Platz 1 entspricht deinem Chip-Anteil; für die Plätze danach rechnet man mit den übrigen Spielern weiter.',
        ],
        rule: 'ICM wandelt Chip-EV in $EV um: Doppelt so viele Chips sind nicht doppelt so viel wert.',
        sources: ['MIT L5'],
      },
      {
        kind: 'worked',
        title: 'Der Chipleader mit 5.000 von 10.000',
        intro: 'Stacks 5.000 / 2.500 / 2.500, Preise 1.000 / 600 / 400. Was ist der Stack des Chipleaders wert?',
        steps: [
          { label: 'Chance auf Platz 1: sein Chip-Anteil', calc: '5.000 / 10.000', result: '50 %' },
          { label: 'Chance auf Platz 2: ein anderer gewinnt (50 %), dann hat er 5.000 von 7.500', calc: '50 % × 2/3', result: '33,3 %' },
          { label: 'Chance auf Platz 3: der Rest', calc: '100 % − 50 % − 33,3 %', result: '16,7 %' },
          { label: '$EV', calc: '50 % × 1.000 + 33,3 % × 600 + 16,7 % × 400', result: num(ICM3[0], 2) },
        ],
        rule: `Mit 50 % der Chips gehören ihm ${num(ICM3[0], 0)} von 2.000, die beiden anderen haben je ${num(ICM3[1], 0)}.`,
        sources: ['MIT L5'],
      },
      {
        kind: 'concept',
        title: 'Verlorene Chips schmerzen mehr',
        question: {
          prompt: 'Bubble: Du kannst einen Coinflip um deinen ganzen Stack nehmen. Was sagt ICM?',
          options: ['Eher folden: Das Ausscheiden kostet mehr, als die Verdopplung bringt', 'Immer callen, ein Coinflip ist fair', 'ICM spielt hier keine Rolle'],
          correct: 0,
        },
        body: [
          'Verdoppelst du, steigt dein $EV, aber nicht auf das Doppelte. Verlierst du, bist du raus und bekommst nichts. Ein Coinflip, der in Chips fair ist, kostet in Geld.',
          'Am stärksten wirkt das an der **Bubble**: etwa die letzten 10 % des Felds vor den Geldrängen. Die meisten Amateure spielen dort allerdings **zu** tight. Wer das ausnutzt, stiehlt sich einen großen Stack zusammen.',
        ],
        rule: 'Unter ICM brauchst du für einen Call mehr Equity, als die Pot Odds verlangen.',
        sources: ['MIT L5'],
      },
    ],
  },
  {
    id: 'm6-postflop',
    moduleId: 6,
    title: 'Postflop im Turnier',
    minutes: 3,
    cards: [
      {
        kind: 'concept',
        title: 'Standardgrößen bei M über 10',
        question: {
          prompt: 'Turnier, M = 20, zwei Spieler haben vor dir gelimpt. Wie groß raist du laut MIT-Kurs?',
          options: ['5 Big Blinds: 3 plus 1 pro Caller', '2,5 Big Blinds', '3 Big Blinds', 'All-in'],
          correct: 0,
        },
        body: ['Solange dein M über 10 liegt, spielst du normales Poker mit festen Größen. Der MIT-Kurs und die Cash-Module dieser App nennen verschiedene Zahlen, beides passt zu seinem Umfeld.'],
        contrast: {
          mit: `Open ${bigBlinds(TOURNAMENT_SIZING.openBb)} plus ${bigBlinds(TOURNAMENT_SIZING.perCallerBb)} pro Caller vor dir. C-Bet rund 2/3 Pot; sie muss in etwa ${pct(TOURNAMENT_SIZING.cbetMustWork)} der Fälle durchgehen. Auch gegen Draws rund 2/3 Pot.`,
          mitSource: 'MIT L5',
          coach: 'Open 2,5 Big Blinds, im Cash Game dieser App also 2,50 $. C-Bet 33 % Pot auf trockenen Boards mit Range-Vorteil, 75 % Pot auf nassen Boards, die den Caller treffen.',
          context:
            'Die MIT-Zahlen stammen aus Live-Turnieren um 2015: größere Opens gegen Gegner, die zu viel callen, und eine robuste Einheitsgröße nach dem Flop. Im modernen Online-Cash-Spiel mit 100 Big Blinds tiefen Stacks sind kleinere, an das Board angepasste Größen Standard.',
        },
        rule: 'Im Turnier bei M > 10: Open 3 Big Blinds + 1 pro Caller, C-Bet rund 2/3 Pot.',
        sources: ['MIT L5', 'Coach'],
      },
    ],
  },
  {
    id: 'm6-erklaeren',
    moduleId: 6,
    title: 'Erklär’s: Push oder Fold',
    minutes: 2,
    cards: [
      {
        kind: 'teachback',
        title: 'Der kurze Stack',
        task: 'Erkläre in 60 Sekunden, wie du mit einem kurzen Stack im Turnier entscheidest.',
        checklist: [
          'M = effektiver Stack / (Small Blind + Big Blind + alle Antes)',
          'M 2 bis 8: nur All-in oder Fold',
          'Push-EV = Fold% × Pot + Call% × EV im Showdown',
          'M < 10: mindestens die Top 10 % pushen; SB gegen BB mindestens die Hälfte',
          'Callen braucht eine stärkere Hand als Pushen (Gap)',
          'An der Bubble zählt $EV: verlorene Chips schmerzen mehr',
        ],
        sources: ['MIT L1', 'MIT L4', 'MIT L5'],
      },
    ],
  },
]

// ---------- Drills ----------

const round1 = (x: number): number => Math.round(x * 10) / 10

interface Blinds {
  sb: number
  bb: number
  ante: number
}
const BLIND_LEVELS: Blinds[] = [
  { sb: 50, bb: 100, ante: 0 },
  { sb: 100, bb: 200, ante: 25 },
  { sb: 150, bb: 300, ante: 25 },
  { sb: 200, bb: 400, ante: 50 },
  { sb: 300, bb: 600, ante: 75 },
  { sb: 500, bb: 1000, ante: 100 },
]

/** Turnier-Tisch mit einem Stack, der möglichst genau das gewünschte M ergibt. */
function tableFor(rng: Rng, wantM: number, players = 6): Blinds & { players: number; stack: number; pot: number; m: number } {
  const blinds = pick(rng, BLIND_LEVELS)
  const pot = startingPot({ ...blinds, players })
  const stack = Math.max(blinds.bb, Math.round((wantM * pot) / 25) * 25)
  return { ...blinds, players, stack, pot, m: stack / pot }
}

const blindsText = (t: Blinds): string => `${num(t.sb)}/${num(t.bb)}${t.ante ? `, Ante ${num(t.ante)}` : ''}`

/** Tisch-Ausschnitt fürs M: du am Button, dazu die beiden Blinds mit ihren Einsätzen (und, wenn bekannt, ihren Stacks). */
function blindTable(t: Blinds & { stack: number }, others?: readonly number[]): Pick<Scene, 'seats' | 'center'> {
  return {
    seats: [
      { pos: 'BTN', hero: true, info: num(t.stack) },
      { pos: 'SB', action: `SB ${num(t.sb)}`, info: others ? num(others[0]) : undefined },
      { pos: 'BB', action: `BB ${num(t.bb)}`, info: others ? num(others[1]) : undefined },
    ],
    center: t.ante ? `Ante ${num(t.ante)} je Spieler` : undefined,
  }
}

/** Sitzplätze je Spielerzahl, im Uhrzeigersinn ab dem Platz unten. */
const TABLE_SPOTS: Record<number, Position[]> = {
  2: ['BTN', 'UTG'],
  3: ['BTN', 'BB', 'HJ'],
  4: ['BTN', 'BB', 'UTG', 'HJ'],
  5: ['BTN', 'SB', 'BB', 'HJ', 'CO'],
  6: ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'],
}

/** Tisch mit den Stacks aller Spieler. `focus` sitzt unten und ist hervorgehoben; mit `you` heißt er „Du“. */
function stackTable(stacks: readonly number[], focus: number, opts: { you?: boolean; allIn?: number } = {}): SceneSeat[] {
  const spots = TABLE_SPOTS[stacks.length]
  return stacks.map((_, j) => {
    const k = (focus + j) % stacks.length
    return {
      pos: spots[j],
      hero: j === 0,
      label: opts.you && k === focus ? 'Du' : `Spieler ${k + 1}`,
      info: num(stacks[k]),
      action: k === opts.allIn ? 'All-in' : undefined,
    }
  })
}

const mDrill: DrillType = {
  id: 'm6-m',
  moduleId: 6,
  title: 'M-Rechner und Zonen-Quiz',
  goal: 'M im Kopf ausrechnen und sofort wissen, welche Zone und welche Spielweise dazugehört.',
  levels: ['M ausrechnen', 'Zone und Spielweise bestimmen', 'Mit effektivem Stack: Welcher Gegner zählt?'],
  concepts: ['m6-m', 'm6-zonen'],
  context: 'tournament',
  sources: ['MIT L1', 'MIT L5'],
  feedbackTemplate: 'M 5,7. 3.000 / (100 + 200 + 9 × 25).',
  speedTargetMs: 10_000,
  testTimeMs: 45_000,
  generate(rng, d) {
    const players = pick(rng, [6, 9])
    const want = pick(rng, [1.2, 1.6, 3, 4.5, 6, 7, 9, 10.5, 14, 18, 24, 34, 45])
    const t = tableFor(rng, want, players)
    const costs = `${num(t.sb)} + ${num(t.bb)}${t.ante ? ` + ${players} × ${num(t.ante)}` : ''} = ${num(t.pot)}`
    if (d === 1) {
      return numeric({
        prompt: 'Wie groß ist dein M?',
        scene: { ...blindTable(t), facts: [['Dein Stack', num(t.stack)], ['Blinds', blindsText(t)], ['Spieler', String(players)]] },
        unit: 'M',
        answer: round1(t.m),
        tolerance: 0.3,
        nearTolerance: 0.8,
        format: (x) => `M ${num(x, 1)}`,
        explain: `Eine Runde kostet ${costs}. ${num(t.stack)} / ${num(t.pot)} = ${num(t.m, 1)}.`,
        concepts: ['m6-m'],
        sources: ['MIT L1'],
      })
    }
    if (d === 2) {
      // Klar innerhalb einer Zone, nicht direkt an der Grenze.
      const zone = mZone(t.m)
      const ok = M_ZONES.every((z) => Math.abs(t.m - z.min) > 0.4)
      const m = ok ? t.m : zone.min + (Math.min(zone.max, 60) - zone.min) / 2
      const facts: [string, string][] = [['Dein M', num(m, 1)]]
      if (rng() < 0.5) {
        return choice({
          prompt: `Dein M ist ${num(m, 1)}. In welcher Zone bist du?`,
          scene: { facts },
          options: M_ZONES.map((z) => ({ id: z.id, label: z.name })),
          correct: mZone(m).id,
          explain: `${mZone(m).name}: ${mZone(m).advice} Die Grenzen liegen bei M = 2, 8, 12 und 30.`,
          concepts: ['m6-zonen'],
          sources: ['MIT L5'],
        })
      }
      const plans: Record<string, string> = {
        dead: 'Sofort pushen: Jede Runde kostet Fold Equity',
        steal: 'Nur All-in oder Fold',
        resteal: 'Mit rund 3 Big Blinds stehlen, per All-in re-stealen',
        value: 'Normales Poker mit Value-Bets',
        setmining: 'Auch kleine Paare callen, um ein Set zu treffen',
      }
      return choice({
        prompt: `Dein M ist ${num(m, 1)}. Was ist deine Spielweise?`,
        scene: { facts },
        options: M_ZONES.map((z) => ({ id: z.id, label: plans[z.id] })),
        correct: mZone(m).id,
        headline: plans[mZone(m).id],
        explain: `Mit M ${num(m, 1)} bist du in der ${mZone(m).name}. ${mZone(m).advice}`,
        concepts: ['m6-zonen'],
        sources: ['MIT L5'],
      })
    }
    // Effektiver Stack [MIT L1]: der kleinere von deinem Stack und dem größten Gegner im Spiel.
    const others = until(
      () => [1, 2].map(() => Math.round((t.stack * (0.3 + rng() * 1.6)) / 25) * 25),
      (xs) => xs.every((x) => x !== t.stack && x >= t.bb),
    )
    const eff = effectiveStack(t.stack, others)
    const m = eff / t.pot
    return numeric({
      prompt: 'Nur noch die beiden Blinds sind in der Hand. Mit welchem M rechnest du?',
      scene: {
        ...blindTable(t, others),
        facts: [['Dein Stack', num(t.stack)], ['Small Blind', num(others[0])], ['Big Blind', num(others[1])], ['Blinds', blindsText(t)], ['Spieler', String(players)]],
      },
      unit: 'M',
      answer: round1(m),
      tolerance: 0.3,
      nearTolerance: 0.8,
      format: (x) => `M ${num(x, 1)}`,
      explain: `Effektiver Stack: der kleinere von deinen ${num(t.stack)} und dem größten Gegner (${num(Math.max(...others))}) = ${num(eff)}. Eine Runde kostet ${costs}. ${num(eff)} / ${num(t.pot)} = ${num(m, 1)}.`,
      concepts: ['m6-m'],
      sources: ['MIT L1'],
    })
  },
}

const PUSH_FOLD = [
  { id: 'fold', label: 'Fold', hotkey: 'f' },
  { id: 'push', label: 'All-in', hotkey: 'r' },
]

/** Equity gegen die besten x % der Hände (laut Laufzeit-Ranking). */
async function equityVsTop(env: Env, ranking: HandRanking, hero: Combo, percent: number): Promise<number> {
  const range = percent >= 99.5 ? ALL_CLASSES : topRange(ranking, percent)
  return (await env.equity(hero, rangeCombos(range, [hero[0], hero[1]]), [])).equity
}

/** Handklasse in der Nähe einer Prozent-Marke des Rankings (für knappe, lehrreiche Spots). */
function classNear(rng: Rng, ranking: HandRanking, percent: number, spread: number): HandClass {
  const near = ranking.order.filter((c) => Math.abs(topPercentOf(ranking, c) - percent) <= spread)
  return pick(rng, near.length ? near : ranking.order)
}

const pushfold: DrillType = {
  id: 'm6-pushfold',
  moduleId: 6,
  title: 'Push/Fold-Trainer',
  goal: 'Mit kurzem Stack sicher entscheiden: All-in oder Fold.',
  levels: ['Small Blind gegen Big Blind', 'Open-Push aus Late Position', 'Alle Positionen, auch UTG und HJ'],
  concepts: ['m6-push'],
  context: 'tournament',
  sources: ['MIT L4'],
  feedbackTemplate: 'All-in. EV +1,2 Big Blinds: Er foldet X %, gegen seine Call-Range hast du Y % Equity.',
  speedTargetMs: 8000,
  testTimeMs: 40_000,
  async generate(rng, d, env) {
    const ranking = await env.ranking()
    for (let attempt = 0; ; attempt++) {
      const pos: Position = d === 1 ? 'SB' : d === 2 ? pick(rng, ['CO', 'BTN'] as const) : pick(rng, ['UTG', 'HJ', 'CO', 'BTN', 'SB'] as const)
      const t = tableFor(rng, pos === 'SB' ? pick(rng, [1, 2, 4, 6, 9]) : pick(rng, [1.5, 2.5, 3.5, 4.5, 6, 7.5, 9]))
      const rule = pushRule(t.m, pos)
      const inRule = ruleRange(rule)
      // Hände rund um die Kante der Faustregel sind die lehrreichsten; der Rest kommt aus der besseren Hälfte.
      const cls = rng() < 0.7 ? classNear(rng, ranking, Math.min(96, rule.pct), 14) : classNear(rng, ranking, 25, 25)
      const hero = comboOf(rng, cls)
      const after = PREFLOP.slice(PREFLOP.indexOf(pos) + 1)
      const heroPosted = t.ante + (pos === 'SB' ? t.sb : 0)
      // Jeder Spieler dahinter callt mit Push-Range × Multiplikator [MIT L4]; BB gegen SB nach der BB-Tabelle.
      const callers = await Promise.all(
        after.map(async (p, i) => {
          const behind = after.length - 1 - i
          const callPct = pos === 'SB' ? bbCallPct(rule.pct, t.m) : rule.pct * callRangeMultiplier(behind)
          const posted = t.ante + (p === 'SB' ? t.sb : p === 'BB' ? t.bb : 0)
          const amounts = pushAmounts({ ...t, heroPosted, callerPosted: posted })
          return { p, callPct, eq: await equityVsTop(env, ranking, hero, callPct), ...amounts }
        }),
      )
      let noCall = 1
      let value = 0
      for (const c of callers) {
        const pCall = c.callPct / 100
        value += noCall * pCall * ev(c.eq, c.winAmt, c.loseAmt)
        noCall *= 1 - pCall
      }
      value += noCall * t.pot
      const evBb = value / t.bb
      if (Math.abs(evBb) < 0.1 && attempt < 40) continue
      const correct = value > 0 ? 'push' : 'fold'
      // Die Faustregeln nennen Mindest-Ranges ("immer mindestens …"): Was darin liegt, wird gepusht.
      const inMin = inRule ? inRule.has(cls) : topPercentOf(ranking, cls) <= rule.pct
      // Widersprechen sich Faustregel und EV-Rechnung, ist auch die andere Antwort vertretbar.
      const acceptable = value > 0 && !inMin ? ['fold'] : value < 0 && inMin ? ['push'] : []
      const conflict =
        value > 0 && !inMin
          ? ' Die Faustregel nennt nur die Mindest-Range. So tight, wie die Gegner hier angenommen sind, macht auch diese Hand Gewinn. Callen sie weiter, gilt das nicht mehr.'
          : value < 0 && inMin
            ? ' Nach Faustregel wäre das ein Push; gegen so weite Calls, wie hier angenommen, lohnt er sich mit dieser Hand nicht.'
            : ''
      const detail: Partial<Record<Position, Omit<SceneSeat, 'pos'>>> = {}
      PREFLOP.slice(0, PREFLOP.indexOf(pos)).forEach((p) => (detail[p] = { folded: true, action: 'Fold' }))
      const last = callers[callers.length - 1]
      return choice({
        prompt: pos === 'SB' ? 'Alle folden zu dir im Small Blind. All-in oder Fold?' : `Alle vor dir folden. Du sitzt ${AT[pos]}. All-in oder Fold?`,
        scene: {
          seats: seats(pos, detail),
          hands: [{ label: `Du · ${pos}`, cards: [...hero] }],
          facts: [['Dein Stack', num(t.stack)], ['Blinds', blindsText(t)], ['Pot', num(t.pot)], ['Dein M', num(t.m, 1)]],
        },
        options: PUSH_FOLD,
        correct,
        acceptable,
        explain:
          `EV(Push) = ${signed(evBb)} Big Blinds. Alle folden in ${pct(noCall)} der Fälle und du gewinnst den Pot von ${num(t.pot)}; ` +
          `${callers.length === 1 ? `der ${last.p} callt mit ${num(last.callPct)} % seiner Hände, dagegen hast du ${pct(last.eq, 1)} Equity` : `gegen die Call-Range des ${last.p} (${num(last.callPct, 1)} %) hast du ${pct(last.eq, 1)} Equity`}. ${rule.text}${conflict} Annahmen: Chip-EV, kein ICM.`,
        evLoss: (chosen) => (chosen === null || acceptable.includes(chosen) ? undefined : Math.abs(evBb)),
        ruleCheck: {
          rule: 'Faustregel (Mindest-Range)',
          ruleValue: inMin ? 'Push' : 'keine Aussage, die Hand liegt außerhalb',
          exactValue: `EV(Push) ${signed(evBb)} Big Blinds`,
          flips: inMin ? value < 0 : undefined,
          note: 'Exakt gerechnet unter den MIT-Annahmen: Die Gegner callen mit ihren besten x % der Hände, Equity per Engine.',
        },
      })
    }
  },
}

const bbcall: DrillType = {
  id: 'm6-bbcall',
  moduleId: 6,
  title: 'BB-Call-Trainer',
  goal: 'Gegen einen Push richtig callen, im Big Blind und aus anderen Positionen.',
  levels: ['Big Blind gegen SB-Push bei sehr kleinem M', 'Big Blind gegen SB-Push bei M 4 bis 9', 'Calls aus anderen Positionen mit Spielern dahinter'],
  concepts: ['m6-call'],
  context: 'tournament',
  sources: ['MIT L4'],
  feedbackTemplate: 'Call. Du brauchst X % Equity, hast Y % gegen seine Push-Range.',
  speedTargetMs: 8000,
  testTimeMs: 40_000,
  async generate(rng, d, env): Promise<ItemBody> {
    const ranking = await env.ranking()
    const options = [
      { id: 'fold', label: 'Fold', hotkey: 'f' },
      { id: 'call', label: 'Call', hotkey: 'c' },
    ]
    for (let attempt = 0; ; attempt++) {
      if (d < 3) {
        const t = tableFor(rng, pick(rng, d === 1 ? [1, 2] : [4, 6, 9]))
        const row = bbCallMultiplier(t.m)
        const pushPct = pick(rng, [Math.round(sbPushPct(t.m) / 5) * 5, 40, 60, 80, 100])
        const callPct = bbCallPct(pushPct, t.m)
        const cls = rng() < 0.6 ? classNear(rng, ranking, Math.min(96, callPct), 14) : pick(rng, ALL_CLASSES)
        const hero = comboOf(rng, cls)
        const eq = await equityVsTop(env, ranking, hero, pushPct)
        const call = t.stack - t.bb - t.ante
        const win = t.pot + (t.stack - t.sb - t.ante)
        const need = call / (call + win)
        const value = ev(eq, win, call) / t.bb
        if (Math.abs(value) < 0.1 && attempt < 40) continue
        const ruleSays = topPercentOf(ranking, cls) <= callPct
        return choice({
          prompt: `Der Small Blind geht all-in (er pusht hier rund ${pushPct} % seiner Hände). Du sitzt im Big Blind. Call oder Fold?`,
          scene: {
            seats: seats('BB', { SB: { action: 'All-in' }, UTG: { folded: true }, HJ: { folded: true }, CO: { folded: true }, BTN: { folded: true } }),
            hands: [{ label: 'Du · BB', cards: [...hero] }],
            facts: [['Effektiver Stack', num(t.stack)], ['Blinds', blindsText(t)], ['Dein M', num(t.m, 1)], ['Call', num(call)]],
          },
          options,
          correct: value > 0 ? 'call' : 'fold',
          explain: `Du zahlst ${num(call)}, um ${num(win)} zu gewinnen: nötig sind ${pct(need, 1)} Equity. Gegen seine Push-Range hast du ${pct(eq, 1)}. EV des Calls: ${signed(value)} Big Blinds. Faustregel: Call% = ${pushPct} % × ${row.text} = ${num(callPct)} %.`,
          evLoss: (chosen) => (chosen === null ? undefined : Math.abs(value)),
          ruleCheck: {
            rule: `Faustregel (Top ${num(callPct)} %)`,
            ruleValue: ruleSays ? 'Call' : 'Fold',
            exactValue: `${pct(eq, 1)} Equity, nötig ${pct(need, 1)}`,
            flips: ruleSays !== value > 0,
          },
        })
      }
      // Call gegen einen Push aus früherer Position: 50 % + 5 % je Spieler dahinter.
      const pusher = pick(rng, ['UTG', 'HJ', 'CO'] as const)
      const later = PREFLOP.slice(PREFLOP.indexOf(pusher) + 1)
      const heroPos = pick(rng, later)
      const behind = PREFLOP.length - 1 - PREFLOP.indexOf(heroPos)
      const t = tableFor(rng, pick(rng, [3, 4.5, 6, 8]))
      const rule = pushRule(t.m, pusher)
      const need = requiredEquityVsPush(behind)
      const callPct = rule.pct * callRangeMultiplier(behind)
      const cls = classNear(rng, ranking, Math.max(1.5, callPct), 6)
      const hero = comboOf(rng, cls)
      const pushRange = ruleRange(rule) ?? topRange(ranking, rule.pct)
      const eq = (await env.equity(hero, rangeCombos(pushRange, [hero[0], hero[1]]), [])).equity
      if (Math.abs(eq - need) < 0.02 && attempt < 40) continue
      const ruleSays = topPercentOf(ranking, cls) <= callPct
      const detail: Partial<Record<Position, Omit<SceneSeat, 'pos'>>> = { [pusher]: { action: 'All-in' } }
      PREFLOP.filter((p) => p !== pusher && PREFLOP.indexOf(p) < PREFLOP.indexOf(heroPos)).forEach((p) => (detail[p] = { folded: true }))
      return choice({
        prompt: `${pusher} geht all-in, alle bis zu dir folden. Hinter dir ${behind === 0 ? 'sitzt niemand mehr' : behind === 1 ? 'sitzt noch ein Spieler' : `sitzen noch ${behind} Spieler`}. Call oder Fold?`,
        scene: {
          seats: seats(heroPos, detail),
          hands: [{ label: `Du · ${heroPos}`, cards: [...hero] }],
          facts: [['Sein M', num(t.m, 1)], ['Seine Push-Range', rule.range ?? `Top ${num(rule.pct)} %`]],
        },
        options,
        correct: eq >= need ? 'call' : 'fold',
        explain: `Nötige Equity: 50 % + ${behind} × 5 % = ${pct(need)}. Gegen seine Push-Range hast du ${pct(eq, 1)}. Jeder Spieler hinter dir kann noch mit einer starken Hand aufwachen, deshalb reicht ein knapper Vorsprung nicht.`,
        ruleCheck: {
          rule: `Faustregel: Call-Range = Push-Range × ${pct(callRangeMultiplier(behind))} (Top ${num(callPct, 1)} %)`,
          ruleValue: ruleSays ? 'Call' : 'Fold',
          exactValue: `${pct(eq, 1)} Equity, nötig ${pct(need)}`,
          flips: ruleSays !== eq >= need,
        },
      })
    }
  },
}

const PAYOUTS: number[][] = [[50, 30, 20], [65, 35], [45, 27, 18, 10]]

const icmDrill: DrillType = {
  id: 'm6-icm',
  moduleId: 6,
  title: 'ICM-Spots: Chip-EV gegen $EV',
  goal: 'Erkennen, wann ein Call in Chips richtig und in Geld falsch ist.',
  levels: ['Chip-Anteil und $EV-Anteil vergleichen', 'Bubble: Call oder Fold nach $EV', 'Wie viel Equity brauchst du unter ICM?'],
  concepts: ['m6-icm'],
  context: 'tournament',
  sources: ['MIT L5'],
  feedbackTemplate: 'Fold. Chip-EV +X, aber $EV(Call) Y gegen $EV(Fold) Z.',
  speedTargetMs: 15_000,
  testTimeMs: 60_000,
  generate(rng, d) {
    const share = (xs: readonly number[], i: number): number => xs[i] / xs.reduce((a, b) => a + b, 0)
    if (d === 1) {
      const payouts = pick(rng, PAYOUTS)
      const n = payouts.length + (rng() < 0.5 ? 1 : 0)
      // Nur Fälle mit klarem Unterschied zwischen Chip- und Geld-Anteil.
      const spot = until(
        () => {
          const stacks = Array.from({ length: n }, () => 500 * randRange(rng, 1, 12))
          const i = rng() < 0.5 ? stacks.indexOf(Math.max(...stacks)) : stacks.indexOf(Math.min(...stacks))
          return { stacks, i, chips: share(stacks, i), money: share(icm(stacks, payouts), i) }
        },
        (x) => new Set(x.stacks).size === n && Math.abs(x.money - x.chips) >= 0.02,
      )
      const { stacks, i, chips, money } = spot
      const correct = money > chips ? 'more' : 'less'
      return choice({
        prompt: `Spieler ${i + 1} hat ${pct(chips)} aller Chips. Wie groß ist sein Anteil am Preisgeld nach ICM?`,
        scene: { seats: stackTable(stacks, i), facts: [['Stacks', stacks.map((x) => num(x)).join(' / ')], ['Preise in %', payouts.join(' / ')]] },
        options: [
          { id: 'less', label: `Kleiner als ${pct(chips)}` },
          { id: 'same', label: `Genau ${pct(chips)}` },
          { id: 'more', label: `Größer als ${pct(chips)}` },
        ],
        correct,
        explain: `Nach ICM gehören ihm ${pct(money, 1)} des Preisgelds bei ${pct(chips, 1)} der Chips. ${money < chips ? 'Große Stacks sind in Geld weniger wert als in Chips, denn der Sieger bekommt nie alles.' : 'Kleine Stacks sind in Geld mehr wert als in Chips, denn ein Platz im Geld ist auch mit wenigen Chips erreichbar.'}`,
      })
    }
    // Bubble: vier Spieler, drei Plätze bezahlt. Ein Gegner pusht, Hero kann callen.
    const s = until(
      () => {
        const stacks = Array.from({ length: 4 }, () => 500 * randRange(rng, 2, 14))
        const villain = pick(rng, [1, 2, 3])
        const dead = pick(rng, [300, 450, 600])
        const eq = randRange(rng, 44, 68) / 100
        const eff = Math.min(stacks[0], stacks[villain])
        const payouts = [50, 30, 20]
        const after = (hero: number, vill: number): number => icm(stacks.map((x, i) => (i === 0 ? hero : i === villain ? vill : x)), payouts)[0]
        const win = after(stacks[0] + eff + dead, stacks[villain] - eff)
        const lose = after(stacks[0] - eff, stacks[villain] + eff + dead)
        const fold = after(stacks[0], stacks[villain] + dead)
        const chipEv = ev(eq, eff + dead, eff)
        const dollar = eq * win + (1 - eq) * lose
        return { stacks, villain, dead, eq, eff, win, lose, fold, chipEv, dollar, needIcm: (fold - lose) / (win - lose), needChips: eff / (2 * eff + dead) }
      },
      (x) => x.chipEv > 100 && Math.abs(x.dollar - x.fold) > 0.25 && x.needIcm > x.needChips + 0.03 && x.needIcm < 0.9,
    )
    const facts: [string, string][] = [
      ['Stacks (du zuerst)', s.stacks.map((x) => num(x)).join(' / ')],
      ['Preise in %', '50 / 30 / 20'],
      ['Im Pot', num(s.dead)],
      ['Sein All-in', `Spieler ${s.villain + 1}, effektiv ${num(s.eff)}`],
    ]
    const bubble: Pick<Scene, 'seats' | 'center'> = { seats: stackTable(s.stacks, 0, { you: true, allIn: s.villain }), center: `Im Pot ${num(s.dead)}` }
    if (d === 2) {
      const correct = s.dollar > s.fold ? 'call' : 'fold'
      return choice({
        prompt: `Bubble: vier Spieler, drei Plätze bezahlt. Spieler ${s.villain + 1} geht all-in, du hast ${pct(s.eq)} Equity. Call oder Fold?`,
        scene: { ...bubble, facts: [...facts, ['Deine Equity', pct(s.eq)]] },
        options: [
          { id: 'fold', label: 'Fold', hotkey: 'f' },
          { id: 'call', label: 'Call', hotkey: 'c' },
        ],
        correct,
        explain: `In Chips ist der Call ${signed(s.chipEv, 0)} wert. In Geld: Call ${num(s.dollar, 1)} % des Preisgelds (Sieg ${num(s.win, 1)}, Niederlage ${num(s.lose, 1)}), Fold ${num(s.fold, 1)} %. ${correct === 'fold' ? 'Der Verlust wiegt schwerer als der Gewinn: Fold.' : 'Dein Vorsprung ist groß genug, um das ICM-Risiko zu tragen: Call.'}`,
        ruleCheck: {
          rule: 'Chip-EV',
          ruleValue: `${signed(s.chipEv, 0)} Chips → Call`,
          exactValue: `$EV Call ${num(s.dollar, 1)} % gegen Fold ${num(s.fold, 1)} %`,
          flips: correct === 'fold',
          note: `Nötige Equity: nach Pot Odds ${pct(s.needChips, 1)}, nach ICM ${pct(s.needIcm, 1)}.`,
        },
      })
    }
    const answer = Math.round(s.needIcm * 100)
    const wrong = sample(rng, [Math.round(s.needChips * 100), 50, answer + 8, answer - 7, answer + 15].filter((x) => Math.abs(x - answer) >= 4 && x > 20 && x < 95), 3)
    const values = [...new Set([answer, ...wrong])].sort((a, b) => a - b)
    return choice({
      prompt: `Bubble: vier Spieler, drei Plätze bezahlt. Spieler ${s.villain + 1} geht all-in. Wie viel Equity brauchst du mindestens für einen Call nach $EV?`,
      scene: { ...bubble, facts },
      options: values.map((v) => ({ id: String(v), label: `${v} %` })),
      correct: String(answer),
      explain: `$EV bei Sieg ${num(s.win, 1)} %, bei Niederlage ${num(s.lose, 1)} %, bei Fold ${num(s.fold, 1)} % des Preisgelds. Break-even: (${num(s.fold, 1)} − ${num(s.lose, 1)}) / (${num(s.win, 1)} − ${num(s.lose, 1)}) = ${pct(s.needIcm, 1)}. Nach Pot Odds wären es nur ${pct(s.needChips, 1)}.`,
    })
  },
}

export const drills: DrillType[] = [mDrill, pushfold, bbcall, icmDrill]
export const tools: NonNullable<ModuleDef['tools']> = [
  { title: 'M-Rechner', description: 'Stack, Blinds und Antes eingeben: M, Zone und Spielweise ablesen.', route: '/rechner/m' },
  { title: 'ICM-Rechner', description: 'Stacks und Preisstruktur eingeben: $EV jedes Spielers nach Malmuth-Harville.', route: '/rechner/icm' },
]
