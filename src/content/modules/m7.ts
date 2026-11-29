import { BOT_PROFILES, BOT_TYPES, type BotType, likelyType, typePosterior } from '../../engine/bots'
import { parseCards } from '../../engine/cards'
import { kelly, potOdds, statPct } from '../../engine/math'
import { topRange } from '../../engine/ranking'
import { ALL_CLASSES, rangeCombos } from '../../engine/ranges'
import { type Rng, pick, randRange, shuffle } from '../../engine/rng'
import { BANKROLL, BENCHMARK } from '../../engine/tournament'
import { choice, numeric } from '../build'
import { bigBlinds, num, pct, signed, signedUsd } from '../format'
import { comboOf, handScene, riverExample, type RiverKind, until } from '../gen'
import type { Concept, DrillType, Lesson, ModuleDef } from '../types'

/** Modul 7: Stats, Exploits & Mental Game [MIT L1, L2, L5, L8]. */
export const concepts: Concept[] = [
  { id: 'm7-typen', moduleId: 7, title: 'Spielertypen und Stats' },
  { id: 'm7-sample', moduleId: 7, title: 'Sample Size' },
  { id: 'm7-modell', moduleId: 7, title: 'Gegner-Modell anpassen' },
  { id: 'm7-exploit', moduleId: 7, title: 'Exploit-Matrix' },
  { id: 'm7-level', moduleId: 7, title: 'Denk-Level' },
  { id: 'm7-bankroll', moduleId: 7, title: 'Bankroll und Benchmarks' },
]

const B = BOT_PROFILES
const typeLine = (t: BotType): string => `**${B[t].name}** (${B[t].style}): VPIP ${B[t].vpip} %, Raise First In ${B[t].rfi} %. ${B[t].description}`
const share = (p: Record<BotType, number>): string => BOT_TYPES.map((t) => `${B[t].name} ${pct(p[t])}`).join(' · ')
// Dasselbe Verhältnis, zwei Samples: 8 von 20 und 240 von 600 Händen gespielt.
const SMALL = typePosterior({ vpip: { count: 8, opportunities: 20 }, rfi: { count: 1, opportunities: 7 } })
const LARGE = typePosterior({ vpip: { count: 240, opportunities: 600 }, rfi: { count: 14, opportunities: 200 } })

/** [MIT L8] Exploit-Matrix: Tendenz des Gegners → Anpassung. */
const EXPLOITS = [
  { id: 'bluff', read: 'blufft zu viel', fix: 'Die knappen Calls ausweiten', why: 'Wer zu oft blufft, macht deine Bluff-Catcher profitabel.' },
  { id: 'fold', read: 'foldet zu viel', fix: 'Mehr bluffen, knappe Value-Bets streichen', why: 'Bluffs gewinnen öfter; für Value callen nur noch bessere Hände.' },
  { id: 'value', read: 'value-bettet zu wenig', fix: 'Die knappen Calls streichen', why: 'Wer selten für Value bettet, bettet nur seine stärksten Hände. Deine knappen Calls schlagen dann keine seiner Value-Hände mehr.' },
  { id: 'call', read: 'callt zu viel', fix: 'Mehr Value-Bets, weniger Bluffs', why: 'Schlechtere Hände zahlen aus, und Bluffs kommen nicht durch.' },
] as const

/** [MIT L5] Denk-Level. */
const LEVELS = [
  { level: 0, name: 'Level 0', focus: 'Der Wert der Hand spielt keine Rolle', says: ['„Ich spiele einfach jede Hand, mal sehen, was kommt.“', '„Egal, was ich habe, ich will den Flop sehen.“'] },
  { level: 1, name: 'Level 1', focus: 'Die eigene Hand', says: ['„Ich habe Top Pair, also setze ich.“', '„Mit zwei Assen gehe ich immer all-in.“'] },
  { level: 2, name: 'Level 2', focus: 'Die Hand des Gegners', says: ['„Er hat am Turn gecheckt, er hat wohl nichts Starkes.“', '„So groß bettet er nur mit einem Flush.“'] },
  { level: 3, name: 'Level 3', focus: 'Was der Gegner glaubt, dass du hast', says: ['„Er glaubt, ich habe den Flush, also kann ich bluffen.“', '„Aus seiner Sicht sehe ich schwach aus, er wird mich angreifen.“'] },
] as const

