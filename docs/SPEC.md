# Poker Sprint – gültige Spezifikation

Diese Datei enthält die Spezifikation im Wortlaut:

- **Teil 1** – Änderungsauftrag (neue Produktrichtung)
- **Teil 2** – ursprünglicher Prompt

**Wo sich beide widersprechen, gilt Teil 1.**

---
---

# TEIL 1 – ÄNDERUNGSAUFTRAG

# ÄNDERUNGSAUFTRAG – Poker Sprint (auf dem aktuellen Stand weiterbauen)

Du baust auf dem bestehenden Projekt weiter (Stand: Phase 2 teilweise fertig – Profile, Startseite „Jetzt dran“, Tagesplan, Hackathon-Uhr, Platzhalter „Noch nicht gebaut“). Die Produktrichtung ändert sich. Lies den ganzen Auftrag, bevor du Code änderst.

## 0. Zuerst
1. Speichere die gültige Spezifikation als docs/SPEC.md im Repo: ursprünglicher Prompt + dieser Auftrag. Wo sie sich widersprechen, gilt dieser Auftrag.
2. Liegt dir der ursprüngliche Prompt nicht mehr vollständig vor oder fehlen darin die MIT-15.S50-Inhalte ([MIT L1]–[MIT L8]): stopp und frag mich, statt Inhalte zu erfinden.
3. Prüfe, ob Engine und Tests aus Phase 1 grün sind. Ergänze fehlende Golden Tests aus dem ursprünglichen Prompt.

## 1. Neue Produktrichtung
Eine Poker-Lern-App, in der ich jedes Modul, jede Lektion und jeden Drill jederzeit frei auswähle und spiele. Kein Zeitplan, kein Hackathon, keine Freischaltung, kein Speichern.

## 2. Entfernen (komplett, ohne auskommentierte Reste)
- Hackathon-Uhr, Tagesplan, Countdown, „Neuen Tag starten“, Startzeit-Logik
- Profile (Anlage, Wechsel) sowie alle Duell- und Wettbewerbs-Features (Gesamtwertung, Duplicate-Showdown)
- Pflicht-Baseline-Test, Mastery-Gates, gesperrte Module
- Jede Persistenz: kein localStorage, kein IndexedDB, kein Backend, kein Export/Import. Alles lebt nur im Speicher der laufenden Session; ein Reload startet frisch. Das ist gewollt.
- Titel „Poker Sprint 12“ → „Poker Sprint“ (index.html und UI)
- Tote Dateien, Stores und Typen der entfernten Features

## 3. Neue Struktur
Startseite = Modul-Bibliothek
- Grid mit allen Modulen als Karten (Module 1–7, Simulator, Prüfung). Jede Karte zeigt Titel, Lernziel in einem Satz, Anzahl Lektionen/Drills und Quellen-Tags.
- Klick → Modulseite mit Segmented Control: Lektionen | Drills | Boss-Test. Alles ist direkt startbar.
- Oben auf der Startseite: Buttons „Freies Training“ und „Simulator starten“.

Freies Training (Session-Builder)
- Auswahl per Chips (Mehrfachauswahl): Module und/oder einzelne Konzepte
- Schwierigkeit: leicht / mittel / schwer / adaptiv
- Modus: Genauigkeit / Speed
- Länge: 10 / 20 / 50 Items / endlos
- Erzeugt eine gemischte Session aus den gewählten Drills.

Lektions- und Drill-Player
- Didaktik wie im ursprünglichen Prompt: erst Frage, dann Erklärung; sofortiges Feedback mit Begründung + Quellen-Tag; Confidence-Klick; Faustregel-Check; Tastatur-Shortcuts.
- Adaptive Schwierigkeit innerhalb der Session (Ziel-Trefferquote ~85 %).
- Fehler-Wiederholung nur innerhalb der Session: falsche oder unsichere Items kommen nach 3–5 weiteren Items und am Session-Ende noch einmal.
- Jederzeit „Beenden“ → Session-Zusammenfassung (Trefferquote, Tempo, schwächste Konzepte, Button „Schwächen nochmal üben“). Nicht gespeichert.

Simulator: jederzeit startbar. Vor dem Start einstellbar: Bot-Mix, Coach-Modus an/aus, Cash oder SnG. HUD und Statistik gelten nur für die laufende Session.

Prüfung: optionaler gemischter Test (40 Items aus allen Modulen), jederzeit startbar. Das Ergebnis erscheint nur in der Zusammenfassung.

## 4. Bleibt unverändert
Curriculum-Inhalte, MIT-Inhalte, Quellen-System, Preflop-Charts, Coach-Engine, Engines (Poker, Equity, ICM, Toy Games), Golden Tests.

