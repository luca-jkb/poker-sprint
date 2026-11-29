import { type HandCategory, type Texture, type TextureClass, drawOuts, flopTexture, handStrength, monsterShare } from '../../engine/analysis'
import type { Position } from '../../engine/betting'
import { type Card, type Combo, RANK_CHARS, deckWithout, makeCard, parseCards } from '../../engine/cards'
import { type OpenPosition, RFI_CHART, spotRanges } from '../../engine/charts'
import { rangeVsRange } from '../../engine/equity'
import { parseRange, rangeCombos } from '../../engine/ranges'
import { type Rng, pick, randRange, sample } from '../../engine/rng'
import { choice } from '../build'
import { usd, pct } from '../format'
import { AT, PREFLOP, deal, pretty, seats, until } from '../gen'
import type { Concept, DrillType, Lesson, ModuleDef, Scene, SceneSeat, SourceTag } from '../types'

/** Modul 4, Flop-Spiel [Coach, Cash-Kontext]. Alle Bewertungen sind vereinfachte Heuristiken, kein Solver. */
export const concepts: Concept[] = [
  { id: 'm4-textur', moduleId: 4, title: 'Board-Texturen' },
  { id: 'm4-range', moduleId: 4, title: 'Range- und Nut-Vorteil' },
  { id: 'm4-kategorie', moduleId: 4, title: 'Hand-Kategorien' },
  { id: 'm4-cbet', moduleId: 4, title: 'C-Bet-Strategie' },
  { id: 'm4-exploit', moduleId: 4, title: 'C-Bets anpassen (Exploit)' },
]

// ---------- Gemeinsame Bausteine ----------

const CLASS_LABEL: Record<TextureClass, string> = { dry: 'Trocken', medium: 'Mittel', wet: 'Nass' }
const SUITS_TEXT: Record<Texture['suits'], string> = {
  rainbow: 'Drei verschiedene Farben: kein Flush Draw möglich',
  'two-tone': 'Zwei Karten einer Farbe: Flush Draws sind möglich',
  monotone: 'Drei Karten einer Farbe: fertige Flushes und viele Flush Draws',
}

function textureText(t: Texture): string {
  const straight =
    t.straightDensity > 0.03
      ? 'die Karten liegen eng genug für Straights und viele Open-Ender'
      : t.straightDensity > 0
        ? 'nur wenige Hände haben einen Open-Ender'
        : 'kein Open-Ender möglich'
  return `${pct(t.density, 1)} aller Starthände halten hier einen starken Draw oder schon Straight/Flush. ${SUITS_TEXT[t.suits]}; ${straight}${t.paired ? '; das Paar auf dem Board macht Treffer seltener' : ''}.`
}

interface Matchup {
  raiser: OpenPosition
  caller: Position
  open: Combo[]
  call: Combo[]
}
const matchups = new Map<string, Matchup>()
function matchup(raiser: OpenPosition, caller: Position): Matchup {
  const key = `${raiser}-${caller}`
  let m = matchups.get(key)
  if (!m) {
    m = {
      raiser,
      caller,
      open: rangeCombos(parseRange(RFI_CHART[raiser])),
      call: rangeCombos(spotRanges({ kind: 'vsOpen', hero: caller, opener: raiser }).call),
    }
    matchups.set(key, m)
  }
  return m
}
const liveOn = (combos: readonly Combo[], board: readonly Card[]): Combo[] => combos.filter(([a, b]) => !board.includes(a) && !board.includes(b))

/** Flop in drei Farben mit Ass, König oder Dame als höchster Karte: Kandidat für „trocken“. */
function highRainbowFlop(rng: Rng): Card[] {
  const top = pick(rng, [12, 12, 11, 11, 10])
  const [a, b] = sample(rng, Array.from({ length: top }, (_, i) => i), 2)
  const suits = sample(rng, [0, 1, 2, 3], 3)
  return [makeCard(top, suits[0]), makeCard(a, suits[1]), makeCard(b, suits[2])]
}

/** Flop mit niedrigen und mittleren Karten (höchstens Zehn). */
function lowFlop(rng: Rng): Card[] {
  return until(
    () => deal(rng, 3),
    (f) => f.every((c) => c >> 2 <= 8),
  )
}

function postflopScene(m: Matchup, heroIsRaiser: boolean, flop: Card[], hero?: readonly Card[], facts?: [string, string][]): Scene {
  const detail: Partial<Record<Position, Omit<SceneSeat, 'pos'>>> = {}
  for (const p of PREFLOP) if (p !== m.raiser && p !== m.caller) detail[p] = { folded: true }
  detail[m.raiser] = { action: 'Raise 2,50 $' }
  detail[m.caller] = { action: 'Call' }
  return {
    seats: seats(heroIsRaiser ? m.raiser : m.caller, detail),
    hands: hero ? [{ label: `Du · ${heroIsRaiser ? m.raiser : m.caller}`, cards: [...hero] }] : undefined,
    board: flop,
    facts,
  }
}

/** Pot am Flop nach Open auf 2,50 $ und einem Call (Blinds 0,50 $/1 $). */
const flopPot = (caller: Position): number => (caller === 'BB' ? 5.5 : 6.5)

