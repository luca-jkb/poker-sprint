import { handStrength, isPaired, maxSuitCount } from '../../engine/analysis'
import { type Card, type Combo, RANK_CHARS, deckWithout, makeCard, rankOf, suitOf } from '../../engine/cards'
import { HIGH_CARD, STRAIGHT, categoryOf, evaluate } from '../../engine/evaluator'
import { bluffShare, bluffToValue, callEv, mdf, potOdds } from '../../engine/math'
import { parseRange, rangeCombos } from '../../engine/ranges'
import { type Rng, pick, randRange, sample, shuffle } from '../../engine/rng'
import { akqGame, equilibrium, p1Value, roseColin } from '../../engine/toygames'
import { assign, choice, numeric } from '../build'
import { num, pct, signed, signedUsd, usd } from '../format'
import { comboGroup, comboOf, deal, handScene, highFirst, pretty, riverExample, until } from '../gen'
import type { Concept, DrillType, Lesson, ModuleDef } from '../types'

/** Modul 5: Turn, River & Game Theory [Coach, MIT L7, MIT L8]. */
export const concepts: Concept[] = [
  { id: 'm5-gto', moduleId: 5, title: 'GTO und Gleichgewicht' },
  { id: 'm5-indifferenz', moduleId: 5, title: 'Indifferenz-Mathe' },
  { id: 'm5-ryoh', moduleId: 5, title: 'Eigene Range lesen (RYOH)' },
  { id: 'm5-blocker', moduleId: 5, title: 'Card Removal und Blocker' },
  { id: 'm5-river', moduleId: 5, title: 'River-Entscheidungen' },
  { id: 'm5-exploit', moduleId: 5, title: 'Exploits am River' },
]

// Toy Games mit den Größen aus den Folien: Rose & Colin (Pot 100, Bet 100), AKQ (Pot 2, Bet 1).
const RC = roseColin(100, 100)
const RC_EQ = equilibrium(RC)
const RC_NET = p1Value(RC, RC_EQ) - RC.pot / 2
const AKQ = akqGame(2, 1)
const AKQ_EQ = equilibrium(AKQ)
const frac = (x: number): string => (Math.abs(x - 1 / 3) < 1e-9 ? '1/3' : Math.abs(x - 0.5) < 1e-9 ? '1/2' : Math.abs(x - 2 / 3) < 1e-9 ? '2/3' : pct(x))