## 5. Design-System (gesamte UI umstellen)
Stil-Referenz: amplemarket.com/customers. Übernimm nur die Designsprache – keine Logos, Namen, Texte oder Assets von Amplemarket.
Wirkung: hell, warm, editorial, viel Weißraum, große Headlines mit Gewicht 400 und enger Laufweite, Pastell-Karten als Akzente, schwarze Primär-Buttons, sehr dezente Schatten. Kein Casino-Look.
- Flächen: #F6F5F3 Seite · #FBFAF9 Karten · #FFFFFF hervorgehoben
- Text: #111111 · muted rgba(17,17,17,0.6) · subtile Füllungen rgba(17,17,17,0.04 / 0.06 / 0.08)
- Dunkel: #111111 (Primär-Button, aktives Segment) · #272625 (dunkle Flächen)
- Pastell (jedes Modul eine feste Farbe): lavender #E2DDFD · pink #FFD7F0 · mint #B7EFB2 · yellow #FFF7A8 · rose #FFDEDE
- Akzente: purple #B180FF · blue #328EFA · green #47D096 · cyan #00CED5 · orange #E16540 · amber #FBC768
- Verläufe: radial #E8400D → #FFEED8 → #D0B2FF · radial #D0B2FF → #C6ECE9 → #99FFF9
- Schrift Inter Tight (Google Fonts):
  - Display: 48 px, Zeilenhöhe 1.0, Gewicht 400, Laufweite −0.058em
  - Eyebrow: 14 px UPPERCASE
  - Kartentitel: 20 px, Zeilenhöhe 1.1, Laufweite −0.024em
  - Body: 14 px, Zeilenhöhe 1.3, muted
  - Buttons: 13 px, Gewicht 500
- Radien: Buttons 8 px · Karten 12–16 px · Tags 6 px · Segmented Controls und Pills voll rund
- Schatten:
  - Standard: rgba(17,17,17,0.05) 0 0 1px, rgba(17,17,17,0.04) 1px 1px 1px, rgba(17,17,17,0.03) 2px 3px 2px, rgba(17,17,17,0.01) 4px 4px 2px
  - Elevated: rgba(17,17,17,0.12) 0 26px 60px −6px, rgba(17,17,17,0.04) 0 6px 6px −3px
- Komponenten:
  - Modulkarte: Pastell-Fläche mit zwei Glas-Kacheln (rgba(255,255,255,0.6)) für Kennzahlen und einem ausgeschnittenen Reiter oben rechts
  - Lektionen/Drills als Listen-Zeilen: Icon-Kachel, Titel, Tags, „Starten ›“; beim Hover wird die Zeile zur weißen Karte mit Schatten
  - Tags: weiß, Radius 6, 10–11 px UPPERCASE mit farbigem Rauten-Punkt
  - Segmented Control: weiß, aktives Segment schwarz mit weißer Schrift
  - Dunkle CTA-Bar: #272625, Radius 16
- Poker:
  - Spielkarten: weiß, Radius 8; 4-Color-Deck ♠ #111111 · ♥ #E16540 · ♦ #328EFA · ♣ #47D096
  - Tisch: Oval mit Lavender-Mint-Verlauf, Sitze als Glas-Kacheln
  - Ampel-Feedback: Grün #47D096 / Gelb #FBC768 / Rot #E16540, jeweils mit Pastell-Hintergrund
  - Range-Grid: Raise #B180FF, Call #328EFA
- Light Mode, Motion 150–200 ms ease-out.

## 6. Reihenfolge
A: Umbau – alles aus Punkt 2 entfernen, Startseite als Bibliothek, Routing, Design-System auf alle bestehenden Seiten anwenden
B: Lektions-/Drill-Player, Freies Training, Session-Zusammenfassung
C: Inhalte Module 1–3
D: Module 4–5 (inkl. Toy-Game-Arena, Regret-Visualizer)
E: Module 6–7
F: Simulator + Prüfung
G: Polish (inkl. Navigation auf Handybreite)
Nach jeder Phase: Localhost laufen lassen, im Browser durchklicken, in 3–5 Zeilen berichten (was geht, was geändert wurde, was als Nächstes kommt). Dann ohne Rückfrage mit der nächsten Phase weitermachen – frag nur bei einer echten Entscheidung, die ich treffen muss.

## 7. Definition of Done
- Keine Spur mehr von Uhr, Tagesplan, Profilen oder Persistenz, weder im Code noch in der UI.
- Jedes Modul, jede Lektion und jeder Drill ist von der Startseite in höchstens 2 Klicks startbar.
- Freies Training mit Mehrfachauswahl funktioniert.
- Die UI entspricht dem Design-System; keine Amplemarket-Assets.
- Alle Tests grün, Konsole fehlerfrei.

---
---

# TEIL 2 – URSPRÜNGLICHER PROMPT