const CATEGORY_LABEL: Record<HandCategory, string> = { monster: 'Monster', strong: 'Stark', medium: 'Medium', draw: 'Draw', air: 'Air' }
const CATEGORY_TEXT: Record<HandCategory, string> = {
  monster: 'Monster: Two Pair mit beiden Karten, Set, Trips, Straight oder besser. Du willst einen großen Pot.',
  strong: 'Stark: Overpair oder Top Pair mit gutem Kicker (Dame oder höher). Value über mehrere Straßen.',
  medium: 'Medium: ein schwächeres Paar. Showdown-Wert, aber nichts für einen großen Pot.',
  draw: 'Draw: kein Paar, aber mindestens 8 Outs auf Straight oder Flush.',
  air: 'Air: kein Paar und kein starker Draw.',
}
const CATEGORY_OPTIONS = (['monster', 'strong', 'medium', 'draw', 'air'] as const).map((id) => ({ id, label: CATEGORY_LABEL[id] }))

// ---------- Rechenbeispiele für die Lektionen (zur Laufzeit ausgezählt) ----------

const DRY = flopTexture(parseCards('Ks 7d 2c'))
const TWO_TONE = flopTexture(parseCards('Ks 7s 2d'))
const WET = flopTexture(parseCards('9s 8s 7d'))
const UTG_BB = matchup('UTG', 'BB')
const HIGH_EQ = rangeVsRange(UTG_BB.open, UTG_BB.call, parseCards('Ad Kc 5s'), { iterations: 40_000, seed: 4 }).equity
const LOW_EQ = rangeVsRange(UTG_BB.open, UTG_BB.call, parseCards('8c 4d 2s'), { iterations: 40_000, seed: 4 }).equity
const LOW_BOARD = parseCards('8c 4d 2s')
const HIGH_BOARD = parseCards('Ad Kc 5s')
const LOW_NUTS = [monsterShare(liveOn(UTG_BB.open, LOW_BOARD), LOW_BOARD), monsterShare(liveOn(UTG_BB.call, LOW_BOARD), LOW_BOARD)]