export const lessons: Lesson[] = [
  {
    id: 'm7-typen',
    moduleId: 7,
    title: 'Spielertypen',
    minutes: 5,
    cards: [
      {
        kind: 'concept',
        title: 'Zwei Achsen, vier Ecken',
        question: {
          prompt: 'Ein Spieler zahlt in fast jeder zweiten Hand ein, raist aber so gut wie nie. Welcher Typ ist das?',
          options: ['Calling Machine', 'TAG', 'LAG', 'Tight-Passive'],
          correct: 0,
        },
        body: [
          'Zwei Fragen ordnen jeden Gegner ein: **Wie viele Hände spielt er?** (tight oder loose) und **Bettet er oder callt er?** (aggressiv oder passiv).',
          typeLine('TAG'),
          typeLine('LAG'),
          typeLine('TP'),
          typeLine('CM'),
          `In den MIT-Folien ist der „Complete Fish“ das Extrem der Calling-Machine-Ecke. In dieser App ist er ein eigener Typ: ${B.FISH.description} VPIP ${B.FISH.vpip} %, Raise First In ${B.FISH.rfi} %.`,
        ],
        rule: 'Tight oder loose, aggressiv oder passiv: Diese zwei Achsen ordnen jeden Gegner ein.',
        sources: ['MIT L1'],
      },
      {
        kind: 'concept',
        title: 'Was heißt „gewinnen“?',
        question: {
          prompt: 'Welche Gewinnrate gilt online im Cash Game als gutes Ergebnis?',
          options: [`${bigBlinds(BENCHMARK.onlineBbPer100)} pro 100 Hände`, '50 Big Blinds pro 100 Hände', '1 Big Blind pro Hand', '0,1 Big Blinds pro 100 Hände'],
          correct: 0,
        },
        body: [
          `Der MIT-Kurs nennt als Maßstab: online **${bigBlinds(BENCHMARK.onlineBbPer100)} pro 100 Hände**, live **${bigBlinds(BENCHMARK.liveBbPerHour)} pro Stunde**, in Multi-Table-Turnieren **${pct(BENCHMARK.mttRoi)} ROI**, in Sit & Gos **${pct(BENCHMARK.sngRoi)} ROI**. Im Cash Game dieser App (Big Blind 1 $) sind das ${BENCHMARK.onlineBbPer100} $ pro 100 Hände.`,
          'Das klingt nach wenig und zeigt, wie groß der Zufall im einzelnen Abend ist. Eine Gewinnrate erkennt man erst über sehr viele Hände.',
        ],
        rule: `Benchmark: online ${bigBlinds(BENCHMARK.onlineBbPer100)} pro 100 Hände, live ${bigBlinds(BENCHMARK.liveBbPerHour)} pro Stunde, MTT ${pct(BENCHMARK.mttRoi)} ROI, SnG ${pct(BENCHMARK.sngRoi)} ROI.`,
        sources: ['MIT L1'],
      },
    ],
  },
  {
    id: 'm7-stats',
    moduleId: 7,
    title: 'Stats und Sample Size',
    minutes: 5,
    cards: [
      {
        kind: 'concept',
        title: 'Was ein Stat ist',
        question: {
          prompt: 'Ein Spieler hat 30 von 120 Händen freiwillig gespielt. Wie hoch ist sein VPIP?',
          options: [`${num(statPct(30, 120))} %`, '30 %', '40 %', '12 %'],
          correct: 0,
        },
        body: [
          'Jeder Stat ist derselbe Bruch: **Aktion / Gelegenheiten × 100**.',
          '**VPIP** zählt, wie oft jemand freiwillig Chips in den Pot zahlt. **Raise First In** zählt, wie oft er raist, wenn vor ihm alle gefoldet haben.',
          'Stats sind nur ein Input. Notizen und das, was du am Tisch siehst, gehören genauso ins Bild.',
        ],
        rule: 'Stat = Aktion / Gelegenheiten × 100.',
        sources: ['MIT L2'],
      },
      {
        kind: 'concept',
        title: 'Erst die Sample Size prüfen',
        question: {
          prompt: 'Nach 20 Händen zeigt das HUD 40 % VPIP. Wie sicher ist „dieser Spieler ist loose“?',
          options: ['Kaum, 20 Hände sagen fast nichts', 'Sehr sicher', 'Sicher genug, um die Strategie umzustellen'],
          correct: 0,
        },
        body: [
          'Dieselben 40 % können Zufall sein. Rechnet man mit den Ziel-Frequenzen der fünf Spielertypen, ergibt sich nach 20 Händen:',
          share(SMALL),
          'Nach 600 Händen mit demselben Verhältnis:',
          share(LARGE),
          'Kleine Samples zu analysieren ist deshalb Zeitverschwendung, genauso wie Glück oder Walks zu analysieren.',
        ],
        rule: 'Immer zuerst die Sample Size prüfen: Wenige Hände sagen fast nichts.',
        sources: ['MIT L2'],
      },
    ],
  },
  {
    id: 'm7-modell',
    moduleId: 7,
    title: 'Das Gegner-Modell',
    minutes: 6,
    cards: [
      {
        kind: 'concept',
        title: 'Default, Anpassung, Revision',
        question: {
          prompt: 'Du kennst einen Gegner noch nicht. Womit rechnest du?',
          options: ['Mit einem Default-Modell, also einem typischen Spieler', 'Mit dem schlimmsten Fall', 'Du rechnest gar nicht, bis du Daten hast'],
          correct: 0,
        },
        body: [
          'Der **Mental-Model-Loop**: Starte mit einem **Default-Modell**, passe es mit Stats und Notizen an, und **revidiere** es, sobald es danebenliegt.',
          'Ohne Default gäbe es gar keine Entscheidung. Ohne Anpassung spielst du gegen jeden gleich.',
        ],
        rule: 'Default-Modell → mit Stats und Notizen anpassen → bei Fehlern revidieren.',
        sources: ['MIT L2'],
      },
      {
        kind: 'worked',
        title: 'Villain 18',
        intro:
          'Fifty50-Turnier, sechs Spieler. Du sitzt im Big Blind mit K♣ Q♥. Villain 18 geht im Small Blind für 725 all-in; im Pot liegen 935. Du bekommst 1,55 : 1 und brauchst 39 % Equity.',
        scene: {
          seats: [
            { pos: 'BB', hero: true },
            { pos: 'SB', label: 'Villain 18', action: 'All-in 725' },
          ],
          center: 'Pot 935',
          hands: [{ label: 'Du', cards: parseCards('Kc Qh') }],
        },
        steps: [
          { label: 'Default-Modell: Er pusht hier rund ein Drittel seiner Hände', calc: 'Range 33,9 %', result: 'Call' },
          { label: 'Turnier-Equity im Default', calc: 'Call 15,83 % gegen Fold 15,28 %', result: 'Call ist besser' },
          { label: 'Stats: 73 Hände, davon 11 % gespielt, ein Raise', calc: 'Range 33 % → 11 %', result: '44+, A8s+, KQs, ATo+' },
          { label: 'Turnier-Equity nach dem Update', calc: 'Call 14,85 % gegen Fold 15,28 %', result: 'Fold ist besser' },
          { label: 'Ab wann kippt es?', calc: 'Schwelle der Push-Range', result: '24 %' },
        ],
        rule: 'Dieselbe Hand, derselbe Spot: Mit dem angepassten Modell wird aus dem Call ein Fold.',
        sources: ['MIT L2'],
        context: 'tournament',
      },
      {
        kind: 'concept',
        title: 'Der Leak-Loop',
        question: {
          prompt: 'Was hilft dir beim Verbessern am wenigsten?',
          options: ['Bad Beats nachrechnen', 'Wiederkehrende Entscheidungen isolieren', 'Gegner-Modelle mit Stats anpassen'],
          correct: 0,
        },
        body: [
          'So findest du eigene Fehler: **Entscheidungspunkte isolieren → Gegner-Modelle bilden → mit Stats anpassen → Optionen bewerten → wiederholen.**',
          'Nicht hilfreich: Glück analysieren (du kannst es nicht ändern), Walks analysieren (du hattest keine Entscheidung) und kleine Samples.',
        ],
        rule: 'Analysiere Entscheidungen, nicht Ergebnisse.',
        sources: ['MIT L2'],
      },
    ],
  },
  {
    id: 'm7-exploit',
    moduleId: 7,
    title: 'Exploits',
    minutes: 5,
    cards: [
      {
        kind: 'concept',
        title: 'Die Exploit-Matrix',
        question: {
          prompt: 'Dein Gegner callt zu viel. Wie passt du dich an?',
          options: ['Mehr Value-Bets, weniger Bluffs', 'Mehr Bluffs', 'Weniger Value-Bets', 'Gar nicht'],
          correct: 0,
        },
        body: EXPLOITS.map((e) => `**Er ${e.read}:** ${e.fix}. ${e.why}`),
        rule: 'Blufft zu viel → mehr callen · foldet zu viel → mehr bluffen · value-bettet zu wenig → enger callen · callt zu viel → mehr Value.',
        sources: ['MIT L8'],
      },
      {
        kind: 'concept',
        title: 'Nur an den Rändern',
        question: {
          prompt: 'Dein Gegner foldet zu viel. Was machst du mit den Nuts?',
          options: ['Weiter für Value betten, angepasst wird nur an den Rändern', 'Checken, er foldet ja sowieso', 'Folden'],
          correct: 0,
        },
        body: [
          'Ein Exploit verschiebt nur die **knappen** Hände: Der Bluff-Catcher, der sonst indifferent wäre, wird zum Call oder zum Fold. Klare Value-Hände und klare Folds bleiben, was sie sind.',
          'Kleiner Read, kleine Verschiebung; starker Read, größere. Und: Wie sicher du dir auch bist, du überschätzt deinen Read vermutlich.',
          'Rechne dabei das Bluff:Value-Verhältnis S / (1 + S) ein: Verschiebst du die knappen Bluffs, ändert sich auch, wie viele Value-Bets dazu passen.',
          'Vier Prinzipien aus der Vorlesung. **Know thyself**: Kenne deine Hand und wo sie in deiner Range liegt. **Nothing in excess**: Spiele mit Balance. **Mischief**: Die dritte Inschrift von Delphi kürzt der Dozent augenzwinkernd ab. Ein wenig Unfug darf sein. **Exploit at the margins**: Angepasst wird an den Rändern.',
        ],
        rule: 'Exploit at the margins: Nur die knappen Hände wechseln die Seite.',
        sources: ['MIT L8'],
      },
    ],
  },
  {
    id: 'm7-level',
    moduleId: 7,
    title: 'Denken in Levels',
    minutes: 4,
    cards: [
      {
        kind: 'concept',
        title: 'Vier Denk-Level',
        question: {
          prompt: 'Dein Gegner achtet nur auf seine eigenen Karten. Auf welchem Level spielst du gegen ihn?',
          options: ['Level 2, genau eine Stufe darüber', 'Level 3 oder höher: je höher, desto besser', 'Level 1, wie er'],
          correct: 0,
        },
        body: [
          ...LEVELS.map((l) => `**${l.name}:** ${l.focus}.`),
          'Spiele **genau eine Stufe über deinem Gegner**. Wer zwei Stufen darüber denkt, erzählt eine Geschichte, der niemand zuhört: Ein aufwendiger Bluff scheitert an einem Gegner, der nur auf seine Karten schaut.',
          'Als Startannahme nennt die Vorlesung: Neue Spieler denken auf Level 1, durchschnittliche Turnierspieler auf Level 2, Cash-Game-Spieler auf Level 3. Derselbe Spieler kann je nach Hand um eine Stufe schwanken.',
        ],
        rule: 'Genau eine Stufe über dem Gegner spielen, nicht zwei.',
        sources: ['MIT L5'],
      },
      {
        kind: 'concept',
        title: 'Zeebo’s Theorem',
        question: {
          prompt: 'Du bist sicher, dass dein Gegner ein Full House hält. Bringt ihn eine riesige Bet zum Folden?',
          options: ['Nein, niemand foldet ein Full House', 'Ja, wenn die Bet groß genug ist', 'Ja, in etwa der Hälfte der Fälle'],
          correct: 0,
        },
        body: [
          '**Zeebo’s Theorem:** Niemand foldet ein Full House, egal wie groß die Bet ist.',
          'Die Lehre daraus geht weiter: Bluffe nicht gegen Hände, die nicht folden können. Und wenn du selbst das bessere Full House hältst, darfst du sehr groß setzen.',
        ],
        rule: 'Niemand foldet ein Full House, egal wie groß die Bet ist.',
        sources: ['MIT L5'],
      },
    ],
  },
  {
    id: 'm7-mental',
    moduleId: 7,
    title: 'Mental Game und Bankroll',
    minutes: 6,
    cards: [
      {
        kind: 'concept',
        title: 'Entscheidungen statt Ergebnisse',
        question: {
          prompt: 'Du hast heute Abend drei Buy-ins verloren, aber jede Entscheidung war +EV. Wie war die Session?',
          options: ['Gut, denn es zählen die Entscheidungen', 'Schlecht, denn das Ergebnis zählt', 'Das lässt sich nicht sagen'],
          correct: 0,
        },
        body: [
          'Das Ergebnis einer Session sagt fast nichts. Was du beeinflussen kannst, sind **+EV-Entscheidungen**. Der Rest gleicht sich über viele Hände aus.',
          '**Sunk Costs ignorieren:** Was schon im Pot liegt, gehört dir nicht mehr und darf die nächste Entscheidung nicht färben.',
          '**Threshold of Misery:** Die größten Verluste entstehen oft direkt, nachdem das geplante Verlustlimit überschritten ist: Dann scheint alles egal. Hör auf, bevor du dort ankommst.',
          '**Mark-to-market:** Deine Bankroll ist, was jetzt da ist, nicht, was sie gestern war.',
        ],
        rule: 'Bewerte Entscheidungen, nicht Ergebnisse. Sunk Costs zählen nicht.',
        sources: ['MIT L5'],
      },
      {
        kind: 'concept',
        title: 'Wie groß muss die Bankroll sein?',
        question: {
          prompt: 'Du spielst No-Limit Cash mit 100 $ Buy-in. Welche Bankroll empfiehlt der MIT-Kurs mindestens?',
          options: [`${num(BANKROLL.nlCash.units * 100)} $`, '500 $', '10.000 $', '300 $'],
          correct: 0,
        },
        body: [
          'Auch ein Gewinner kann pleitegehen, wenn die Bankroll zu klein ist. Für rund 2 % Risk of Ruin nennt der MIT-Kurs:',
          `**No-Limit Cash:** ${BANKROLL.nlCash.units} Buy-ins · **Limit:** ${BANKROLL.limit.units} Big Bets · **Sit & Go:** ${BANKROLL.sng.units} Buy-ins · **Multi-Table-Turniere:** ${BANKROLL.mtt.units} bis ${BANKROLL.mtt.unitsMax} Buy-ins.`,
          'Turniere brauchen am meisten, weil die Auszahlungen am stärksten schwanken.',
        ],
        rule: `2 % Risk of Ruin: NL Cash ${BANKROLL.nlCash.units} Buy-ins, Limit ${BANKROLL.limit.units} Big Bets, SnG ${BANKROLL.sng.units}, MTT ${BANKROLL.mtt.units} bis ${BANKROLL.mtt.unitsMax}.`,
        sources: ['MIT L5'],
      },
      {
        kind: 'worked',
        title: 'Kelly: Wie viel riskieren?',
        intro: 'Du gewinnst eine Wette mit 60 % Wahrscheinlichkeit, die Auszahlung ist 1 : 1. Welchen Anteil deiner Bankroll setzt du?',
        steps: [
          { label: 'Gewinnchance minus Verlustchance', calc: '60 % − 40 %', result: pct(kelly(0.6)) },
          { label: 'Jetzt du: 55 % Gewinnchance, 1 : 1', calc: '55 % − 45 %', result: pct(kelly(0.55)), blank: { answer: kelly(0.55) * 100, tolerance: 0.5, unit: '%' } },
        ],
        rule: 'Kelly bei 1 : 1: Anteil = Gewinnchance − Verlustchance. 60 % Gewinnchance → 20 % riskieren.',
        sources: ['MIT L5'],
      },
    ],
  },
  {
    id: 'm7-story',
    moduleId: 7,
    title: 'Bonus: Poker und die Futures-Börse',
    minutes: 5,
    optional: true,
    cards: [
      {
        kind: 'concept',
        title: 'Ein Spiel für eine Welt ohne Bargeld',
        body: [
          'Poker taucht in den späten 1820er- und frühen 1830er-Jahren im Mississippi-Becken auf, an einer Frontier, an der es kaum Bargeld gab. Aaron Brown beschreibt das Spiel als eine Einrichtung, die **Kredit schuf**.',
          'Gespielt wurde um persönliche Schuldscheine, die „poker checks“. Am Ende wurden sie reihum gegeneinander verrechnet, dem „ring clearing“: Wer wem etwas schuldete, glich man im Kreis aus, statt jede Schuld einzeln zu bezahlen.',
          'Etwa zwanzig Jahre später entstanden in derselben Region die Futures-Börsen, allen voran das Chicago Board of Trade in den 1840er-Jahren, mit denselben Werkzeugen: tägliche Bewertung zum Marktpreis (mark-to-market) und Ring Clearing.',
          'Browns These: Poker und Terminhandel sind Geschwister. Beide machten es möglich, Risiko zu handeln und Kapital zu bündeln, lange bevor es dort Banken gab. Auch die Pokervarianten tragen Namen aus diesem Flusssystem: Chicago, Cincinnati, Omaha, Texas.',
        ],
        rule: 'Poker und Futures-Handel entstanden in derselben Region aus demselben Bedürfnis: Kredit und Risiko handelbar zu machen.',
        sources: ['MIT L6'],
      },
    ],
  },
  {
    id: 'm7-erklaeren',
    moduleId: 7,
    title: 'Erklär’s: Gegner lesen',
    minutes: 2,
    cards: [
      {
        kind: 'teachback',
        title: 'Vom Stat zum Exploit',
        task: 'Erkläre in 60 Sekunden, wie du einen unbekannten Gegner einordnest und dein Spiel anpasst.',
        checklist: [
          'Start mit einem Default-Modell',
          'Zwei Achsen: tight/loose und aggressiv/passiv',
          'Stat = Aktion / Gelegenheiten × 100; erst die Sample Size prüfen',
          'Exploit-Matrix: z. B. callt zu viel → mehr Value, weniger Bluffs',
          'Nur an den Rändern der Range anpassen',
          'Genau eine Denk-Stufe über dem Gegner spielen',
        ],
        sources: ['MIT L1', 'MIT L2', 'MIT L5', 'MIT L8'],
      },
    ],
  },
]