export const lessons: Lesson[] = [
  {
    id: 'm5-gto',
    moduleId: 5,
    title: 'Gleichgewicht und GTO',
    minutes: 6,
    cards: [
      {
        kind: 'concept',
        title: 'Nash-Gleichgewicht',
        question: {
          prompt: 'Was beschreibt ein Nash-Gleichgewicht?',
          options: ['Keiner kann sich verbessern, indem er allein abweicht', 'Beide Spieler gewinnen gleich viel', 'Die Strategie, die gegen jeden Gegner am meisten gewinnt'],
          correct: 0,
        },
        body: [
          'In einem **Nash-Gleichgewicht** hat keiner der Spieler einen Grund, seine Strategie einseitig zu ändern: Jede Abweichung bringt ihm nichts oder kostet ihn.',
          'Im Zwei-Spieler-Nullsummenspiel, also Heads-up-Poker, ist das die **GTO-Strategie**: Sie kann nicht ausgenutzt werden, egal was der Gegner tut.',
          'Wie weit eine Strategie davon entfernt ist, misst die **Exploitability**: so viel gewinnt ein perfekter Gegner gegen sie.',
        ],
        rule: 'GTO = Nash-Gleichgewicht: Keiner gewinnt durch einseitiges Abweichen.',
        sources: ['MIT L7'],
      },
      {
        kind: 'concept',
        title: 'Warum man mischen muss',
        question: {
          prompt: 'Dein Gegner bettet am River. Welche feste Regel ist nicht ausnutzbar?',
          options: ['Keine, denn sowohl „immer callen“ als auch „nie callen“ lassen sich ausnutzen', 'Immer callen', 'Nie callen'],
          correct: 0,
        },
        body: [
          'Callst du nie, blufft dein Gegner jede Hand und gewinnt jeden Pot. Callst du immer, blufft er nie mehr und bettet nur noch für Value. Beides kostet dich Geld.',
          'Unangreifbar wirst du erst, wenn du **mischst**: so oft callen, dass seine Bluffs keinen Gewinn mehr abwerfen, und selbst so oft bluffen, dass ihm der Call nichts bringt.',
        ],
        rule: 'Nie callen und immer callen sind beide exploitbar. Die Lösung ist eine Mischung.',
        sources: ['MIT L7'],
      },
      {
        kind: 'worked',
        title: 'Rose & Colin',
        intro:
          'Beide setzen 50, im Pot liegen 100. Rose zieht eine Karte aus einem vollen Deck und gewinnt den Showdown nur mit Pik. Sie darf 100 betten oder checken; Colin darf callen oder folden.',
        steps: [
          { label: 'Value: Rose bettet jedes Pik', calc: '13 von 52 Karten', result: '25 %' },
          { label: 'Colin macht Rose’ Bluffs wertlos', calc: 'Call-Frequenz = 1 / (1 + S), S = 100 / 100', result: pct(RC_EQ.call[0]) },
          { label: 'Rose macht Colins Call wertlos', calc: 'Bluff : Value = S / (1 + S)', result: '1 : 2' },
          { label: 'Bluffs: halb so viele wie Value-Bets', calc: '13 Pik → 6,5 Bluff-Karten', result: `${pct(RC_EQ.bet[1], 1)} der anderen Karten` },
          { label: 'Rose’ Ergebnis pro Hand', calc: '25 % × 150 − 50 Einsatz', result: signed(RC_NET) },
        ],
        rule: 'Bei einer Pot-Size-Bet: ein Bluff auf zwei Value-Bets, und der Caller verteidigt die Hälfte.',
        sources: ['MIT L7'],
      },
      {
        kind: 'concept',
        title: 'GTO ist ein Maßstab, kein Skript',
        question: {
          prompt: 'Woher kommt dein Gewinn, wenn du nahe am Gleichgewicht spielst?',
          options: ['Aus den Abweichungen deiner Gegner', 'Aus dem Gleichgewicht selbst', 'Aus besonders großen Bluffs'],
          correct: 0,
        },
        body: [
          'Niemand spielt am Tisch perfektes GTO. Es liefert dir die **Frequenzen**, an denen du dich orientierst: wie oft verteidigen, wie viele Bluffs pro Value-Bet.',
          'Der Edge entsteht dort, wo Gegner davon abweichen: zu viel folden, zu selten bluffen. Dann weichst du gezielt selbst ab.',
        ],
        rule: 'GTO gibt die Frequenzen vor; der Gewinn kommt aus den Fehlern der Gegner.',
        sources: ['MIT L7', 'Coach'],
      },
    ],
  },
  {
    id: 'm5-solver',
    moduleId: 5,
    title: 'Wie Computer Poker lösen',
    minutes: 5,
    cards: [
      {
        kind: 'concept',
        title: 'Regret Matching',
        question: {
          prompt: 'Was ist „Regret“ in diesem Verfahren?',
          options: ['Wie viel besser eine andere Aktion gewesen wäre', 'Der Verlust der letzten Hand', 'Die Unsicherheit über die Karten des Gegners'],
          correct: 0,
        },
        body: [
          'Der Lerner spielt immer wieder gegen sich selbst. Nach jeder Runde fragt er für jede Aktion: **Wie viel mehr hätte sie gebracht** als das, was ich gespielt habe? Das ist ihr Regret.',
          'Beim nächsten Mal wählt er Aktionen proportional zu ihrem aufsummierten positiven Regret. Was sich oft gelohnt hätte, wird häufiger gespielt.',
          'Die einzelnen Strategien springen hin und her, aber ihr **Durchschnitt** nähert sich dem Gleichgewicht.',
        ],
        rule: 'Regret Matching: Spiele häufiger, was du öfter bereut hast, nicht gespielt zu haben.',
        sources: ['MIT L7'],
      },
      {
        kind: 'concept',
        title: 'CFR und Cepheus',
        question: {
          prompt: 'Welches Pokerspiel wurde als erstes echtes Spiel im Wesentlichen gelöst?',
          options: ['Heads-up Limit Hold’em', 'No-Limit Hold’em mit sechs Spielern', 'Pot-Limit Omaha'],
          correct: 0,
        },
        body: [
          '**CFR** (Counterfactual Regret Minimization) wendet Regret Matching an jedem Entscheidungspunkt des Spielbaums an und macht damit große Spiele lösbar.',
          'So entstand **Cepheus**: die erste Lösung eines echten Pokerspiels, Heads-up Limit Hold’em. Nach rund 900 CPU-Jahren lag die Exploitability unter 1/1000 Big Blind.',
          'No-Limit ist um Größenordnungen komplexer. Dort arbeiten Solver mit vereinfachten Bet-Größen, und diese App mit Heuristiken.',
        ],
        rule: 'CFR = Regret Matching an jedem Entscheidungspunkt. Cepheus löste damit Heads-up Limit Hold’em.',
        sources: ['MIT L7'],
      },
    ],
  },
  {
    id: 'm5-indifferenz',
    moduleId: 5,
    title: 'Indifferenz-Mathe',
    minutes: 7,
    cards: [
      {
        kind: 'concept',
        title: 'Wie oft muss ich callen?',
        question: {
          prompt: 'Dein Gegner bettet genau den Pot. Wie viel deiner Range musst du mindestens verteidigen?',
          options: ['50 %', '33 %', '67 %', '25 %'],
          correct: 0,
        },
        body: [
          'Mit **S = Bet / Pot** gilt: Der Caller verteidigt **1 / (1 + S)** seiner Range. Das ist dieselbe Zahl wie die MDF (Pot / (Pot + Bet)).',
          'Dann gewinnt ein Bluff des Gegners genau so oft den Pot, wie er die Bet verliert. Er ist **indifferent**: Bluffen und Nicht-Bluffen bringen ihm gleich viel.',
          `Schnellwerte: ½ Pot → ${pct(mdf(0.5))} · Pot → ${pct(mdf(1))} · 1,5× Pot → ${pct(mdf(1.5))} · 2× Pot → ${pct(mdf(2))}.`,
        ],
        rule: 'Caller verteidigt 1 / (1 + S) seiner Range, S = Bet / Pot.',
        sources: ['MIT L8'],
      },
      {
        kind: 'worked',
        title: 'Overbet am River',
        intro: 'Im Pot liegen 720.000, dein Gegner bettet 1.080.000. Wie viele deiner Hände, die einen Bluff schlagen, musst du callen?',
        steps: [
          { label: 'Bet im Verhältnis zum Pot', calc: '1.080.000 / 720.000', result: 'S = 1,5' },
          { label: 'Call-Frequenz', calc: '1 / (1 + 1,5)', result: pct(mdf(1.5)) },
        ],
        rule: 'Je größer die Bet, desto weniger musst du verteidigen.',
        sources: ['MIT L8'],
      },
      {
        kind: 'concept',
        title: 'Wie viele Bluffs gehören dazu?',
        question: {
          prompt: 'Du bettest den Pot und hast 12 Value-Combos. Wie viele Bluff-Combos machen deinen Gegner indifferent?',
          options: ['6', '12', '4', '24'],
          correct: 0,
        },
        body: [
          'Für den Bettor gilt: **Bluff : Value = S / (1 + S)**. Bei einer Pot-Size-Bet also 1 : 2, ein Bluff auf zwei Value-Bets.',
          'Daraus folgt der Bluff-Anteil an der gesamten Bet-Range: **S / (1 + 2S)**. Bei Pot-Size ist ein Drittel deiner Bets ein Bluff, genau die Pot Odds, die du dem Caller gibst.',
          'Value-Bets und Bluffs sind **eine** Strategie: Bewertet wird immer die ganze Bet-Range, nicht die einzelne Hand.',
        ],
        rule: 'Bluff : Value = S / (1 + S). Bluff-Anteil der Bet-Range = S / (1 + 2S).',
        sources: ['MIT L8'],
      },
      {
        kind: 'worked',
        title: 'Jetzt du: Bet von ½ Pot',
        intro: 'Du bettest halben Pot, also S = 0,5.',
        steps: [
          { label: 'So viel muss dein Gegner verteidigen', calc: '1 / (1 + 0,5)', result: pct(mdf(0.5)), blank: { answer: mdf(0.5) * 100, tolerance: 1.5, unit: '%' } },
          { label: 'Bluffs pro Value-Bet', calc: '0,5 / (1 + 0,5)', result: num(bluffToValue(0.5), 2), blank: { answer: bluffToValue(0.5), tolerance: 0.02, unit: '' } },
          { label: 'Bluff-Anteil deiner Bet-Range', calc: '0,5 / (1 + 2 × 0,5)', result: pct(bluffShare(0.5)), blank: { answer: bluffShare(0.5) * 100, tolerance: 1.5, unit: '%' } },
        ],
        rule: 'Kleine Bets brauchen wenige Bluffs und viele Calls, große Bets viele Bluffs und wenige Calls.',
        sources: ['MIT L8'],
      },
      {
        kind: 'concept',
        title: 'Das AKQ-Game',
        question: {
          prompt: 'Jeder bekommt eine Karte aus A, K, Q. Spieler 1 darf betten. Mit welcher Karte blufft er?',
          options: ['Mit der Dame, denn sie gewinnt keinen Showdown', 'Mit dem König', 'Mit dem Ass'],
          correct: 0,
        },
        body: [
          'Beide setzen 1, im Pot liegen 2. Spieler 1 bettet 1 oder checkt, Spieler 2 callt oder foldet. Bet = halber Pot, also S = 0,5.',
          `**Spieler 1:** Mit dem Ass immer betten (Value), mit dem König checken (er schlägt die Dame, verliert gegen das Ass, eine Bet bringt nichts), mit der Dame in ${frac(AKQ_EQ.bet[2])} der Fälle bluffen.`,
          `**Spieler 2:** Mit dem Ass immer callen, mit der Dame nie. Der König ist der Bluff-Catcher: Er callt in ${frac(AKQ_EQ.call[1])} der Fälle. Zusammen mit den Assen sind das 2/3 aller Hände, die einen Bluff schlagen, genau 1 / (1 + S).`,
        ],
        rule: 'AKQ: Ass = Value, König = Bluff-Catcher, Dame = Bluff. Die Frequenzen kommen aus der Indifferenz.',
        sources: ['MIT L8'],
      },
    ],
  },
  {
    id: 'm5-ranges',
    moduleId: 5,
    title: 'In Ranges denken',
    minutes: 6,
    cards: [
      {
        kind: 'concept',
        title: 'Vergiss die Hand des Gegners',
        question: {
          prompt: 'Was ist die bessere Frage am River?',
          options: ['Welche Hände kann er hier haben, und wie oft?', 'Welche eine Hand hat er wohl?', 'Hat er mich in den letzten Händen geblufft?'],
          correct: 0,
        },
        body: [
          'Auf eine einzelne Hand zu tippen funktioniert selten. Profis denken in **Ranges**: alle Hände, die zu den bisherigen Aktionen passen, gewichtet nach Häufigkeit.',
          'Auf jeder Straße wird die Range zweimal aktualisiert: durch **Card Removal** (die neue Karte macht Combos unmöglich) und durch die **Aktion** (wer bettet, hat andere Hände als wer checkt).',
        ],
        rule: 'Pro Straße zwei Updates der Range: Card Removal und Aktion.',
        sources: ['MIT L8'],
      },
      {
        kind: 'concept',
        title: 'Reading Your Own Hand',
        question: {
          prompt: 'Was ist ein Bluff-Catcher?',
          options: ['Eine Hand, die nur Bluffs schlägt', 'Eine Hand, mit der man selbst blufft', 'Die stärkste Hand der Range'],
          correct: 0,
        },
        body: [
          'Noch wichtiger als die Range des Gegners ist die **eigene**: Was kann ich hier alles haben? Die MIT-Folien nennen das „Reading Your Own Hand“, die wichtigste Fähigkeit überhaupt.',
          'Teile deine Range in drei Gruppen: **Value** (schlägt die Hände, mit denen er zahlt), **Bluff-Catcher** (schlägt nur Bluffs) und **Bluffs** (gewinnt keinen Showdown).',
          'Erst damit weißt du, ob dein Verhältnis von Value zu Bluffs stimmt und ob du genug Hände hast, um eine Bet zu verteidigen.',
        ],
        rule: 'Eigene Range einteilen: Value, Bluff-Catcher, Bluff.',
        sources: ['MIT L8'],
      },
      {
        kind: 'concept',
        title: 'Ranges gesund halten',
        question: {
          prompt: 'Warum ist es riskant, starke Hände immer anders zu spielen als mittlere?',
          options: ['Weil dann jede Linie verrät, was du hast', 'Weil starke Hände selten sind', 'Weil mittlere Hände mehr gewinnen'],
          correct: 0,
        },
        body: [
          'Wer seine Range in viele kleine Teile **aufspaltet** (jede Handstärke eine eigene Bet-Größe), wird durchsichtig. Wenige Linien mit gemischten Händen sind schwerer zu lesen.',
          'Baue deine Ranges so, dass du **starke Made Hands nicht folden musst**: Wer nach einem Check nur schwache Hände hat, lädt zu Bluffs ein.',
          'Prüfe die Balance auf jeder Straße, aber jage nur grobe Fehler. Perfekt ausbalanciert spielt niemand.',
        ],
        rule: 'Ranges nicht unnötig aufspalten, und in jeder Linie auch starke Hände behalten.',
        sources: ['MIT L8'],
      },
    ],
  },
  {
    id: 'm5-river',
    moduleId: 5,
    title: 'Turn und River',
    minutes: 6,
    cards: [
      {
        kind: 'concept',
        title: 'Barreln',
        question: {
          prompt: 'Du hast am Flop gebettet und wurdest gecallt. Welche Turn-Karte lädt am ehesten zur zweiten Bet ein?',
          options: ['Eine hohe Karte, die deine Range trifft und seine nicht', 'Eine Karte, die seine Draws vervollständigt', 'Jede: einmal gebettet, immer gebettet'],
          correct: 0,
        },
        body: [
          'Eine zweite oder dritte Bet heißt **Barrel**. Sie lohnt auf Karten, die deiner Range helfen (Asse, Könige für den Preflop-Raiser) oder mit denen du Outs dazubekommst.',
          'Karten, die offensichtliche Draws vervollständigen, helfen dem Caller. Dort bettest du nur noch mit echten Treffern.',
        ],
        rule: 'Barreln auf Karten, die deiner Range helfen, nicht auf Karten, die seine Draws vervollständigen.',
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Thin Value',
        question: {
          prompt: 'Wann ist eine Value-Bet am River profitabel?',
          options: ['Wenn dich mehr schlechtere als bessere Hände callen', 'Nur mit den Nuts', 'Immer, wenn du vermutlich vorn liegst'],
          correct: 0,
        },
        body: [
          'Vorn zu liegen reicht nicht: Entscheidend ist die Range, mit der dein Gegner **callt**. Folden die schlechteren Hände und callen nur die besseren, verliert die Bet.',
          'Eine knappe Value-Bet (**Thin Value**) lohnt, wenn du gegen seine Calling-Range über 50 % liegst.',
        ],
        rule: 'Value-Bet nur, wenn dich mehr schlechtere als bessere Hände callen.',
        sources: ['Coach'],
      },
      {
        kind: 'concept',
        title: 'Polarisierung und Bluff-Catching',
        question: {
          prompt: 'Dein Gegner bettet am River groß. Was sagt das über seine Range?',
          options: ['Sie ist polarisiert: sehr starke Hände oder Bluffs', 'Sie besteht nur aus mittleren Händen', 'Nichts'],
          correct: 0,
        },
        body: [
          'Große River-Bets kommen aus **polarisierten** Ranges: Nuts oder nichts. Mittlere Hände checken lieber.',
          'Dein Bluff-Catcher schlägt dann entweder alles (seine Bluffs) oder nichts (sein Value). Ob du callst, hängt nur an einer Frage: Ist sein Bluff-Anteil größer als die nötige Equity, also Bet / (Pot + 2 × Bet)?',
        ],
        rule: 'Bluff-Catcher callen, wenn der Bluff-Anteil über Bet / (Pot + 2 × Bet) liegt.',
        sources: ['Coach', 'MIT L8'],
      },
      {
        kind: 'concept',
        title: 'Blocker',
        question: {
          prompt: 'Drei Pik auf dem Board. Welche Karte macht deinen Bluff am glaubwürdigsten?',
          options: ['Das Pik-Ass in deiner Hand: Er kann den Nut Flush nicht haben', 'Ein Paar', 'Eine niedrige Karo-Karte'],
          correct: 0,
        },
        body: [
          'Ein **Blocker** ist eine Karte in deiner Hand, die Combos des Gegners unmöglich macht. Hältst du das Pik-Ass, hat er keinen Nut Flush.',
          'Gute Bluffs blocken die Hände, mit denen er callen würde. Gute Bluff-Catcher blocken sein Value und lassen seine Bluffs frei.',
        ],
        rule: 'Bluffe mit Händen, die seine Calls blocken; calle mit Händen, die sein Value blocken.',
        sources: ['Coach', 'MIT L8'],
      },
    ],
  },
  {
    id: 'm5-erklaeren',
    moduleId: 5,
    title: 'Erklär’s: Indifferenz',
    minutes: 2,
    cards: [
      {
        kind: 'teachback',
        title: 'Warum mischen?',
        task: 'Erkläre in 60 Sekunden, warum man am River mischen muss und wie die Frequenzen zustande kommen.',
        checklist: [
          'Nie callen und immer callen sind beide ausnutzbar',
          'S = Bet / Pot',
          'Der Caller verteidigt 1 / (1 + S) seiner Range',
          'Der Bettor braucht Bluff : Value = S / (1 + S)',
          'Dann ist der Gegner indifferent: Er kann nichts ausnutzen',
          'GTO ist der Maßstab; der Gewinn kommt aus den Abweichungen der Gegner',
        ],
        sources: ['MIT L7', 'MIT L8'],
      },
    ],
  },
]