export const lessons: Lesson[] = [
  {
    id: 'm4-textur',
    moduleId: 4,
    title: 'Board-Texturen',
    minutes: 5,
    cards: [
      {
        kind: 'concept',
        title: 'Trocken oder nass?',
        question: {
          prompt: 'Auf welchem Flop sind mehr Draws möglich?',
          options: ['9♠ 8♠ 7♦', 'K♠ 7♦ 2♣', 'Auf beiden gleich viele'],
          correct: 0,
          scene: { groups: [{ label: '9♠ 8♠ 7♦', cards: parseCards('9s 8s 7d') }, { label: 'K♠ 7♦ 2♣', cards: parseCards('Ks 7d 2c') }] },
        },
        body: [
          'Die **Textur** beschreibt, wie viele Draws und fertige starke Hände ein Board zulässt. Ein **trockenes** Board lässt kaum Draws zu, ein **nasses** viele.',
          `Diese App zählt das aus: Wie viele der 1.176 möglichen Starthände halten einen starken Draw (8 oder mehr Outs) oder schon Straight oder Flush? Auf K♠ 7♦ 2♣ sind es ${pct(DRY.density, 1)}, auf K♠ 7♠ 2♦ ${pct(TWO_TONE.density, 1)}, auf 9♠ 8♠ 7♦ ${pct(WET.density, 1)}.`,
          'Je nasser das Board, desto öfter ändert die nächste Karte, wer vorn liegt.',
        ],
        scene: { hands: [{ label: 'Trocken', cards: parseCards('Ks 7d 2c') }, { label: 'Nass', cards: parseCards('9s 8s 7d') }] },
        rule: 'Trocken = kaum Draws, die beste Hand bleibt meist vorn. Nass = viele Draws, vieles kann sich drehen.',
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Zwei Fragen an jeden Flop',
        question: {
          prompt: 'Woran erkennst du am schnellsten, ob Flush Draws möglich sind?',
          options: ['An den Farben: zwei oder drei Karten derselben Farbe', 'An der höchsten Karte', 'Daran, ob ein Paar liegt'],
          correct: 0,
        },
        body: [
          '**Farben:** drei verschiedene (Rainbow): kein Flush Draw. Zwei gleiche (Two-Tone): Flush Draws. Drei gleiche (monoton): fertige Flushes.',
          '**Verbundenheit:** Liegen die Karten eng beieinander wie 9-8-7, sind Straights und Open-Ender überall. Liegen sie weit auseinander wie K-7-2, gibt es keine.',
          'Ein Paar auf dem Board macht es trockener: Es gibt weniger verschiedene Ränge, die jemand treffen kann.',
        ],
        rule: 'Erst die Farben prüfen, dann die Abstände der Karten.',
        sources: ['Coach'],
      },
    ],
  },
  {
    id: 'm4-range',
    moduleId: 4,
    title: 'Range- und Nut-Vorteil',
    minutes: 5,
    cards: [
      {
        kind: 'concept',
        title: 'Wessen Range trifft das Board?',
        question: {
          prompt: 'UTG öffnet, der BB callt. Auf welchem Flop liegt die Range des Raisers klarer vorn?',
          options: ['A♦ K♣ 5♠', '8♣ 4♦ 2♠', 'Auf beiden gleich'],
          correct: 0,
          scene: { groups: [{ label: 'A♦ K♣ 5♠', cards: HIGH_BOARD }, { label: '8♣ 4♦ 2♠', cards: LOW_BOARD }] },
        },
        body: [
          'Nicht deine Hand allein entscheidet, sondern wie die **gesamten Ranges** zueinander stehen. Wer im Schnitt mehr Equity hat, hat den **Range-Vorteil**.',
          `Beispiel UTG gegen BB: Auf A♦ K♣ 5♠ hat die Open-Range ${pct(HIGH_EQ)} Equity. Sie enthält AK, AQ und die hohen Paare, während der Caller seine stärksten Hände preflop ge-3-bettet hätte. Auf 8♣ 4♦ 2♠ sind es nur ${pct(LOW_EQ)}: Die vielen hohen Karten des Raisers verfehlen, die Paare des Callers nicht.`,
        ],
        rule: 'Hohe Boards treffen den Preflop-Raiser, niedrige Boards den Caller.',
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Nut-Vorteil',
        question: {
          prompt: 'Flop 8♣ 4♦ 2♠, UTG gegen BB. Wer hat mehr Sets in seiner Range?',
          options: ['Der Caller: Er hält 22 und 44, der UTG-Raiser öffnet erst ab 55', 'Der Raiser: Er hat immer die stärkere Range', 'Beide gleich viele'],
          correct: 0,
          scene: { board: LOW_BOARD },
        },
        body: [
          `**Nut-Vorteil** hat, wer mehr sehr starke Hände halten kann. Auf 8♣ 4♦ 2♠ sind ${pct(LOW_NUTS[1], 1)} der Caller-Range ein Monster, beim Raiser nur ${pct(LOW_NUTS[0], 1)}.`,
          'Range-Vorteil sagt, wie oft du betten kannst. Nut-Vorteil sagt, wie groß: Wer die Nuts öfter hat, darf groß setzen, der andere muss vorsichtig sein.',
        ],
        rule: 'Range-Vorteil bestimmt die Häufigkeit, Nut-Vorteil die Größe deiner Bets.',
        sources: ['Coach'],
      },
    ],
  },
  {
    id: 'm4-kategorie',
    moduleId: 4,
    title: 'Was will meine Hand?',
    minutes: 5,
    cards: [
      {
        kind: 'concept',
        title: 'Fünf Kategorien',
        question: {
          prompt: 'Du hältst A♣ 7♦ auf K♠ 7♠ 2♦. In welche Kategorie gehört die Hand?',
          options: ['Medium', 'Stark', 'Monster', 'Air'],
          correct: 0,
          scene: { hands: [{ label: 'Du', cards: parseCards('Ac 7d') }], board: parseCards('Ks 7s 2d') },
        },
        body: [
          `**${CATEGORY_TEXT.monster}**`,
          `**${CATEGORY_TEXT.strong}**`,
          `**${CATEGORY_TEXT.medium}**`,
          `**${CATEGORY_TEXT.draw}**`,
          `**${CATEGORY_TEXT.air}**`,
        ],
        rule: 'Erst die Kategorie bestimmen, dann entscheiden: Monster, stark, Medium, Draw oder Air.',
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Value, Bluff oder Check',
        question: {
          prompt: 'Welche Kategorie checkt am liebsten?',
          options: ['Medium: Sie will günstig zum Showdown', 'Monster, um Stärke zu verstecken', 'Draws: Sie haben ja noch nichts'],
          correct: 0,
        },
        body: [
          '**Monster und starke Hände** setzen für Value: Schlechtere Hände sollen zahlen.',
          '**Medium-Hände** haben Showdown-Wert, aber eine Bet vertreibt alles Schlechtere und wird nur von Besserem gecallt. Sie checken und fangen Bluffs.',
          '**Draws** setzen als Semi-Bluff, **Air** blufft nur auf Boards, die der eigenen Range gut stehen, oder gibt auf.',
        ],
        rule: 'Value-Hände betten, Medium-Hände checken, Draws semi-bluffen, Air blufft selektiv.',
        sources: ['Coach'],
      },
    ],
  },
  {
    id: 'm4-cbet',
    moduleId: 4,
    title: 'Die C-Bet',
    minutes: 7,
    cards: [
      {
        kind: 'concept',
        title: 'Klein und häufig',
        question: {
          prompt: 'Du hast UTG geöffnet, der BB callt. Flop A♦ K♣ 5♠, er checkt. Was ist der Standard?',
          options: ['Mit fast allen Händen klein betten (33 % Pot)', 'Nur mit Treffern groß betten', 'Immer checken'],
          correct: 0,
          scene: { board: HIGH_BOARD },
        },
        body: [
          'Auf trockenen Boards, auf denen deine Range vorn liegt, kannst du mit fast allem betten: Value, Draws und Air. Der Gegner hat selten etwas und muss viele Hände aufgeben.',
          'Dafür reicht eine kleine Bet. **33 % Pot** muss nur in einem Viertel der Fälle klappen, um als Bluff break-even zu sein, und deine starken Hände bekommen trotzdem Value.',
        ],
        rule: 'Trockenes Board mit Range-Vorteil: klein und häufig, 33 % Pot mit der ganzen Range.',
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Seltener und größer',
        question: {
          prompt: 'Du hast UTG geöffnet, der BB callt. Flop 8♠ 7♠ 6♦. Was passt am besten?',
          options: ['Starke Hände und gute Draws groß betten, den Rest checken', 'Mit allem klein betten', 'Mit allem groß betten'],
          correct: 0,
          scene: { board: parseCards('8s 7s 6d') },
        },
        body: [
          'Nasse Boards, die den Caller treffen, drehen die Lage um: Er hat die Sets, Two Pairs und Straights, du viele verfehlte hohe Karten.',
          'Hier bettest du **seltener, dafür größer (75 % Pot)**: mit starken Händen für Value und zum Schutz und mit guten Draws als Semi-Bluff. Medium-Hände und Air checken.',
        ],
        rule: 'Nasses Board, das den Caller trifft: seltener und größer, 75 % Pot mit Value und Draws.',
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Warum nicht immer zwei Drittel Pot?',
        question: {
          prompt: 'Wie oft muss eine C-Bet von zwei Dritteln Pot als reiner Bluff durchgehen?',
          options: ['In etwa 40 % der Fälle', 'In etwa 25 % der Fälle', 'In etwa 60 % der Fälle'],
          correct: 0,
        },
        body: [
          'Der MIT-Kurs empfiehlt eine Standardgröße; diese App unterscheidet nach Board. Beides hat seinen Grund.',
        ],
        contrast: {
          mit: 'C-Bet rund 2/3 Pot, sinnvoll bei M > 10. Sie muss in etwa 40 % der Fälle durchgehen. Gegen Draws ebenfalls rund 2/3 Pot.',
          mitSource: 'MIT L5',
          coach: 'Auf trockenen Boards mit Range-Vorteil 33 % Pot mit der ganzen Range; auf nassen Boards, die den Caller treffen, 75 % Pot mit einer engeren Range.',
          context:
            'Die MIT-Vorlesung beschreibt Live-Turniere im Jahr 2015: eine einfache, robuste Einheitsgröße gegen Gegner, die auf Bet-Größen kaum reagieren. Im modernen Cash-Spiel mit tiefen Stacks (hier 100 $) passt man die Größe an Board und Range an: klein, wo man oft bettet, groß, wo man selten bettet.',
        },
        rule: 'Eine Größe für alles ist robust; nach Board zu unterscheiden holt mehr heraus.',
        sources: ['MIT L5', 'Coach'],
      },
      {
        kind: 'concept',
        title: 'Semi-Bluff und Position',
        question: {
          prompt: 'Du hast Position, dein Gegner checkt, du hältst einen Flush Draw. Was spricht für einen Check?',
          options: ['Du siehst die nächste Karte umsonst', 'Draws darf man nie betten', 'Ein Check zeigt Stärke'],
          correct: 0,
        },
        body: [
          '**In Position** hast du die Wahl: betten und sofort gewinnen können oder checken und die Free Card nehmen. Wer hier automatisch bettet, riskiert Chips für eine Karte, die er gratis bekäme.',
          '**Out of Position** fehlt diese Option: Checkst du, bettet oft der Gegner, und du zahlst für die Karte. Deshalb betten starke Draws ohne Position häufiger selbst.',
        ],
        rule: 'In Position darf ein Draw auch die Free Card nehmen; out of position bettet er öfter selbst.',
        sources: ['Coach', 'MIT L3'],
      },
    ],
  },
  {
    id: 'm4-erklaeren',
    moduleId: 4,
    title: 'Erklär’s: der Flop',
    minutes: 2,
    cards: [
      {
        kind: 'teachback',
        title: 'Vom Board zur C-Bet',
        task: 'Erkläre in 60 Sekunden, wie du am Flop als Preflop-Raiser entscheidest, ob und wie groß du bettest.',
        checklist: [
          'Textur: trocken oder nass, je nach Farben und Abständen der Karten',
          'Range-Vorteil: hohe Boards für den Raiser, niedrige für den Caller',
          'Trocken mit Range-Vorteil: 33 % Pot mit der ganzen Range',
          'Nass und gut für den Caller: 75 % Pot mit Value und Draws, sonst Check',
          'Eigene Hand einordnen: Monster, stark, Medium, Draw, Air',
          'In Position kann ein Draw die Free Card nehmen',
        ],
        sources: ['Coach'],
      },
    ],
  },
]