// ---------- Drills ----------

/** Binomial-Zufallszahl: k Treffer in n Versuchen. */
function binomial(rng: Rng, n: number, p: number): number {
  let k = 0
  for (let i = 0; i < n; i++) if (rng() < p) k++
  return k
}

/** Simuliert die HUD-Stats eines Bot-Typs nach n Händen aus seinen Ziel-Frequenzen. */
function sampleStats(rng: Rng, type: BotType, hands: number) {
  const rfiOpps = Math.max(1, Math.round(hands * (0.3 + rng() * 0.1)))
  const obs = {
    vpip: { count: binomial(rng, hands, B[type].vpip / 100), opportunities: hands },
    rfi: { count: binomial(rng, rfiOpps, B[type].rfi / 100), opportunities: rfiOpps },
  }
  return { obs, post: typePosterior(obs), best: likelyType(obs) }
}

const TYPE_OPTIONS = BOT_TYPES.map((t) => ({ id: t, label: B[t].name }))

const profiling: DrillType = {
  id: 'm7-profiling',
  moduleId: 7,
  title: 'Stat-Profiling',
  goal: 'Aus VPIP, Raise First In und Sample Size auf den Spielertyp schließen und wissen, wie sicher das ist.',
  levels: ['Großes Sample: Welcher Typ?', 'Wie sicher ist die Einordnung?', 'Mittleres Sample: der wahrscheinlichste Typ'],
  concepts: ['m7-typen', 'm7-sample'],
  context: 'cash',
  sources: ['MIT L1', 'MIT L2'],
  feedbackTemplate: 'TAG. Wahrscheinlichkeiten nach 500 Händen: TAG 97 %, LAG 3 %.',
  speedTargetMs: 8000,
  testTimeMs: 40_000,
  generate(rng, d) {
    const type = pick(rng, BOT_TYPES)
    const facts = (s: ReturnType<typeof sampleStats>): [string, string][] => [
      ['Hände', num(s.obs.vpip.opportunities)],
      ['VPIP', `${num(statPct(s.obs.vpip.count, s.obs.vpip.opportunities))} % (${s.obs.vpip.count}/${s.obs.vpip.opportunities})`],
      ['Raise First In', `${num(statPct(s.obs.rfi.count, s.obs.rfi.opportunities))} % (${s.obs.rfi.count}/${s.obs.rfi.opportunities})`],
    ]
    const targets = (t: BotType): string => `Ziel-Frequenzen ${B[t].name}: VPIP ${B[t].vpip} %, Raise First In ${B[t].rfi} %.`
    if (d === 2) {
      const s = until(
        () => sampleStats(rng, type, pick(rng, [12, 20, 30, 60, 150, 400])),
        // Nicht direkt an einer der Grenzen (60 % und 90 %).
        (x) => Math.abs(x.best.probability - 0.6) > 0.04 && Math.abs(x.best.probability - 0.9) > 0.03,
      )
      const p = s.best.probability
      return choice({
        prompt: `Das HUD deutet auf „${B[s.best.type].name}“. Wie sicher ist diese Einordnung?`,
        scene: { facts: facts(s) },
        options: [
          { id: 'high', label: 'Sehr sicher (über 90 %)' },
          { id: 'mid', label: 'Wahrscheinlich (60 bis 90 %)' },
          { id: 'low', label: 'Unklar (unter 60 %)' },
        ],
        correct: p > 0.9 ? 'high' : p > 0.6 ? 'mid' : 'low',
        explain: `Mit den Ziel-Frequenzen der fünf Typen gerechnet: ${share(s.post)}. ${s.obs.vpip.opportunities < 60 ? 'So wenige Hände passen zu mehreren Typen.' : 'Je größer das Sample, desto klarer trennen sich die Typen.'}`,
        concepts: ['m7-sample'],
        sources: ['MIT L2'],
      })
    }
    const s = until(
      () => sampleStats(rng, type, d === 1 ? randRange(rng, 400, 800) : randRange(rng, 40, 120)),
      (x) => (d === 1 ? x.best.probability > 0.93 : x.best.probability > 0.55 && x.best.probability < 0.92),
    )
    return choice({
      prompt: d === 1 ? 'Welcher Spielertyp steckt hinter diesen Stats?' : 'Welcher Spielertyp ist nach diesen Stats am wahrscheinlichsten?',
      scene: { facts: facts(s) },
      options: TYPE_OPTIONS,
      correct: s.best.type,
      explain: `${targets(s.best.type)} Wahrscheinlichkeiten: ${share(s.post)}.${d === 3 ? ' Das Sample ist klein, behandle die Einordnung als Arbeitshypothese.' : ''}`,
    })
  },
}