// ---------- Drills ----------

const round1 = (x: number): number => Math.round(x * 10) / 10
const R = (rank: number): string => RANK_CHARS[rank]
/** Handklasse aus zwei Rängen, höhere Karte zuerst. */
const cls = (a: number, b: number, suffix: 's' | 'o'): string => (a === b ? R(a) + R(b) : R(Math.max(a, b)) + R(Math.min(a, b)) + suffix)

const indiff: DrillType = {
  id: 'm5-indiff',
  moduleId: 5,
  title: 'Indifferenz-Sprint',
  goal: 'Call-Frequenz und Bluff-Verhältnis aus der Bet-Größe ableiten.',
  levels: ['Call-Frequenz bei Standardgrößen', 'Call-Frequenz, Bluff-Verhältnis und Bluff-Anteil bei beliebigen Beträgen', 'In Combos: Wie viele Bluffs, wie viele Calls?'],
  concepts: ['m5-indifferenz'],
  context: 'cash',
  sources: ['MIT L8'],
  feedbackTemplate: '40 %. S = 1,5 → 1 / (1 + 1,5).',
  speedTargetMs: 8000,
  testTimeMs: 40_000,
  generate(rng, d) {
    const pot = d === 1 ? 12 * randRange(rng, 1, 5) : randRange(rng, 6, 60)
    const bet = d === 1 ? Math.round(pot * pick(rng, [1 / 3, 1 / 2, 3 / 4, 1, 1.5, 2])) : Math.max(2, Math.round(pot * (0.25 + rng() * 1.75)))
    const S = bet / pot
    const facts: [string, string][] = [['Pot', usd(pot)], ['Bet', usd(bet)]]
    const sText = `S = ${bet} / ${pot} = ${num(S, 2)}`
    const kind = d === 1 ? 0 : randRange(rng, 0, 2)
    if (d === 3) {
      if (rng() < 0.5) {
        const value = 3 * randRange(rng, 2, 10)
        const answer = value * bluffToValue(S)
        return numeric({
          prompt: `Du bettest am River und hast ${value} Value-Combos. Wie viele Bluff-Combos gehören dazu, damit dein Gegner indifferent ist?`,
          scene: { facts },
          unit: 'Combos',
          answer: round1(answer),
          tolerance: 1,
          nearTolerance: 2.5,
          explain: `${sText}. Bluff : Value = S / (1 + S) = ${num(bluffToValue(S), 2)}. ${value} × ${num(bluffToValue(S), 2)} = ${num(answer, 1)} Bluff-Combos.`,
        })
      }
      const catchers = 5 * randRange(rng, 3, 12)
      const answer = catchers * mdf(S)
      return numeric({
        prompt: `Dein Gegner bettet am River. Du hältst ${catchers} Combos, die einen Bluff schlagen. Wie viele davon musst du mindestens callen?`,
        scene: { facts },
        unit: 'Combos',
        answer: round1(answer),
        tolerance: 1,
        nearTolerance: 2.5,
        explain: `${sText}. Call-Frequenz = 1 / (1 + S) = ${pct(mdf(S), 1)}. ${catchers} × ${pct(mdf(S), 1)} = ${num(answer, 1)} Combos.`,
      })
    }
    if (kind === 0) {
      return numeric({
        prompt: 'Dein Gegner bettet. Wie viel Prozent deiner Range musst du mindestens verteidigen?',
        scene: { facts },
        unit: '%',
        answer: round1(mdf(S) * 100),
        tolerance: 2,
        nearTolerance: 4,
        explain: `${sText}. Call-Frequenz = 1 / (1 + S) = ${pct(mdf(S), 1)}. Dann lohnt sich kein Bluff mehr für ihn.`,
      })
    }
    if (kind === 1) {
      return numeric({
        prompt: 'Du bettest. Wie viele Bluffs kommen auf 100 Value-Bets, damit dein Gegner indifferent ist?',
        scene: { facts },
        unit: 'Bluffs',
        answer: round1(bluffToValue(S) * 100),
        tolerance: 3,
        nearTolerance: 6,
        explain: `${sText}. Bluff : Value = S / (1 + S) = ${num(bluffToValue(S), 2)}, also ${num(bluffToValue(S) * 100)} Bluffs auf 100 Value-Bets.`,
      })
    }
    return numeric({
      prompt: 'Du bettest. Wie viel Prozent deiner gesamten Bet-Range dürfen Bluffs sein?',
      scene: { facts },
      unit: '%',
      answer: round1(bluffShare(S) * 100),
      tolerance: 2,
      nearTolerance: 4,
      explain: `${sText}. Bluff-Anteil = S / (1 + 2S) = ${pct(bluffShare(S), 1)}, genau die Pot Odds, die dein Gegner bekommt.`,
    })
  },
}