// ---------- Drills ----------

/** Wie klar muss ein Flop in seiner Klasse liegen? Stufe 1 verlangt eindeutige Fälle. */
function clearTexture(t: Texture, d: number): boolean {
  if (t.cls === 'dry') return t.density < (d === 1 ? 0.012 : 0.023)
  if (t.cls === 'wet') return t.density > (d === 1 ? 0.2 : 0.175)
  return d === 1 ? t.density > 0.045 && t.density < 0.11 : t.density > 0.04 && t.density < 0.125
}

function flopOfClass(rng: Rng, want: TextureClass, d: number): { flop: Card[]; t: Texture } {
  return until(
    () => {
      // Nasse Flops sind selten: gezielt monotone oder eng verbundene Kandidaten ziehen.
      let flop = deal(rng, 3)
      if (want === 'wet' && rng() < 0.8) {
        if (rng() < 0.4) {
          const suit = randRange(rng, 0, 3)
          flop = sample(rng, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 3).map((r) => makeCard(r, suit))
        } else {
          const low = randRange(rng, 1, 8)
          flop = sample(rng, [low, low + 1, low + 2, low + 3], 3).map((r) => makeCard(r, randRange(rng, 0, 3)))
        }
      }
      if (want === 'dry' && rng() < 0.6) flop = highRainbowFlop(rng)
      return { flop, t: flopTexture(flop) }
    },
    (x) => new Set(x.flop).size === 3 && x.t.cls === want && clearTexture(x.t, d),
  )
}