const modell: DrillType = {
  id: 'm7-modell',
  moduleId: 7,
  title: 'Mental-Model-Update',
  goal: 'Das Default-Modell mit Stats anpassen und sehen, ob die Entscheidung kippt.',
  levels: ['In welche Richtung verschiebt sich die Range?', 'Call oder Fold nach dem Update', 'Mit Sample-Check: anpassen oder beim Default bleiben?'],
  concepts: ['m7-modell'],
  context: 'tournament',
  sources: ['MIT L2'],
  feedbackTemplate: 'Fold. Default 33 % → Call; nach dem Update auf 11 % reicht die Equity nicht mehr.',
  speedTargetMs: 12_000,
  testTimeMs: 60_000,
  async generate(rng, d, env) {
    const def = pick(rng, [25, 30, 35, 40])
    if (d === 1) {
      const hands = pick(rng, [8, 12, 180, 250, 400])
      const seen = pick(rng, [9, 11, 14, 48, 55, 62])
      const small = hands < 20
      const correct = small ? 'same' : seen < def ? 'tighter' : 'wider'
      return choice({
        prompt: `Dein Default: Er pusht hier ${def} % seiner Hände. In ${hands} Händen hat er ${seen} % gespielt. Seine Push-Range ist vermutlich …`,
        scene: { facts: [['Default-Range', `${def} %`], ['Hände', String(hands)], ['Gespielt', `${seen} %`]] },
        options: [
          { id: 'tighter', label: 'enger als im Default' },
          { id: 'wider', label: 'weiter als im Default' },
          { id: 'same', label: 'unverändert, das Sample sagt noch nichts' },
        ],
        correct,
        explain: small
          ? `${hands} Hände sind zu wenig, um das Default-Modell zu verschieben. Erst die Sample Size prüfen, dann anpassen.`
          : `${hands} Hände sind ein brauchbares Sample: Er spielt ${seen} % statt der angenommenen ${def} %, das Modell wird ${seen < def ? 'enger' : 'weiter'}.`,
        concepts: ['m7-modell', 'm7-sample'],
      })
    }
    const ranking = await env.ranking()
    for (let attempt = 0; ; attempt++) {
      const upd = pick(rng, [8, 11, 14, 55, 65, 75])
      const hands = d === 3 ? pick(rng, [9, 12, 15, 150, 220, 400]) : pick(rng, [150, 220, 400])
      const trust = hands >= 100
      const pot = 100 * randRange(rng, 6, 12)
      const push = 100 * randRange(rng, 5, 12)
      const need = potOdds(pot, push)
      const cls = pick(rng, ALL_CLASSES.filter((c) => ranking.equity[c] > 0.5))
      const hero = comboOf(rng, cls)
      const eqOf = async (percent: number): Promise<number> => (await env.equity(hero, rangeCombos(topRange(ranking, percent), [hero[0], hero[1]]), [])).equity
      const eqDef = await eqOf(def)
      const eqUpd = await eqOf(upd)
      const eq = trust ? eqUpd : eqDef
      if ((Math.abs(eqDef - need) < 0.02 || Math.abs(eqUpd - need) < 0.02) && attempt < 40) continue
      // Bevorzugt Spots, in denen das Update die Entscheidung dreht.
      if (eqDef > need === eqUpd > need && attempt < 12) continue
      const correct = eq > need ? 'call' : 'fold'
      const flips = eqDef > need !== eqUpd > need
      return choice({
        prompt: `Ein Gegner geht all-in. Dein Default: Er pusht ${def} % seiner Hände. Stats: In ${hands} Händen hat er ${upd} % gespielt. Call oder Fold?`,
        scene: {
          hands: [{ label: 'Du', cards: [...hero] }],
          facts: [['Pot', num(pot)], ['Sein All-in', num(push)], ['Nötige Equity', pct(need, 1)], ['Default-Range', `${def} %`], ['Stats', `${upd} % in ${hands} Händen`]],
        },
        options: [
          { id: 'fold', label: 'Fold', hotkey: 'f' },
          { id: 'call', label: 'Call', hotkey: 'c' },
        ],
        correct,
        explain: `Du brauchst ${pct(need, 1)} Equity. Gegen die Default-Range (${def} %) hast du ${pct(eqDef, 1)}, gegen ${upd} % sind es ${pct(eqUpd, 1)}. ${
          trust
            ? `${hands} Hände tragen das Update${flips ? ' und es dreht die Entscheidung' : ', die Entscheidung bleibt aber gleich'}.`
            : `${hands} Hände sind zu wenig: Du bleibst beim Default-Modell.`
        }`,
        evLoss: (chosen) => (chosen === null ? undefined : Math.abs(eq * (pot + push) - (1 - eq) * push) / 100),
        concepts: trust ? ['m7-modell'] : ['m7-modell', 'm7-sample'],
      })
    }
  },
}