type Bucket = 'value' | 'catch' | 'bluff'
const BUCKETS = [
  { id: 'value', label: 'Value' },
  { id: 'catch', label: 'Bluff-Catcher' },
  { id: 'bluff', label: 'Bluff' },
]
const BUSTED = ['QJs', 'JTs', 'T9s', '98s', '87s', '76s', '65s', '54s', '43s']

/** River-Board ohne Paar, ohne Flush-Möglichkeit und ohne vier Karten zur Straight: Handstärken sind dann eindeutig. */
function plainRiver(rng: Rng): { board: Card[]; ranks: number[] } {
  const board = until(
    () => deal(rng, 5),
    (b) => !isPaired(b) && maxSuitCount(b) <= 2 && !deckWithout(b).some((c) => categoryOf(evaluate([...b, c])) >= STRAIGHT),
  )
  return { board, ranks: board.map(rankOf).sort((a, b) => b - a) }
}

const noRankOf = (token: string, ranks: readonly number[]): boolean => !ranks.includes(RANK_CHARS.indexOf(token[0])) && !ranks.includes(RANK_CHARS.indexOf(token[1]))

interface RyohHand {
  name: string
  combo: Combo
  bucket: Bucket
  label: string
}

const ryoh: DrillType = {
  id: 'm5-ryoh',
  moduleId: 5,
  title: 'RYOH-Sortierer',
  goal: 'Die eigene Range am River einteilen: Value, Bluff-Catcher oder Bluff.',
  levels: ['Drei Hände, je eine pro Gruppe', 'Fünf Hände', 'Sechs Hände, dazu Ass-hoch als Bluff-Catcher'],
  concepts: ['m5-ryoh'],
  context: 'cash',
  sources: ['MIT L8'],
  feedbackTemplate: 'Alles richtig zugeordnet. Value schlägt sein Value, ein Bluff-Catcher nur seine Bluffs.',
  testTimeMs: 75_000,
  sessionLength: 6,
  generate(rng, d) {
    const n = [3, 5, 6][d - 1]
    const s = until(
      () => {
        const { board, ranks } = plainRiver(rng)
        const top = ranks[0]
        // Gegner: Value = Top Pair mit Top-Kicker und Overpairs, Bluffs = verpasste Draws.
        const value = [top === 12 ? 'AK' : `A${R(top)}`, ...(top < 12 ? ['AA'] : []), ...(top < 11 ? ['KK'] : [])].slice(0, 2)
        const bluffPool = BUSTED.filter((t) => noRankOf(t, ranks))
        if (bluffPool.length < 2) return null
        const bluffs = sample(rng, bluffPool, 2)
        const free = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0].filter((r) => !ranks.includes(r))
        const candidates = [
          cls(ranks[0], ranks[0], 'o'),
          cls(ranks[1], ranks[1], 'o'),
          cls(ranks[0], ranks[1], 'o'),
          ...free.filter((r) => r < top).slice(1, 3).map((r) => cls(top, r, 'o')),
          ...(ranks[1] < 12 ? [cls(12, ranks[1], 'o')] : []),
          cls(ranks[2], free[0], 'o'),
          ...(d === 3 && top < 12 ? free.slice(-2).map((r) => cls(12, r, 'o')) : []),
          // Eigene verpasste Draws liegen unter seinen Bluffs, sie gewinnen keinen Showdown.
          ...sample(rng, BUSTED.filter((t, i) => noRankOf(t, ranks) && i > Math.max(...bluffs.map((x) => BUSTED.indexOf(x)))), 2),
        ]
        const hands: RyohHand[] = []
        for (const name of new Set(candidates)) {
          const free2 = rangeCombos(parseRange(name), board)
          if (free2.length === 0) continue
          const combo = pick(rng, free2)
          const dead = [...board, ...combo]
          const mine = evaluate(dead)
          const vs = (tokens: string[]): number[] => rangeCombos(parseRange(tokens.join(', ')), dead).map((v) => evaluate([...v, ...board]))
          const v = vs(value)
          const b = vs(bluffs)
          if (v.length === 0 || b.length === 0) return null
          const beatsValue = v.filter((x) => mine > x).length
          const beatsBluffs = b.filter((x) => mine > x).length
          const bucket: Bucket | null =
            beatsValue === v.length ? 'value' : beatsValue === 0 && beatsBluffs === b.length ? 'catch' : beatsValue === 0 && beatsBluffs === 0 ? 'bluff' : null
          if (bucket) hands.push({ name, combo, bucket, label: handStrength(combo, board).label })
        }
        const pickFrom = (bucket: Bucket, k: number): RyohHand[] => sample(rng, hands.filter((h) => h.bucket === bucket), k)
        const chosen = [...pickFrom('value', 1), ...pickFrom('catch', 1), ...pickFrom('bluff', 1)]
        if (chosen.length < 3) return null
        const rest = shuffle(rng, hands.filter((h) => !chosen.includes(h)))
        return { board, value, bluffs, hands: shuffle(rng, [...chosen, ...rest.slice(0, n - 3)]) }
      },
      (x) => x !== null && x.hands.length === n,
    )!
    const why: Record<Bucket, string> = { value: 'schlägt sein Value', catch: 'schlägt nur seine Bluffs', bluff: 'gewinnt keinen Showdown' }
    return assign({
      prompt: 'River. Ordne jede Hand deiner Range ein: Value, Bluff-Catcher oder Bluff?',
      scene: { board: s.board, facts: [['Sein Value', s.value.join(', ')], ['Seine Bluffs', s.bluffs.join(', ')]] },
      items: s.hands.map((h) => ({ id: h.name, label: h.name, cards: [...h.combo], bucket: h.bucket, why: `${h.label}, ${why[h.bucket]}` })),
      buckets: BUCKETS,
      explain: 'Value schlägt die Hände, mit denen er für Value bettet. Ein Bluff-Catcher verliert gegen sein Value und schlägt nur seine Bluffs. Ein Bluff gewinnt keinen Showdown.',
    })
  },
}