/** Beispielhand mit starkem Straight Draw bzw. Flush Draw auf diesem Flop (für die Erklärung). */
function exampleDraw(flop: readonly Card[], kind: 'straight' | 'flush'): string {
  const live = deckWithout(flop)
  for (let i = live.length - 1; i > 0; i--) {
    for (let j = i - 1; j >= 0; j--) {
      const d = drawOuts([live[i], live[j]], flop)
      if (kind === 'straight' ? d.straight.length >= 8 && d.flush.length === 0 : d.flush.length >= 9 && d.straight.length === 0) {
        return pretty([live[i], live[j]], true)
      }
    }
  }
  return ''
}

const textur: DrillType = {
  id: 'm4-textur',
  moduleId: 4,
  title: 'Textur-Klassifizierer',
  goal: 'Jeden Flop in Sekunden als trocken, mittel oder nass einordnen.',
  levels: ['Eindeutige Flops', 'Alle klaren Fälle, auch gepaarte Boards', 'Dazu: Welche Draws sind möglich?'],
  concepts: ['m4-textur'],
  context: 'cash',
  sources: ['Coach'],
  feedbackTemplate: 'Nass. X % aller Starthände halten hier einen starken Draw oder schon Straight/Flush.',
  speedTargetMs: 4000,
  testTimeMs: 20_000,
  generate(rng, d) {
    const { flop, t } = flopOfClass(rng, pick(rng, ['dry', 'medium', 'wet'] as const), d)
    if (d === 3 && rng() < 0.5) {
      const flushOk = t.suits !== 'rainbow'
      const straightOk = t.straightDensity > 0
      const correct = flushOk && straightOk ? 'both' : flushOk ? 'flush' : straightOk ? 'straight' : 'none'
      const examples = [
        flushOk ? `Flush Draw z. B. mit ${exampleDraw(flop, 'flush')}` : 'kein Flush Draw (drei Farben)',
        straightOk ? `Open-Ender z. B. mit ${exampleDraw(flop, 'straight')}` : 'kein Open-Ender (Karten zu weit auseinander)',
      ]
      return choice({
        prompt: 'Welche starken Draws (8 oder mehr Outs) sind auf diesem Flop möglich?',
        scene: { board: flop },
        options: [
          { id: 'none', label: 'Keine' },
          { id: 'flush', label: 'Nur Flush Draws' },
          { id: 'straight', label: 'Nur Straight Draws' },
          { id: 'both', label: 'Flush Draws und Straight Draws' },
        ],
        correct,
        explain: `${examples.join('; ')}. Insgesamt halten ${pct(t.density, 1)} aller Starthände einen starken Draw oder schon Straight/Flush.`,
      })
    }
    return choice({
      prompt: 'Wie nass ist dieser Flop?',
      scene: { board: flop },
      options: (['dry', 'medium', 'wet'] as const).map((id) => ({ id, label: CLASS_LABEL[id] })),
      correct: t.cls,
      explain: textureText(t),
    })
  },
}

const MATCHUPS: [OpenPosition, Position][] = [['UTG', 'BB'], ['HJ', 'BB'], ['CO', 'BB'], ['UTG', 'BTN'], ['HJ', 'BTN'], ['CO', 'BTN']]

function advantageReason(flop: readonly Card[], winner: 'raiser' | 'caller' | 'even'): string {
  if (winner === 'raiser') return 'Hohe Karten treffen die Open-Range: Sie enthält AK, AQ und die hohen Paare, der Caller hätte seine stärksten Hände preflop ge-3-bettet.'
  if (winner === 'caller') return 'Dieses Board trifft den Caller: Seine Range steckt voller kleiner und mittlerer Paare und suited Connectors, während viele hohe Karten des Raisers verfehlen.'
  return `Mit ${RANK_CHARS[Math.max(...flop.map((c) => c >> 2))]} als höchster Karte treffen beide Ranges ähnlich gut.`
}