const exploitQuiz: DrillType = {
  id: 'm7-exploit',
  moduleId: 7,
  title: 'Exploit-Quiz',
  goal: 'Zu jeder Schwäche des Gegners die passende Anpassung kennen und nur an den Rändern anpassen.',
  levels: ['Tendenz → Anpassung', 'Knappe Spots mit Read', 'Auch klare Hände: Wann ändert der Read nichts?'],
  concepts: ['m7-exploit'],
  context: 'cash',
  sources: ['MIT L8'],
  feedbackTemplate: 'Mehr Value-Bets, weniger Bluffs. Schlechtere Hände zahlen aus, und Bluffs kommen nicht durch.',
  speedTargetMs: 6000,
  testTimeMs: 30_000,
  generate(rng, d) {
    const e = pick(rng, EXPLOITS)
    if (d === 1) {
      return choice({
        prompt: `Dein Gegner ${e.read}. Wie passt du dich an?`,
        options: shuffle(rng, EXPLOITS.map((x) => ({ id: x.id, label: x.fix }))),
        correct: e.id,
        explain: e.why,
      })
    }
    // Spots: [Beschreibung, Optionen, Anpassung je Read oder null = Read ist hier egal]
    type Spot = { text: string; hand: RiverKind; options: [string, string]; byRead: Partial<Record<(typeof EXPLOITS)[number]['id'], 0 | 1>>; clear?: 0 | 1; why: string }
    const marginal: Spot[] = [
      { text: 'River: Er bettet, du hältst einen knappen Bluff-Catcher', hand: 'bluffcatcher', options: ['Call', 'Fold'], byRead: { bluff: 0, value: 1 }, why: 'Der Bluff-Catcher ist die Hand am Rand: Blufft er zu viel, wird er zum Call; value-bettet er nur stark, zum Fold.' },
      { text: 'River: Er checkt, du hast nichts. Ein Bluff wäre etwa break-even', hand: 'air', options: ['Bluffen', 'Check'], byRead: { fold: 0, call: 1 }, why: 'Der knappe Bluff ist die Hand am Rand: Foldet er zu viel, wird gebettet; callt er zu viel, nicht.' },
      { text: 'River: Er checkt, du hältst eine knappe Value-Hand', hand: 'thin', options: ['Value-Bet', 'Check'], byRead: { call: 0, fold: 1 }, why: 'Die knappe Value-Bet ist die Hand am Rand: Callt er zu viel, lohnt sie sich; foldet er zu viel, callen nur noch bessere Hände.' },
    ]
    const clear: Spot[] = [
      { text: 'River: Er checkt, du hältst die Nuts', hand: 'nuts', options: ['Value-Bet', 'Check'], byRead: {}, clear: 0, why: 'Klare Value-Hände betten gegen jeden Gegner. Der Read ändert höchstens die Größe, nicht die Entscheidung.' },
      { text: 'River: Er bettet groß, du hältst die zweitschlechteste Hand deiner Range', hand: 'air', options: ['Call', 'Fold'], byRead: {}, clear: 1, why: 'Klare Folds bleiben Folds. Angepasst wird nur an den Rändern der Range.' },
      { text: 'River: Er bettet klein, du hältst ein Full House', hand: 'fullhouse', options: ['Raise', 'Fold'], byRead: {}, clear: 0, why: 'Mit einer klaren Value-Hand wird erhöht, unabhängig vom Read.' },
    ]
    const useClear = d === 3 && rng() < 0.45
    const spot = useClear ? pick(rng, clear) : pick(rng, marginal)
    const read = useClear ? e : pick(rng, EXPLOITS.filter((x) => spot.byRead[x.id] !== undefined))
    const answer = spot.clear ?? spot.byRead[read.id]!
    return choice({
      prompt: `${spot.text}. Dein Read: Er ${read.read}. Was machst du?`,
      // Eine Beispielhand, damit der Begriff ein Gesicht bekommt.
      scene: handScene(riverExample(rng, spot.hand)),
      options: spot.options.map((label, i) => ({ id: String(i), label })),
      correct: String(answer),
      explain: `${spot.why}${useClear ? '' : ` Regel: „Er ${read.read}“ → ${read.fix}.`}`,
    })
  },
}