const blocker: DrillType = {
  id: 'm5-blocker',
  moduleId: 5,
  title: 'Blocker-Quiz',
  goal: 'Card Removal nutzen: Welche Combos bleiben dem Gegner, und welche Hand blockt am besten?',
  levels: ['Combos zählen: Sets und Top Two auf dem Board', 'Den Nut Flush blocken', 'Der beste Bluff: Welche Hand nimmt ihm die meisten Calls?'],
  concepts: ['m5-blocker'],
  context: 'cash',
  sources: ['MIT L8', 'Coach'],
  feedbackTemplate: '7 Combos. Sets: KK 1, 99 3, 44 3. Dein König blockt zwei.',
  speedTargetMs: 12_000,
  testTimeMs: 60_000,
  generate(rng, d) {
    if (d === 1) {
      const s = until(
        () => {
          const board = deal(rng, 3)
          const ranks = [...new Set(board.map(rankOf))].sort((a, b) => b - a)
          const hit = pick(rng, ranks)
          const other = pick(rng, [12, 11, 10, 9, 8].filter((r) => !ranks.includes(r)))
          const hero = [makeCard(hit, (suitOf(board.find((c) => rankOf(c) === hit)!) + 1) % 4), makeCard(other, randRange(rng, 0, 3))]
          return { board, ranks, hero }
        },
        (x) => x.ranks.length === 3,
      )
      const topTwo = rng() < 0.4
      const text = topTwo ? `${R(s.ranks[0])}${R(s.ranks[1])}` : s.ranks.map((r) => R(r) + R(r)).join(', ')
      const range = parseRange(text)
      const left = rangeCombos(range, [...s.board, ...s.hero]).length
      const boardOnly = rangeCombos(range, s.board).length
      return numeric({
        prompt: topTwo ? `Wie viele Combos Top Two Pair (${text}) kann dein Gegner noch haben?` : `Wie viele Set-Combos (${text}) kann dein Gegner noch haben?`,
        scene: { hands: [{ label: 'Du', cards: s.hero }], board: s.board },
        unit: 'Combos',
        answer: left,
        tolerance: 0,
        nearTolerance: 1,
        explain: `Die Board-Karten lassen ${boardOnly} Combos übrig, deine Hand streicht weitere ${boardOnly - left}. ${topTwo ? 'Für Two Pair zählt: freie Karten des einen Rangs mal freie Karten des anderen.' : 'Für ein Set bleiben je Rang drei Karten, also drei Paare, wenn keine davon bei dir liegt.'}`,
        // Auflösung: jede Combo als Kartenpaar; gestrichen ist, was eine Karte vom Board oder aus deiner Hand bräuchte.
        reveal: { groups: [...range].map((c) => comboGroup(c, [...s.board, ...s.hero])) },
      })
    }
    if (d === 2) {
      // River mit genau drei Karten einer Farbe: Wer hält die höchste fehlende Karte dieser Farbe?
      const s = until(
        () => {
          const board = deal(rng, 5)
          const suit = [0, 1, 2, 3].find((x) => board.filter((c) => suitOf(c) === x).length === 3)
          return { board, suit }
        },
        (x) => x.suit !== undefined && !isPaired(x.board),
      )
      const suit = s.suit!
      const onBoard = s.board.filter((c) => suitOf(c) === suit).map(rankOf)
      const free = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0].filter((r) => !onBoard.includes(r))
      const nut = makeCard(free[0], suit)
      const otherSuits = [0, 1, 2, 3].filter((x) => x !== suit)
      const side = (): Card =>
        until(
          () => makeCard(randRange(rng, 0, 12), pick(rng, otherSuits)),
          (c) => !s.board.includes(c),
        )
      const options = until(
        () => [
          [nut, side()],
          [makeCard(free[1], suit), side()],
          [makeCard(pick(rng, free.slice(3)), suit), side()],
          [side(), side()],
        ],
        (hs) => new Set(hs.flat()).size === 8,
      )
      const nutCombos = (hero: Card[]): number =>
        free.slice(1).filter((r) => !hero.includes(makeCard(r, suit))).length * (hero.includes(nut) ? 0 : 1)
      const shown = shuffle(rng, options.map((h, i) => ({ id: i === 0 ? 'ok' : `w${i}`, label: pretty(h), hero: h })))
      return choice({
        prompt: 'Drei Karten einer Farbe liegen aus. Mit welcher Hand kann dein Gegner den Nut Flush nicht haben?',
        scene: { board: s.board },
        options: shown.map(({ id, label, hero }) => ({ id, label, cards: hero })),
        correct: 'ok',
        headline: pretty(options[0]),
        reveal: {
          hands: [{ label: 'Blockt den Nut Flush', cards: options[0] }],
          board: s.board,
          glow: [nut, ...s.board.filter((c) => suitOf(c) === suit)],
        },
        explain: `Der Nut Flush braucht ${pretty([nut])} plus eine weitere Karte der Farbe. Hältst du ${pretty([nut])} selbst, bleiben ihm 0 Combos; mit jeder anderen Hand sind es ${nutCombos(options[3])} oder ${nutCombos(options[1])}.`,
      })
    }
    // Stufe 3: bester Bluff = die Hand, die seiner Calling-Range die meisten Combos nimmt.
    const s = until(
      () => {
        const { board, ranks } = plainRiver(rng)
        const top = ranks[0]
        const [k1, k2] = [12, 11, 10].filter((r) => r !== top)
        const [x, y] = [10, 9, 8, 7].filter((r) => r !== top && r !== k1 && r !== k2 && !ranks.includes(r))
        if (x === undefined || y === undefined || ranks.includes(k1) || ranks.includes(k2) || top < 9) return null
        const calls = [...ranks.slice(0, 3).map((r) => R(r) + R(r)), cls(ranks[0], ranks[1], 'o'), cls(ranks[0], ranks[1], 's'), cls(top, k1, 'o'), cls(top, k1, 's'), cls(top, k2, 'o'), cls(top, k2, 's')]
        const range = parseRange(calls.join(', '))
        const heroes = [cls(k1, k2, 'o'), cls(k1, x, 'o'), cls(k2, x, 'o'), cls(x, y, 'o')].map((name) => {
          const combo = comboOf(rng, name, board)
          return { name, combo, left: rangeCombos(range, [...board, ...combo]).length, air: categoryOf(evaluate([...combo, ...board])) === HIGH_CARD }
        })
        const names = [...ranks.slice(0, 3).map((r) => R(r) + R(r)), ...[ranks[1], k1, k2].map((r) => cls(top, r, 'o').slice(0, 2))]
        return { board, calls: names, heroes, total: rangeCombos(range, board).length }
      },
      (v) => v !== null && v.heroes.every((h) => h.air) && v.heroes[0].left < Math.min(...v.heroes.slice(1).map((h) => h.left)),
    )!
    const shown = shuffle(rng, s.heroes.map((h, i) => ({ id: i === 0 ? 'ok' : `w${i}`, label: pretty(h.combo, true), cards: highFirst(h.combo) })))
    return choice({
      prompt: 'River, du hast nichts und willst bluffen. Dein Gegner callt nur mit den genannten Händen. Welche deiner Hände ist der beste Bluff?',
      scene: { board: s.board, facts: [['Er callt mit', s.calls.join(', ')]] },
      options: shown,
      correct: 'ok',
      headline: pretty(s.heroes[0].combo, true),
      reveal: {
        hands: [{ label: 'Bester Bluff', cards: highFirst(s.heroes[0].combo), note: `lässt ihm ${s.heroes[0].left} von ${s.total} Combos` }],
        board: s.board,
      },
      explain: `Seine Calling-Range hat ${s.total} Combos. Es bleiben: ${s.heroes.map((h) => `mit ${h.name} ${h.left}`).join(', ')}. Die Hand mit den meisten Blockern lässt ihm die wenigsten Calls und damit die meisten Folds.`,
    })
  },
}