const range: DrillType = {
  id: 'm4-range',
  moduleId: 4,
  title: 'Range-Vorteil-Quiz',
  goal: 'Erkennen, wessen Range ein Flop besser trifft und wer die Nuts öfter hat.',
  levels: ['Klare Fälle: Raiser oder Caller', 'Dazu ausgeglichene Flops', 'Nut-Vorteil: Wer hat mehr Monster?'],
  concepts: ['m4-range'],
  context: 'cash',
  sources: ['Coach'],
  feedbackTemplate: 'Preflop-Raiser. UTG hat auf diesem Flop X % Equity gegen die Range des Callers.',
  speedTargetMs: 8000,
  testTimeMs: 40_000,
  async generate(rng, d, env) {
    const want = pick(rng, d === 2 ? (['raiser', 'caller', 'even'] as const) : (['raiser', 'caller'] as const))
    for (let attempt = 0; ; attempt++) {
      const [raiser, caller] = pick(rng, MATCHUPS)
      const m = matchup(raiser, caller)
      const flop = want === 'raiser' ? highRainbowFlop(rng) : want === 'caller' ? lowFlop(rng) : deal(rng, 3)
      const scene = postflopScene(m, true, flop)
      const options = [
        { id: 'raiser', label: `Preflop-Raiser (${raiser})` },
        { id: 'caller', label: `Caller (${caller})` },
      ]
      const nuts = [monsterShare(liveOn(m.open, flop), flop), monsterShare(liveOn(m.call, flop), flop)]
      const nutsText = `Monster-Anteil: ${raiser} ${pct(nuts[0], 1)}, ${caller} ${pct(nuts[1], 1)}.`
      if (d === 3) {
        if (Math.abs(nuts[0] - nuts[1]) < 0.03 && attempt < 80) continue
        const winner = nuts[0] > nuts[1] ? 'raiser' : 'caller'
        return choice({
          prompt: `${raiser} öffnet, ${caller} callt. Wer hat auf diesem Flop den Nut-Vorteil, also mehr Monster in seiner Range?`,
          scene,
          options,
          correct: winner,
          explain: `${nutsText} ${
            winner === 'caller'
              ? 'Der Caller hält die kleinen und mittleren Paare und damit die Sets auf diesem Board.'
              : 'Die hohen Paare und die starken Asse gibt es vor allem beim Raiser, der Caller hätte sie preflop ge-3-bettet.'
          } Monster heißt hier: Two Pair mit beiden Karten, Set, Trips, Straight oder besser.`,
        })
      }
      const eq = (await env.rangeEquity(m.open, m.call, flop, { iterations: 30_000, seed: randRange(rng, 1, 1_000_000) })).equity
      const got = eq >= 0.55 ? 'raiser' : eq <= 0.47 ? 'caller' : eq >= 0.495 && eq <= 0.515 ? 'even' : null
      if (got !== want && attempt < 300) continue
      const winner = got ?? (eq > 0.5 ? 'raiser' : 'caller')
      return choice({
        prompt: `${raiser} öffnet, ${caller} callt. Wessen Range liegt auf diesem Flop vorn?`,
        scene,
        options: d === 2 ? [...options, { id: 'even', label: 'Etwa ausgeglichen' }] : options,
        correct: winner,
        explain: `${raiser} hat auf diesem Flop ${pct(eq)} Equity gegen die Range des Callers. ${advantageReason(flop, winner)} ${nutsText}`,
      })
    }
  },
}

type Sizing = 'small' | 'big' | 'check'

function sizingOptions(pot: number): { id: Sizing; label: string }[] {
  return [
    { id: 'small', label: `C-Bet 33 % (${usd(Math.round(pot * 0.33 * 10) / 10)})` },
    { id: 'big', label: `C-Bet 75 % (${usd(Math.round(pot * 0.75 * 10) / 10)})` },
    { id: 'check', label: 'Check' },
  ]
}

/** Eine Hand der gewünschten Kategorie aus der Range, ohne Mischfälle wie „Paar plus starker Draw“. */
function handOfCategory(rng: Rng, combos: readonly Combo[], flop: readonly Card[], wanted: readonly HandCategory[]): { hole: Combo; category: HandCategory; label: string } | null {
  const byCategory = new Map<HandCategory, { hole: Combo; label: string }[]>()
  for (const hole of liveOn(combos, flop)) {
    const s = handStrength(hole, flop)
    if ((s.category === 'medium' || s.category === 'strong') && s.outs >= 8) continue
    if (!byCategory.has(s.category)) byCategory.set(s.category, [])
    byCategory.get(s.category)!.push({ hole, label: s.label })
  }
  const present = wanted.filter((c) => byCategory.has(c))
  if (present.length === 0) return null
  const category = pick(rng, present)
  return { category, ...pick(rng, byCategory.get(category)!) }
}

const ALL_CATEGORIES: HandCategory[] = ['monster', 'strong', 'medium', 'draw', 'air']