const levelQuiz: DrillType = {
  id: 'm7-level',
  moduleId: 7,
  title: 'Level-Quiz',
  goal: 'Denk-Level erkennen und genau eine Stufe über dem Gegner spielen.',
  levels: ['Aussage → Level', 'Welches Level spielst du gegen ihn?', 'Der richtige Zug gegen einen Level-1-Spieler'],
  concepts: ['m7-level'],
  context: 'cash',
  sources: ['MIT L5'],
  feedbackTemplate: 'Level 2. Er denkt über die Hand des Gegners nach.',
  speedTargetMs: 6000,
  testTimeMs: 30_000,
  generate(rng, d) {
    const options = LEVELS.map((l) => ({ id: String(l.level), label: `${l.name}: ${l.focus}` }))
    if (d === 1) {
      const l = pick(rng, LEVELS)
      return choice({
        prompt: `Ein Spieler sagt: ${pick(rng, l.says)} Auf welchem Level denkt er?`,
        options,
        correct: String(l.level),
        explain: `${l.name} heißt: ${l.focus}. Level 0: Handwert egal · Level 1: eigene Hand · Level 2: Gegnerhand · Level 3: was der Gegner glaubt, dass du hast.`,
      })
    }
    if (d === 2) {
      const l = pick(rng, LEVELS.slice(0, 3))
      return choice({
        prompt: `Dein Gegner denkt auf ${l.name} („${l.focus}“). Auf welchem Level spielst du gegen ihn?`,
        options,
        correct: String(l.level + 1),
        explain: `Genau eine Stufe darüber: ${LEVELS[l.level + 1].name}. Wer noch höher denkt, überlistet sich selbst: Der Gegner bemerkt die Geschichte gar nicht.`,
      })
    }
    const spots = [
      {
        text: 'Dein Gegner ist eine Calling Machine und schaut nur auf die eigenen Karten. Du hast am River nichts.',
        options: ['Aufgeben: Er denkt nicht darüber nach, was du hast', 'Groß bluffen und den Flush repräsentieren'],
        why: 'Gegen einen Level-1-Spieler zählt nur, was er hält (Level 2). Eine Geschichte, die auf Level 3 spielt, erreicht ihn nicht.',
      },
      {
        text: 'Dein Gegner hält sicher ein Full House. Du überlegst einen sehr großen Bluff.',
        options: ['Lassen: Niemand foldet ein Full House', 'Bluffen: Je größer die Bet, desto eher foldet er'],
        why: 'Zeebo’s Theorem: Niemand foldet ein Full House, egal wie groß die Bet ist.',
      },
      {
        text: 'Dein Gegner achtet nur auf seine eigene Hand und callt mit jedem Paar. Du hältst Top Pair mit gutem Kicker.',
        options: ['Auf drei Straßen für Value betten', 'Checken, um Schwäche vorzutäuschen'],
        why: 'Eine Stufe über ihm heißt: Womit callt er? Mit fast jedem Paar, also für Value betten. Täuschungen setzen einen Gegner voraus, der über deine Hand nachdenkt.',
      },
      {
        text: 'Dein Gegner liest Hände aufmerksam und foldet, wenn deine Linie stark aussieht (Level 2). Die River-Karte bringt den Flush, den deine Bets ankündigen, du hast ihn aber nicht.',
        options: ['Bluffen: Er überlegt, was du hältst, und kann folden', 'Aufgeben: Ein Bluff lohnt sich gegen niemanden'],
        why: 'Gegen einen Level-2-Spieler spielst du Level 3: Was glaubt er, dass du hast? Deine Linie repräsentiert den Flush, und er kann eine Hand weglegen.',
      },
      {
        text: 'Ein neuer Spieler, der bisher nur mit starken Händen gesetzt hat, bettet am River plötzlich groß. Du hältst ein mittleres Paar.',
        options: ['Ihm glauben und folden: Er setzt nach der Stärke seiner eigenen Hand', 'Callen: Er repräsentiert nur etwas'],
        why: 'Ein Level-1-Spieler setzt, was er hat. „Er repräsentiert nur“ unterstellt ihm Level 3. Eine Stufe über ihm fragst du nur: Was hält er?',
      },
      {
        text: 'Dein Gegner spielt jede Hand, egal welche, und callt jede Bet (Level 0). Du hältst Top Pair.',
        options: ['Für Value betten: Dein Handwert entscheidet', 'Einen Bluff für später aufbauen'],
        why: 'Eine Stufe über Level 0 ist Level 1: Spiele den Wert deiner eigenen Hand. Mehr braucht es gegen diesen Gegner nicht.',
      },
    ]
    const s = pick(rng, spots)
    return choice({
      prompt: `${s.text} Was ist der richtige Zug?`,
      options: shuffle(rng, s.options.map((label, i) => ({ id: i === 0 ? 'ok' : 'no', label }))),
      correct: 'ok',
      headline: s.options[0],
      explain: s.why,
    })
  },
}