const CALL_FOLD = [
  { id: 'fold', label: 'Fold', hotkey: 'f' },
  { id: 'call', label: 'Call', hotkey: 'c' },
]
const BET_CHECK = [
  { id: 'bet', label: 'Bet', hotkey: 'r' },
  { id: 'check', label: 'Check', hotkey: 'c' },
]

const river: DrillType = {
  id: 'm5-river',
  moduleId: 5,
  title: 'River-Entscheider',
  goal: 'Am River richtig entscheiden: Bluff-Catch, Thin Value oder Exploit.',
  levels: ['Bluff-Catcher: Bluff-Anteil gegen Pot Odds', 'Thin Value: Wer callt mit was?', 'Knappe Spots mit Read: Anpassung an den Rändern'],
  concepts: ['m5-river'],
  context: 'cash',
  sources: ['Coach', 'MIT L8'],
  feedbackTemplate: 'Call. Er blufft in X % seiner Bets, nötig sind Y %.',
  speedTargetMs: 10_000,
  testTimeMs: 45_000,
  generate(rng, d) {
    const pot = randRange(rng, 10, 60)
    const bet = Math.max(3, Math.round(pot * pick(rng, [1 / 3, 1 / 2, 2 / 3, 1, 1.5])))
    const need = potOdds(pot, bet)
    if (d === 1) {
      const gap = (randRange(rng, 4, 14) / 100) * (rng() < 0.5 ? 1 : -1)
      const bluffs = Math.min(0.9, Math.max(0.03, Math.round((need + gap) * 100) / 100))
      const value = callEv(bluffs, pot, bet)
      const correct = value > 0 ? 'call' : 'fold'
      return choice({
        prompt: `River: Dein Gegner bettet, du hältst einen Bluff-Catcher. Du schätzt, dass er in ${pct(bluffs)} seiner Bets blufft. Call oder Fold?`,
        scene: handScene(riverExample(rng, 'bluffcatcher'), [['Pot', usd(pot)], ['Bet', usd(bet)], ['Bluff-Anteil', pct(bluffs)]]),
        options: CALL_FOLD,
        correct,
        explain: `Ein Bluff-Catcher gewinnt genau dann, wenn er blufft: ${pct(bluffs)}. Nötig sind ${bet} / (${pot} + 2 × ${bet}) = ${pct(need, 1)}. EV des Calls: ${signedUsd(value)}.`,
        evLoss: (chosen) => (chosen === null || chosen === correct ? undefined : Math.abs(value)),
      })
    }
    if (d === 2) {
      const worse = randRange(rng, 2, 18)
      const better = until(
        () => randRange(rng, 2, 18),
        (x) => Math.abs(x - worse) >= 3,
      )
      const correct = worse > better ? 'bet' : 'check'
      const share = worse / (worse + better)
      return choice({
        prompt: 'River, dein Gegner checkt zu dir. Du hältst eine mittelstarke Hand. Bettest du für Value?',
        scene: handScene(riverExample(rng, 'thin'), [['Pot', usd(pot)], ['Er callt mit Schlechterem', `${worse} Combos`], ['Er callt mit Besserem', `${better} Combos`]]),
        options: BET_CHECK,
        correct,
        explain: `Gegen die Hände, die callen, gewinnst du ${worse} von ${worse + better} Mal (${pct(share)}). ${worse > better ? 'Mehr als die Hälfte: Die Value-Bet ist profitabel.' : 'Weniger als die Hälfte: Die Bet wird öfter von Besserem gecallt, also Check und Showdown.'}`,
      })
    }
    // Stufe 3: der Spot ist in der Theorie knapp, der Read entscheidet [MIT L8: Exploit at the margins].
    const kind = randRange(rng, 0, 2)
    if (kind === 0) {
      const read = pick(rng, ['over', 'under'] as const)
      return choice({
        prompt: `River: Dein Gegner bettet, du hältst einen Bluff-Catcher. Nach Pot Odds ist der Call genau break-even. Dein Read: Er blufft ${read === 'over' ? 'zu oft' : 'zu selten'}. Call oder Fold?`,
        scene: handScene(riverExample(rng, 'bluffcatcher'), [['Pot', usd(pot)], ['Bet', usd(bet)], ['Nötige Equity', pct(need, 1)]]),
        options: CALL_FOLD,
        correct: read === 'over' ? 'call' : 'fold',
        explain:
          read === 'over'
            ? 'Im Gleichgewicht wäre der Bluff-Catcher indifferent. Blufft er zu oft, wird der knappe Call profitabel: die knappen Calls ausweiten.'
            : 'Im Gleichgewicht wäre der Bluff-Catcher indifferent. Blufft er zu selten, verliert der knappe Call: die knappen Calls streichen.',
        concepts: ['m5-exploit', 'm5-river'],
        sources: ['MIT L8'],
      })
    }
    const read = pick(rng, ['fold', 'call'] as const)
    if (kind === 1) {
      return choice({
        prompt: `River, dein Gegner checkt zu dir. Du hast nichts; ein Bluff wäre in der Theorie etwa break-even. Dein Read: Er ${read === 'fold' ? 'foldet zu viel' : 'callt zu viel'}. Bluffst du?`,
        scene: handScene(riverExample(rng, 'air'), [['Pot', usd(pot)], ['Deine Bet', usd(bet)]]),
        options: BET_CHECK,
        correct: read === 'fold' ? 'bet' : 'check',
        explain: read === 'fold' ? 'Er foldet zu viel: die knappen Bluffs ausweiten. Jeder Fold über der Break-even-Rate ist Gewinn.' : 'Er callt zu viel: die knappen Bluffs streichen. Gegen Spieler, die nicht folden, gewinnt man mit Value-Bets.',
        concepts: ['m5-exploit', 'm5-river'],
        sources: ['MIT L8'],
      })
    }
    return choice({
      prompt: `River, dein Gegner checkt zu dir. Du hältst eine mittelstarke Hand; eine Value-Bet wäre in der Theorie knapp. Dein Read: Er ${read === 'fold' ? 'foldet zu viel' : 'callt zu viel'}. Bettest du?`,
      scene: handScene(riverExample(rng, 'thin'), [['Pot', usd(pot)], ['Deine Bet', usd(bet)]]),
      options: BET_CHECK,
      correct: read === 'call' ? 'bet' : 'check',
      explain: read === 'call' ? 'Er callt zu viel, auch mit Schlechterem. Die knappe Value-Bet wird profitabel: mehr Value, weniger Bluffs.' : 'Er foldet zu viel: Schlechtere Hände geben auf, nur bessere callen. Die knappe Value-Bet fällt weg: Check.',
      concepts: ['m5-exploit', 'm5-river'],
      sources: ['MIT L8'],
    })
  },
}

export const drills: DrillType[] = [indiff, ryoh, blocker, river]
export const tools: NonNullable<ModuleDef['tools']> = [
  {
    title: 'Toy-Game-Arena',
    description: 'Rose & Colin und das AKQ-Game: 50 Runden gegen einen Bot, der erst GTO spielt und dich dann exploitet.',
    route: '/arena',
  },
  {
    title: 'Regret-Matching-Visualizer',
    description: 'Sieh zu, wie Regret Matching im AKQ-Game Schritt für Schritt zum Gleichgewicht findet.',
    route: '/regret',
  },
]