const cbet: DrillType = {
  id: 'm4-cbet',
  moduleId: 4,
  title: 'C-Bet-Trainer',
  goal: 'Als Preflop-Raiser am Flop zwischen kleiner C-Bet, großer C-Bet und Check wählen.',
  levels: ['In Position gegen den BB, klare Boards', 'Auch out of position gegen den BTN', 'Alle Hand-Kategorien, auch Draws mit und ohne Position'],
  concepts: ['m4-cbet'],
  context: 'cash',
  sources: ['Coach'],
  feedbackTemplate: 'C-Bet 33 %. Trockenes Board, deine Range liegt vorn (X % Equity): klein und häufig.',
  speedTargetMs: 8000,
  testTimeMs: 40_000,
  async generate(rng, d, env) {
    const wantA = rng() < 0.5
    for (let attempt = 0; ; attempt++) {
      const raiser = pick(rng, ['UTG', 'HJ'] as const)
      const caller: Position = d === 1 || rng() < 0.5 ? 'BB' : 'BTN'
      const m = matchup(raiser, caller)
      const flop = wantA ? highRainbowFlop(rng) : deal(rng, 3)
      const t = flopTexture(flop)
      if (wantA && t.cls !== 'dry') continue
      const eq = (await env.rangeEquity(m.open, m.call, flop, { iterations: 30_000, seed: randRange(rng, 1, 1_000_000) })).equity
      const regime = t.cls === 'dry' && eq >= 0.53 ? 'A' : t.cls === 'wet' || eq <= 0.48 ? 'B' : null
      if (regime !== (wantA ? 'A' : 'B') && attempt < 120) continue
      const hand = handOfCategory(rng, m.open, flop, d === 3 ? ALL_CATEGORIES : (['monster', 'strong', 'medium', 'air'] as const))
      if (!hand) continue
      const ip = caller === 'BB'
      const pot = flopPot(caller)
      let correct: Sizing
      let acceptable: Sizing[]
      let why: string
      let sources: SourceTag[] = ['Coach']
      if (regime === 'A' || (regime === null && wantA)) {
        correct = 'small'
        acceptable = hand.category === 'medium' || hand.category === 'air' ? ['check'] : ['big']
        why = `Trockenes Board, auf dem deine Range vorn liegt (${pct(eq)} Equity): klein und häufig, 33 % Pot mit der ganzen Range, auch mit ${hand.label}. Der MIT-Kurs nennt für Live-Turniere 2/3 Pot als Einheitsgröße; im Cash-Spiel reicht hier ein Drittel.`
        sources = ['Coach', 'MIT L5']
      } else {
        const board = t.cls === 'wet' ? `Nasses Board (${pct(t.density)} aller Hände mit starkem Draw oder besser)` : `Dieses Board trifft den Caller (du hast nur ${pct(eq)} Equity)`
        if (hand.category === 'monster' || hand.category === 'strong') {
          correct = 'big'
          acceptable = ['small']
          why = `${board}: seltener, dafür größer. ${hand.label} bettet 75 % Pot: für Value und damit Draws teuer bezahlen.`
        } else if (hand.category === 'draw') {
          correct = 'big'
          acceptable = ip ? ['check', 'small'] : ['small']
          why = `${board}: seltener, dafür größer. ${hand.label} bettet groß als Semi-Bluff: Fold Equity jetzt, Outs für später.${ip ? ' In Position ist auch ein Check vertretbar, die Free Card kostet nichts.' : ' Ohne Position bekommst du die nächste Karte selten umsonst.'}`
          if (ip) sources = ['Coach', 'MIT L3']
        } else if (hand.category === 'medium') {
          correct = 'check'
          acceptable = ['small']
          why = `${board}: Hier bettest du nur starke Hände und gute Draws. ${hand.label} hat Showdown-Wert, will aber keinen großen Pot: Check.`
        } else {
          correct = 'check'
          acceptable = []
          why = `${board}: Ohne Treffer und ohne starken Draw gibst du hier auf. Ein Bluff trifft zu oft auf eine Hand, die nicht foldet.`
        }
      }
      return choice({
        prompt: ip
          ? `Du hast ${AT[raiser]} geöffnet, der BB callt. Am Flop checkt er zu dir. Was machst du?`
          : `Du hast ${AT[raiser]} geöffnet, der BTN callt. Am Flop bist du zuerst dran. Was machst du?`,
        scene: postflopScene(m, true, flop, hand.hole, [['Pot', usd(pot)], ['Deine Hand', hand.label]]),
        options: sizingOptions(pot),
        correct,
        acceptable,
        explain: `${why} Vereinfachte Heuristik, kein Solver.`,
        sources,
      })
    }
  },
}