const bankroll: DrillType = {
  id: 'm7-bankroll',
  moduleId: 7,
  title: 'Bankroll-Rechner',
  goal: 'Bankroll-Regeln, Kelly und Gewinnraten sicher anwenden.',
  levels: ['Mindest-Bankroll je Spielform', 'Kelly bei 1 : 1', 'Gewinnrate, ROI und passendes Limit'],
  concepts: ['m7-bankroll'],
  context: 'cash',
  sources: ['MIT L5', 'MIT L1'],
  feedbackTemplate: '2.000 $. 20 Buy-ins × 100 $.',
  speedTargetMs: 8000,
  testTimeMs: 40_000,
  generate(rng, d) {
    if (d === 1) {
      const buyin = pick(rng, [5, 10, 25, 50, 100, 200])
      const kind = pick(rng, ['nlCash', 'sng', 'mtt', 'limit'] as const)
      const b = BANKROLL[kind]
      if (kind === 'mtt') {
        return numeric({
          prompt: `Du spielst Multi-Table-Turniere mit ${buyin} $ Buy-in. Welche Bankroll brauchst du (2 % Risk of Ruin)?`,
          unit: '$',
          hint: 'Jeder Wert in der empfohlenen Spanne zählt',
          answer: 75 * buyin,
          tolerance: 25 * buyin,
          format: () => `${num(50 * buyin)} bis ${num(100 * buyin)} $`,
          explain: `Für Multi-Table-Turniere nennt der MIT-Kurs ${BANKROLL.mtt.units} bis ${BANKROLL.mtt.unitsMax} Buy-ins: ${BANKROLL.mtt.units} × ${buyin} $ bis ${BANKROLL.mtt.unitsMax} × ${buyin} $. Turniere schwanken am stärksten.`,
        })
      }
      const what = kind === 'limit' ? `Limit Hold'em mit ${buyin} $ Big Bet` : `${b.label} mit ${buyin} $ Buy-in`
      return numeric({
        prompt: `Du spielst ${what}. Welche Bankroll brauchst du mindestens (2 % Risk of Ruin)?`,
        unit: '$',
        answer: b.units * buyin,
        tolerance: 0,
        nearTolerance: b.units * buyin * 0.1,
        explain: `${b.label}: ${b.units} ${b.unit}. ${b.units} × ${buyin} $ = ${num(b.units * buyin)} $.`,
      })
    }
    if (d === 2) {
      const p = pick(rng, [52, 55, 58, 60, 65, 70, 75])
      return numeric({
        prompt: `Du gewinnst eine Wette mit ${p} % Wahrscheinlichkeit, Auszahlung 1 : 1. Welchen Anteil deiner Bankroll setzt du nach Kelly?`,
        unit: '%',
        answer: Math.round(kelly(p / 100) * 1000) / 10,
        tolerance: 0.5,
        nearTolerance: 3,
        explain: `Kelly bei 1 : 1: Gewinnchance − Verlustchance = ${p} % − ${100 - p} % = ${num(kelly(p / 100) * 100)} %. Mehr zu setzen erhöht das Risiko, pleitezugehen, ohne den Gewinn zu steigern.`,
      })
    }
    const kind = randRange(rng, 0, 2)
    if (kind === 0) {
      const hands = 1000 * pick(rng, [5, 8, 10, 12, 20, 25])
      const rate = pick(rng, [-3, 2, 4, 5, 6, 8])
      const won = (rate * hands) / 100
      return numeric({
        prompt: `Bei Blinds von 0,50 $/1 $ hast du in ${num(hands)} Händen ${signedUsd(won)} erzielt. Wie hoch ist deine Winrate in $ pro 100 Hände?`,
        unit: '$ pro 100 Hände',
        hint: 'Verluste mit Minus eingeben',
        answer: rate,
        tolerance: 0.2,
        nearTolerance: 1,
        format: (x) => `${signedUsd(x)} pro 100 Hände`,
        explain: `${signedUsd(won)} / ${num(hands)} Hände × 100 = ${signedUsd(rate)} pro 100 Hände. Bei 1 $ Big Blind sind das ${bigBlinds(rate)} pro 100 Hände, der Benchmark online liegt bei ${BENCHMARK.onlineBbPer100}. Selbst ${num(hands)} Hände sind noch ein kleines Sample.`,
      })
    }
    if (kind === 1) {
      const buyin = pick(rng, [10, 20, 50])
      const games = pick(rng, [20, 40, 50, 100])
      const roi = pick(rng, [-10, 10, 15, 20, 30, 40])
      const paid = Math.round(buyin * games * (1 + roi / 100))
      return numeric({
        prompt: `Du hast ${games} Turniere zu je ${buyin} $ gespielt und insgesamt ${num(paid)} $ ausgezahlt bekommen. Wie hoch ist dein ROI?`,
        unit: '%',
        hint: 'Verluste mit Minus eingeben',
        answer: roi,
        tolerance: 1,
        nearTolerance: 4,
        format: (x) => `${signed(x, 0)} %`,
        explain: `Einsatz ${games} × ${buyin} $ = ${num(games * buyin)} $. Gewinn ${num(paid - games * buyin)} $. ROI = ${num(paid - games * buyin)} / ${num(games * buyin)} = ${signed(roi, 0)} %. Benchmark: MTT ${pct(BENCHMARK.mttRoi)}, SnG ${pct(BENCHMARK.sngRoi)}.`,
      })
    }
    const roll = 100 * pick(rng, [5, 10, 20, 30, 50, 100])
    return numeric({
      prompt: `Deine Bankroll ist ${num(roll)} $. Bis zu welchem Buy-in darfst du No-Limit Cash spielen (2 % Risk of Ruin)?`,
      unit: '$',
      answer: roll / BANKROLL.nlCash.units,
      tolerance: 0,
      nearTolerance: roll / BANKROLL.nlCash.units / 5,
      explain: `${BANKROLL.nlCash.units} Buy-ins müssen in die Bankroll passen: ${num(roll)} $ / ${BANKROLL.nlCash.units} = ${num(roll / BANKROLL.nlCash.units)} $. Die Bankroll gilt mark-to-market: Nach Verlusten sinkt auch das Limit.`,
    })
  },
}

export const drills: DrillType[] = [profiling, modell, exploitQuiz, levelQuiz, bankroll]
export const tools: NonNullable<ModuleDef['tools']> = [
  { title: 'Bankroll-Rechner', description: 'Spielform und Buy-in eingeben: Mindest-Bankroll und Kelly-Anteil ablesen.', route: '/rechner/bankroll' },
]