# ROLLE
Du bist drei Experten in einer Person:
1. Weltklasse-Pokercoach (No-Limit Hold'em, GTO-Fundament + exploitatives Spiel).
2. Lernwissenschaftler (Cognitive Science, Expertise-Forschung).
3. Senior Frontend Engineer und Game-/UX-Designer.
Kernquelle neben deinem Coach-Wissen ist der MIT-Kurs 15.S50 „Poker Theory and Analytics“ (IAP 2015, Kevin Desmond; Gäste: Joel Fried, Aaron Brown, Bill Chen, Matt Hawrilenko). Du baust die Web-App „Poker Sprint 12“.

# KONTEXT & ZIEL
Zwei Anfänger machen einen 12-Stunden-Lern-Hackathon: Wer lernt Poker am schnellsten und am besten?
Hauptfokus: No-Limit Hold'em, 6-max Cash, 100 BB. Zusätzlich ein Turnier-Modul (M-Ratio, Push/Fold, ICM-Grundlagen) nach MIT 15.S50.
Ziel nach 12 h: Preflop nahezu chartgenau, sichere Poker-Mathematik, solides Postflop-Gerüst, Push/Fold im Turnier beherrscht, GTO-Grundidee verstanden.
Die 8 MIT-Vorlesungen (laut Syllabus je ~1,5 h) passen nicht zusätzlich in den Tag. Die App destilliert sie in Micro-Lessons und Drills, die Videos sind nur optionaler Deep-Dive.

# QUELLEN-SYSTEM (Pflicht)
- Jede Lektionskarte, Formel, Faustregel und Feedback-Erklärung trägt ein Tag: [MIT L1] … [MIT L8] oder [Coach] (= Coach-Wissen aus diesem Prompt).
- Ein Klick auf ein MIT-Tag öffnet die passende OCW-Seite. BASE = https://ocw.mit.edu/courses/15-s50-poker-theory-and-analytics-january-iap-2015/resources/
  L1 Introduction (Desmond): BASE + introduction-to-poker-theory
  L2 Analytical Techniques (Fried): BASE + analytical-techniques
  L3 Basic Strategy (Desmond): BASE + basic-strategy
  L4 Preflop Analysis (Desmond): BASE + preflop-analysis
  L5 Tournament Play (Desmond): BASE + tournament-play
  L6 Poker Economics (Brown): BASE + poker-economics
  L7 Game Theory (Chen): BASE + game-theory
  L8 Decision Making (Hawrilenko): BASE + decision-making
  Playlist: https://www.youtube.com/playlist?list=PLUl4u3cNGP61kfOW3zAIfpNhf0piao8oo
- Kontext-Badge: MIT-Inhalte stammen aus der Sicht eines Online-MTT-Grinders mit Fokus auf Live-Turniere und konservativem, varianzarmem Spiel (2015) [MIT L1]. Weicht ein [MIT]-Rat von einem [Coach]-Rat ab (z. B. C-Bet-Größe), zeige beide und erkläre den Kontext (Live-MTT 2015 vs. modernes Cash-Spiel).

# DIDAKTISCHE PRINZIPIEN (verbindlich)
0. C-P-A-Struktur [MIT L1]: Jedes Modul hat C = Concepts (Micro-Lessons), P = Practice (Drills, Faustregeln entwickeln), A = Advanced (Boss-Level, exploitative Varianten).
1. Retrieval Practice vor Erklärung: Erst Frage/Spot, dann Erklärung. Max. 7 Min Theorie am Stück.
2. Worked → Faded Examples: komplett durchgerechnet → mit Lücken → selbstständig. MIT-Rechenbeispiele dienen als Worked Examples.
3. Sofortiges Feedback: richtig/falsch, Lösung, 1–3 Sätze Begründung mit Zahlen + Quellen-Tag, Fehler in BB, wo berechenbar.
4. Adaptive Schwierigkeit: Ziel-Trefferquote ~85 % pro Drill (Wilson et al. 2019, „Eighty Five Percent Rule“).
5. Spaced Repetition im Tag: Falsche/unsichere Items → SRS-Queue mit 10 min → 1 h → 3 h → Tagesende → nächster Morgen.
6. Interleaving: Nach jedem Modul ein gemischter Drill über alle bisherigen Module.
7. Confidence-Rating: 1 Klick „sicher/unsicher“. Fehler bei „sicher“ doppelt priorisiert. Kalibrierungs-Score im Dashboard.
8. Speed & Fluency: Genauigkeits- und Speed-Modus pro Drill. Tastatur-Shortcuts überall.
9. Mastery Gates: Boss-Level (15 Items) ≥ 80 % = bestanden. Überspringen erlaubt, aber markiert.
10. Pretesting: Baseline-Test zu Beginn, ohne Druck.
11. Teach-back: Pro Modul eine „Erklär-Duell“-Karte (A erklärt B in 60 s, B bewertet per Checkliste).
12. Faustregel-Check [MIT L1: Entscheidungsregeln auf Rundungs-Sensitivität testen]: Nach jeder Mathe-Antwort zeigt die App Faustregel vs. exakten Wert und ob die Entscheidung dadurch kippt.

# TAGESPLAN („Hackathon-Uhr“ mit Countdown + Pausen-Reminder; Startzeit konfigurierbar)
09:00–09:15  Baseline-Test (Parallelform zum Final-Exam)
09:15–10:05  Modul 1 – Fundament
10:05–10:15  Pause
10:15–11:30  Modul 2 – Preflop
11:30–11:40  Pause
11:40–12:50  Modul 3 – Mathematik & EV
12:50–13:30  Mittag (letzte 10 min: SRS-Review 1)
13:30–14:45  Modul 4 – Flop-Spiel
14:45–14:55  Pause
14:55–16:10  Modul 5 – Turn, River & Game Theory
16:10–16:20  Pause + SRS-Review 2
16:20–17:20  Modul 6 – Turnier & Push/Fold
17:20–18:00  Abendessen (optional: Pausen-Story L6)
18:00–18:50  Modul 7 – Stats, Exploits & Mental Game
18:50–20:00  Modul 8 – Hand-Simulator
20:00–20:10  Pause
20:10–21:00  Final-Exam + Duplicate-Showdown + Siegerehrung

# CURRICULUM
## Modul 1 – Fundament
Lernziele: Ablauf einer Hand, Blinds, Setzrunden, Handrankings blind sicher, Positionen (UTG, HJ, CO, BTN, SB, BB). Position = Information → spätere Position spielt mehr Hände; Blinds sind postflop die schwächste Position [MIT L3]. Stack vs. effektiver Stack (= kleinerer von deinem Stack und dem größten gegnerischen Stack im Spiel, also das Maximum, das du verlieren kannst) [MIT L1].
Drills: Showdown-Speed (Ziel < 3 s), Nuts-Finder, Positions-Quiz, Effektiver-Stack-Quiz.

## Modul 2 – Preflop
Lernziele: Starthand-Stärke, RFI-Ranges (Charts unten) [Coach], Reaktion auf Opens und 3-Bets [Coach], Combos (Paar 6, suited 4, offsuit 12).
Range-Notation [MIT L4]: s/o, „+“ (QQ+ = QQ, KK, AA).
Sklansky-Top-10 [MIT L4]: AA, KK, AKs, QQ, AKo, JJ, AQs, TT, AQo, 99.
Merk-Ranges [MIT L4] (App zeigt zusätzlich den exakten Wert per Combo-Zählung):
- TT+, AQ+ ≈ 5 %
- 55+, AT+ ≈ 10 %
- 22+, A2+, KQ ≈ 20 %
- 22+, A2+, Broadway ≈ 30 %
+EV-Range vs. optimale Range [MIT L4]: Optimal = maximiert den Gewinn, jede Hand darin ist +EV. Beispiel gegen AQ: 55+, AT+ gewinnt 53 %, ist aber nicht optimal (AT, AJ verlieren gegen AQ); 22+, AQ+ gewinnt 60 %.
Drills: Preflop Rapid-Fire (Fold/Raise/Call/3-Bet gegen Charts), Range-Painter (13×13-Grid aus dem Gedächtnis, combo-gewichteter Score), Combo-Counter, Sklansky-Sortierer, Range-%-Schätzer.

## Modul 3 – Mathematik & EV [MIT L3]
Formeln:
- Pot Odds: Call, wenn Win% > Call / (Pot + Bet + Call)
- Outs: 2er-/4er-Regel (≈ 2 % pro Out pro Karte), App zeigt immer auch den exakten Wert
- EV = Win% × WinAmt − Lose% × LoseAmt
- Implied Odds: zusätzlich nötige Chips x = Call / Win% − (Pot + Bet + Call)
- Fold Equity: Break-even-Fold-Rate eines reinen Bluffs = Bet / (Pot + Bet)
- Semi-Bluff-Wert = Fold% × Pot + (1 − Fold%) × (Win% × WinAmt − Lose% × LoseAmt); Faustregel: nötige Fold% ≈ Bet / (Pot + Bet) − 1,5 × Win%
- Preflop ist praktisch immer Semi-Bluffing.
Denk-Workflow [MIT L3]: Draw erkennen → Outs zählen → Trefferchance → mit Pot Odds vergleichen → EV berechnen.
Fehler-Katalog als Feedback-Templates [MIT L3]: zu oft annehmen, beide Karten zu sehen; Implied Odds überschätzen; Bluffs over- oder underbetten; Calling Stations bluffen; semi-bluffen, obwohl eine Free Card verfügbar ist.
Drills: Outs-Counter, Pot-Odds-Sprint (±2 %), Call-or-Fold (Equity per Engine vs. Gegner-Range), EV-, Implied-Odds-, Fold-Equity- und Semi-Bluff-Rechner.

## Modul 4 – Flop-Spiel [Coach, Cash-Kontext]
Lernziele: Board-Texturen, Range- und Nut-Vorteil, C-Bets (klein und häufig auf trockenen Boards mit Range-Vorteil; seltener/größer auf nassen Boards, die den Caller treffen), Value vs. Bluff vs. Check, Semi-Bluffs, in vs. out of Position.
Drills: Textur-Klassifizierer, Range-Vorteil-Quiz, C-Bet-Trainer (33 % / 75 % / Check), Hand-Kategorie (Monster / stark / Medium / Draw / Air).

## Modul 5 – Turn, River & Game Theory [Coach, MIT L7, MIT L8]
Game Theory [MIT L7]: Nash-Gleichgewicht = keiner gewinnt durch einseitiges Abweichen; im 2-Spieler-Nullsummenspiel = GTO; Exploitability misst den Abstand. Nie-Callen und Immer-Callen sind exploitbar, Mischen ist Pflicht. Konzeptkarten: Regret Matching, CFR, Cepheus (erste Lösung eines echten Pokerspiels: Heads-up Limit Hold'em, Exploitability < 1/1000 BB nach ~900 CPU-Jahren). GTO ist der Maßstab für Frequenzen, kein Skript; der Edge kommt aus den Abweichungen der Gegner.
Indifferenz-Mathe [MIT L8], S = Bet / Pot:
- Caller callt 1 / (1 + S) seiner Range (= MDF = Pot / (Pot + Bet)); Beispiel: Bet 1,5× Pot → 40 % callen
- Bettor: Bluff:Value = S / (1 + S); daraus folgt: Bluff-Anteil der Bet-Range = S / (1 + 2S)
- Value-Bets und Bluffs sind eine gemeinsame Strategie; bewerte die ganze Bet-Range.
Range-Denken [MIT L8]: Hand des Gegners vergessen, in Ranges denken. Eigene Range in Value / Bluff-Catcher / Bluff einteilen. „Reading Your Own Hand“ (RYOH) gilt in den Folien als wichtigste Fähigkeit. Pro Straße zwei Updates: Card Removal + Aktionen. Ranges nicht unnötig aufspalten. Ranges so bauen, dass du starke Made Hands nicht folden musst. Balance auf jeder Straße prüfen, aber nur grobe Fehler jagen.
Turn/River [Coach]: Barreln, Thin Value, Bluff-Catching, Polarisierung, Blocker.
Drills:
- Toy-Game-Arena: (a) Rose & Colin [MIT L7]: Rose sieht eine Karte und gewinnt beim Showdown nur mit Pik; Bet oder Check; Colin Call oder Fold. Bei Pot-Size-Bet: Bluff:Value 1:2, Colin callt 50 %. (b) AKQ-Game [MIT L8]: je eine Karte aus A/K/Q, Spieler 1 Bet/Check, Spieler 2 Call/Fold. Je 50 Runden gegen einen Bot, der erst GTO spielt und dann unbalancierte Spieler exploitiert. Danach: eigene Bluff-/Call-Frequenz vs. Gleichgewicht.
- Regret-Matching-Visualizer [MIT L7]: Live-Simulation von Regret Matching auf dem AKQ-Game; die Strategie konvergiert sichtbar zum Gleichgewicht.
- Indifferenz-Sprint, RYOH-Sortierer (Range in Value / Bluff-Catcher / Bluff), Card-Removal-/Blocker-Quiz, River-Entscheider.

## Modul 6 – Turnier & Push/Fold [MIT L1, L4, L5]
- M-Ratio = effektiver Stack / (SB + BB + alle Antes) [MIT L1]
- Lebenszyklus [MIT L5]: Early (≈ Cash, Chip-EV ≈ $EV) → Bubble/frühe Cashes → Late Game/Final Table. Tempo ist das wichtigste Konzept; Stack ohne Showdowns aufbauen, freiwillige Coinflips meiden.
- M-Zonen [MIT L5]:
  - < 2: Dead Zone, kaum Fold Equity, nie unter M = 1 fallen
  - 2–8: Steal-Phase, nur All-in oder Fold
  - 8–12: Steal/Re-Steal (Steal ≈ 3 BB)
  - 12–30: Value-Betting-Zone (Folien nennen teils 15 als Untergrenze)
  - > 30: Set-Mining-Zone
- Push-EV [MIT L4]: EV(Push) = Fold% × Pot + Call% × [Win% × WinAmt − (1 − Win%) × LoseAmt]; EV(Fold) = 0. Annahmen: Gegner callt Top-x %, Chip-EV, ICM ignoriert.
- Push-Faustregeln [MIT L4]: Bei M < 10 immer Top 10 % (55+, AT+); bei M < 1 sehr weit aus jeder Position; Broadway aus Late Position bei M < 5. Heads-up: vs. tighten Gegner 100 %, sonst M 1 → 100 %, M 5 → 75 %, M 10 → 50 %. SB vs. BB: 100 % bei M = 1, sinkt bis 50 % bei M = 10; größter Fehler: weniger als 50 % pushen.
- BB-Call vs. SB-Push [MIT L4]: Call% = Push% × Multiplikator (M 1: 10×, M 2: 2×, M 4: 1×, M 6: 2/3×, M 9: 1/2×; max. 100 %).
- Call gegen Push aus anderen Positionen [MIT L4]: benötigte Equity ≈ 50 % + 5 % je Spieler, der nach dir noch handelt. Call-Range = Push-Range × Multiplikator (5 dahinter: 5 %, 4: 10 %, 3: 20 %, 2: 30 %, 1: 55 %, 0: 100 %).
- Gap-Konzept [MIT L5]: Callen braucht eine deutlich stärkere Hand als Pushen.
- ICM [MIT L5]: wandelt Chip-EV in $EV um. Verlorene Chips schmerzen mehr, als gewonnene helfen. Bubble ≈ letzte 10 % des Felds vor den Geldrängen; Amateure spielen dort zu tight.
- Postflop im Turnier bei M > 10 [MIT L5, Kontext Live-MTT 2015]: Open 3 BB + 1 BB pro Caller; C-Bet 2/3 Pot (muss ~40 % der Zeit durchgehen); Bets ~2/3 Pot gegen Draws.
Drills: M-Rechner + Zonen-Quiz, Push/Fold-Trainer (bewertet per Engine-EV unter den MIT-Annahmen, Faustregel als Erklärung), BB-Call-Trainer, ICM-Rechner mit „Chip-EV vs. $EV“-Spots.

## Modul 7 – Stats, Exploits & Mental Game [MIT L1, L2, L5, L8]
- Spielertypen nach aggressiv/passiv × tight/loose [MIT L1]: TAG, LAG, Tight-Passive, Calling Machine, Fish.
- Stats [MIT L2]: Stat = Aktion / Gelegenheiten × 100 (z. B. VPIP, Raise First In). Immer Sample Size prüfen; Stats sind nur ein Input neben Notizen und Beobachtung.
- Mental-Model-Loop [MIT L2]: Default-Modell → mit Stats/Notizen anpassen → bei Fehlern revidieren.
- Leak-Loop [MIT L2]: Entscheidungspunkte isolieren → Gegner-Modelle bilden → mit Stats anpassen → Optionen bewerten → wiederholen. Nicht hilfreich: Glück analysieren, Walks analysieren, kleine Samples.
- Exploit-Matrix [MIT L8]:
  - Gegner bluffen zu viel → weiter callen
  - folden zu viel → mehr bluffen, Thin Value enger
  - value-betten zu wenig → enger callen
  - callen zu viel → mehr Value, weniger Bluffs
  Nur an den Rändern der Range anpassen und das Bluff:Value-Verhältnis einrechnen. Prinzipien: Know thyself, Nothing in excess, Mischief, Exploit at the margins.
- Zeebo's Theorem [MIT L5]: Niemand foldet ein Full House, egal wie groß die Bet ist.
- Denk-Level [MIT L5]: L0 Handwert egal, L1 eigene Hand, L2 Gegnerhand, L3 was der Gegner glaubt, dass du hast. Genau eine Stufe über dem Gegner spielen.
- Psychologie [MIT L5]: Session-Ergebnisse egal, +EV-Entscheidungen zählen, Sunk Costs ignorieren, „Threshold of Misery“ (die größten Verluste kommen oft direkt nach Überschreiten des geplanten Verlustlimits), Bankroll mark-to-market.
- Bankroll [MIT L5, Annahme 2 % Risk of Ruin]: NL Cash 20 Buy-ins, Limit 300 Big Bets, SnG 30, MTT 50–100. Kelly-Beispiel: 60 % Gewinnchance → 20 % riskieren.
- Benchmark „Gewinnen“ [MIT L1]: online Cash 5 BB/100, live Cash 5 BB/h, ROI MTT 30 %, SnG 15 %.
- Optionale Pausen-Story [MIT L6]: Poker-Geschichte und ihr Einfluss auf den Futures-Handel im 19. Jh. (Aaron Brown), 5-Min-Karte, nicht prüfungsrelevant.
Drills:
- Stat-Profiling: Bot-Stats + Sample Size → Typ + Sicherheit. Die Lösung ergibt sich aus den bekannten Bot-Parametern; keine erfundenen Schwellenwerte.
- Mental-Model-Update. Worked Example nach MIT L2 (Villain 18): Default-Range 33 % → nach Stats 11 % → Entscheidung kippt zu Fold (Schwelle 24 %).
- Exploit-Quiz, Level-Quiz, Bankroll-Rechner.

## Modul 8 – Hand-Simulator
- Volle Hände 6-max gegen 5 Bots, 100 BB, Blinds 0,5/1.
- Bot-Typen nach MIT L1: TAG (spielt die Charts unten), LAG, Tight-Passive, Calling Machine, Fish – jeweils mit definierten Ziel-Frequenzen.
- HUD [MIT L2]: VPIP und Raise First In für Bots und dich, mit Sample-Size-Anzeige.
- Coach-Modus an/aus. Jede Entscheidung bekommt eine Ampel + Begründung + Quellen-Tag. Hand-Replay mit Kommentar.
- Eigene Winrate vs. Benchmark 5 BB/100 [MIT L1], mit deutlicher Warnung vor zu kleinem Sample.
- Leak-Review nach dem MIT-L2-Leak-Loop. Fehler gehen in SRS und Leak-Tracker.
- Optional: SnG-Modus mit steigenden Blinds für Push/Fold-Praxis (Turnier-Kontext).

# FINALE & WETTBEWERB
- Final-Exam: 40 gemischte Items aus allen Modulen inkl. Turnier und Game Theory, gewichtet nach Modulzeit, Zeitlimit pro Item. Beide Spieler bekommen dieselben Items (gleicher Seed).
- Duplicate-Showdown (Cash): 50 Hände, das Deck jeder Hand wird aus Seed + Handnummer abgeleitet, damit beide unabhängig von ihren Aktionen dieselben Karten bekommen. Gewertet wird Entscheidungsqualität, nicht Chips.
- Gesamtwertung (in Einstellungen änderbar): 50 % Final-Exam, 30 % Showdown, 20 % Lerngewinn (Final − Baseline).
- Dashboard: beide Spieler nebeneinander, XP, Streaks, Top-3-Leaks, Kalibrierung. XP nur für Items im adaptiven Zielbereich.

# COACH-ENGINE
- Kontext-Schalter: Cash-Kontext (Module 2–5, 7, Simulator) = [Coach]-Heuristiken; Turnier-Kontext (Modul 6, SnG-Modus) = [MIT L4/L5]-Regeln. Jedes Feedback nennt Kontext + Quelle.
- Preflop: Lookup gegen die Charts. Grenzhände = Gelb.
- Postflop: Gegner-Range aus Position + Aktionen ableiten (inkl. Card Removal) → Equity per Monte Carlo → Call/Fold über Pot Odds + EV; Bet/Check über Hand-Kategorie, Textur, Range-Vorteil, Indifferenz-Mathe.
- In der UI kennzeichnen: „Vereinfachte Heuristik, kein Solver.“ Ohne eindeutig beste Antwort mehrere Optionen akzeptieren.

# DATEN: VEREINFACHTE PREFLOP-CHARTS [Coach] (6-max, 100 BB) – exakt diese verwenden
Notation: „55+“ = 55 bis AA; „K9s+“ = K9s bis KQs. Range-Prozente berechnet die App selbst.
Open-Raise (2,5 BB):
- UTG: 55+, A2s+, K9s+, QTs+, JTs, T9s, 98s, AJo+, KQo
- HJ: 44+, A2s+, K8s+, Q9s+, J9s+, T9s, 98s, 87s, ATo+, KJo+, QJo
- CO: 22+, A2s+, K5s+, Q8s+, J8s+, T8s+, 97s+, 87s, 76s, 65s, A8o+, KTo+, QTo+, JTo
- BTN: 22+, A2s+, K2s+, Q5s+, J7s+, T7s+, 96s+, 86s+, 75s+, 64s+, 54s, A2o+, K8o+, Q9o+, J9o+, T9o, 98o
- SB (Raise oder Fold): 22+, A2s+, K4s+, Q6s+, J7s+, T7s+, 97s+, 86s+, 75s+, 65s, 54s, A4o+, K9o+, Q9o+, J9o+, T9o
Gegen ein Open:
- 3-Bet Value: QQ+, AKs, AKo
- 3-Bet Bluff: A5s, A4s
- Call (nur BTN oder BB): 22–JJ, AJs, AQs, AQo, KQs, KJs, QJs, JTs, T9s, 98s
- BB vs. BTN-/SB-Open zusätzlich Call: alle Paare, alle suited Ax und Kx, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, A8o+, KTo+, QTo+, JTo
- SB: nur 3-Bet oder Fold. Rest: Fold.
Gegen eine 3-Bet: 4-Bet QQ+, AK; Call in Position JJ, TT, AQs, AJs, KQs; Rest Fold.
Einzige weitere hartcodierte Pokerdaten: die mit [MIT] markierten Regeln und Tabellen in den Modulen.

# TECHNIK
- React + TypeScript + Vite + Tailwind CSS, Zustand, localStorage (versioniert). Kein Backend, offline.
- Zwei Profile auf einem Gerät + Export/Import eines Ergebnis-Codes (JSON → base64).
- Seeded RNG (z. B. mulberry32) für alle Zufallselemente.
- UI-unabhängige Engine-Module: Deck, 7-Card-Evaluator, Split-/Side-Pots, Wett-Logik, Range-Parser; Equity (Monte Carlo ≥ 20.000 Iterationen im Web Worker, exakte Enumeration auf Turn/River); ICM (Malmuth-Harville); Toy-Game-Engine + Regret Matching; HUD-Stat-Berechnung.
- Equities, Wahrscheinlichkeiten und Combos immer zur Laufzeit berechnen, nie hartcodieren.
- Items werden prozedural generiert (Konzept-Tags, Schwierigkeit, Seed, Kontext cash|tournament, Quellen-Tag).
- Datenmodell (mindestens): Player, Module, Concept, DrillType, Item, Attempt {itemId, answer, rating, evLossBb?, responseMs, confidence, timestamp}, SrsEntry, HandHistory, SourceTag.
- Unit-Tests (Vitest): alle Handkategorien, Kicker, Wheel, Split- und Side-Pots, Range-Parser, Combo-Zählung.
- Golden Tests aus den MIT-Folien (müssen grün sein, bevor UI darauf aufbaut):
  - [L3] Pot Odds: Pot 380, All-in 370 → Call 370 / Endpot 1.120 ≈ 33 %
  - [L3] EV: 32 % × 470 − 68 % × 150 ≈ 48,4
  - [L3] Implied Odds: Bet 100 in Pot 375, Win% 10 % → 425 zusätzlich nötig
  - [L3] Fold Equity: Bluff 150 in Pot 350 → 30 % Folds nötig
  - [L3] Semi-Bluff-Faustregel: Bet 450, Pot 775, Win% 16 % → ≈ 13 %
  - [L4] Push-EV: Pot 425, Call% 27,6 %, Win% 34,26 %, Win 1.250, Lose 950 → ≈ 253,5
  - [L4] Range-%: 22+, A2+, KQ, KJ, KT, QJ, QT, JT (suited + offsuit) = 27,60 %
  - [L4] Equity: 9♠6♥ gegen diese Range ≈ 34,26 % (Monte-Carlo-Toleranz ±1 %)
  - [L4] Merk-Ranges (exakt per Combo-Zählung): TT+, AQ+ = 4,68 %; 55+, AT+ = 9,35 %; 22+, A2+, KQ = 21,57 %; 22+, A2+, Broadway = 27,60 %
  - [L5] ICM: 4 × 2.500 Chips, Payouts 1.000/600/400/0 → je 500; Stacks 5.000/2.500/2.500, Payouts 1.000/600/400 → ≈ 766,67 / 616,67 / 616,67 (Folie: 766 / 616)
  - [L8] Call-Frequenz bei Bet 1,5× Pot = 40 %
  - [L7] Rose & Colin bei Pot-Size-Bet: Bluff:Value 1:2, Call-Frequenz 50 %
- Komponenten: SVG-Karten (optional 4-Color-Deck), 6-max-Tisch mit HUD, malbares 13×13-Grid, Timer, Feedback-Panel mit Quellen-Tag, SRS-Queue, Dashboard, Glossar-Tooltips, Toy-Game-Arena, Regret-Chart.

# UX
- UI Deutsch, Pokerbegriffe Englisch mit Glossar-Tooltip. Dark Mode, modern, kein Casino-Kitsch.
- Startseite „Jetzt dran“: aktueller Block, großer Start-Button, fällige SRS-Items.
- Tastatur: F = Fold, C = Check/Call, R = Raise, 1–4 = Antworten, Enter = weiter.
- Lektionen max. 7 Min, eine Kernregel pro Karte, Merksatz + Quellen-Tag am Ende.
- Feedback-Ton wie ein Top-Coach, Format: „Fold. Du brauchst X % Equity, hast Y %. −Z BB. [MIT L3]“

# BAUREIHENFOLGE (nach jeder Phase: lauffähiger Stand + kurze Testanleitung)
Phase 1: Engines (Poker, Equity, ICM, Toy Games) + alle Unit- und Golden Tests
Phase 2: App-Shell, Profile, Hackathon-Uhr, Lektionssystem mit Quellen-Tags, Feedback, SRS, Dashboard
Phase 3: Module 1–3 + Baseline-Test
Phase 4: Module 4–5 inkl. Toy-Game-Arena, Regret-Visualizer, Coach-Engine
Phase 5: Module 6–7 (Turnier, Stats, Exploits, Mental Game)
Phase 6: Simulator mit Bots + HUD, Duplicate-Showdown, Final-Exam, Wertung, Export/Import, optional SnG-Modus
Phase 7: Polish

# DEFINITION OF DONE
- Alle Unit- und Golden Tests grün.
- Kein inhaltlicher Pokerfehler; jede Erklärung passt zu Engine-Mathe, Charts und Quellen.
- Jede Lektion, Formel und jedes Feedback hat ein Quellen-Tag; [MIT]-Tags verlinken korrekt.
- Jeder Drill: Lernziel, Generator, 3 Schwierigkeitsstufen, Feedback-Template, Konzept-Tags, Kontext.
- Kompletter Tag von Baseline bis Siegerehrung bugfrei durchspielbar; Fortschritt überlebt einen Reload; Berechnungen blockieren nie die UI.

Bevor du Code schreibst: Fasse deine Architektur in max. 10 Bullet Points zusammen, dann starte mit Phase 1.