const kategorie: DrillType = {
  id: 'm4-kategorie',
  moduleId: 4,
  title: 'Hand-Kategorie',
  goal: 'Die eigene Hand sofort einordnen: Monster, stark, Medium, Draw oder Air.',
  levels: ['Flop ohne Paar auf dem Board, klare Fälle', 'Auch gepaarte Boards, Kicker-Fragen und Gutshots', 'Turn: vier Karten auf dem Board'],
  concepts: ['m4-kategorie'],
  context: 'cash',
  sources: ['Coach'],
  feedbackTemplate: 'Stark. Top Pair, guter Kicker. Stark: Overpair oder Top Pair mit gutem Kicker.',
  speedTargetMs: 5000,
  testTimeMs: 25_000,
  generate(rng, d) {
    const want = pick(rng, ALL_CATEGORIES)
    const size = d === 3 ? 4 : 3
    const s = until(
      () => {
        const cards = deal(rng, 2 + size)
        const hole = cards.slice(0, 2)
        const board = cards.slice(2)
        return { hole, board, hs: handStrength(hole, board) }
      },
      (x) => {
        if (x.hs.category !== want) return false
        // Mischfälle (Paar plus starker Draw) bleiben draußen.
        if ((want === 'medium' || want === 'strong') && x.hs.outs >= 8) return false
        if (d === 1) return new Set(x.board.map((c) => c >> 2)).size === 3 && (want !== 'air' || x.hs.outs < 4)
        return true
      },
    )
    return choice({
      prompt: `${d === 3 ? 'Turn' : 'Flop'}: In welche Kategorie gehört deine Hand?`,
      scene: { hands: [{ label: 'Du', cards: s.hole }], board: s.board },
      options: CATEGORY_OPTIONS,
      correct: want,
      explain: `${s.hs.label}${s.hs.category === 'draw' ? ` (${s.hs.outs} Outs)` : ''}. ${CATEGORY_TEXT[want]}`,
    })
  },
}

type Read = 'fold' | 'call'

const exploit: DrillType = {
  id: 'm4-exploit',
  moduleId: 4,
  title: 'Exploit-C-Bet',
  goal: 'Die C-Bet an den Gegner anpassen: gegen Folder mehr bluffen, gegen Caller mehr Value.',
  levels: ['Air und starke Hände', 'Dazu Medium-Hände (Thin Value)', 'Alles gemischt, auf verschiedenen Boards'],
  concepts: ['m4-exploit', 'm4-cbet'],
  context: 'cash',
  sources: ['MIT L8', 'Coach'],
  feedbackTemplate: 'Check. Er callt zu viel: Ein Bluff ohne Fold Equity verbrennt Geld.',
  advanced: true,
  speedTargetMs: 8000,
  testTimeMs: 40_000,
  generate(rng, d) {
    const m = matchup(pick(rng, ['UTG', 'HJ', 'CO'] as const), 'BB')
    const read: Read = pick(rng, ['fold', 'call'] as const)
    const wanted: HandCategory[] = d === 1 ? ['air', 'strong', 'monster'] : ['air', 'medium', 'strong', 'monster']
    const s = until(
      () => {
        const flop = d === 3 ? deal(rng, 3) : highRainbowFlop(rng)
        return { flop, hand: handOfCategory(rng, m.open, flop, wanted) }
      },
      (x) => x.hand !== null && flopTexture(x.flop).cls !== 'wet',
    )
    const hand = s.hand!
    const pot = flopPot('BB')
    let correct: Sizing
    let acceptable: Sizing[]
    let why: string
    if (hand.category === 'air') {
      if (read === 'fold') {
        correct = 'small'
        acceptable = ['big']
        why = 'Er foldet zu viel: mehr bluffen. Eine kleine Bet reicht, um den Pot abzuholen.'
      } else {
        correct = 'check'
        acceptable = []
        why = 'Er callt zu viel: weniger Bluffs. Ohne Fold Equity verbrennt ein Bluff nur Geld.'
      }
    } else if (hand.category === 'medium') {
      if (read === 'call') {
        correct = 'small'
        acceptable = ['check']
        why = 'Er callt zu viel, auch mit Schlechterem. Die knappe Value-Bet wird profitabel: mehr Value an den Rändern.'
      } else {
        correct = 'check'
        acceptable = ['small']
        why = 'Er foldet zu viel: Knappe Value-Bets fallen weg, weil nur bessere Hände callen. Check und den Showdown mitnehmen.'
      }
    } else if (read === 'call') {
      correct = 'big'
      acceptable = ['small']
      why = 'Er callt zu viel: mehr Value, und zwar größer. Wer nicht foldet, soll teuer bezahlen.'
    } else {
      correct = 'small'
      acceptable = ['check']
      why = 'Er foldet zu viel: Eine große Bet vertreibt ihn. Klein betten hält seine schwachen Hände im Pot.'
    }
    return choice({
      prompt: `Du hast ${AT[m.raiser]} geöffnet, der BB callt und checkt den Flop. Dein Read: Er ${read === 'fold' ? 'foldet zu viel gegen C-Bets' : 'callt zu viel'}. Was machst du?`,
      scene: postflopScene(m, true, s.flop, hand.hole, [['Pot', usd(pot)], ['Deine Hand', hand.label], ['Read', read === 'fold' ? 'foldet zu viel' : 'callt zu viel']]),
      options: sizingOptions(pot),
      correct,
      acceptable,
      explain: `${hand.label}: ${why} Angepasst wird nur an den Rändern der Range. Vereinfachte Heuristik, kein Solver.`,
    })
  },
}

export const drills: DrillType[] = [textur, range, kategorie, cbet, exploit]
export const tools: NonNullable<ModuleDef['tools']> = []
