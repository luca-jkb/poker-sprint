# Quellen-Check: MIT 15.S50 gegen die OCW-Folien

Stand: 27.11.2026. Alle acht Foliensätze wurden von ocw.mit.edu geladen und vollständig gelesen.
Zweck: Die [MIT]-Inhalte der App (siehe `SPEC.md`) stimmen mit den Folien überein; Abweichungen stehen hier.
„S.“ = PDF-Seite.

## Links
- Die acht Video-Seiten `…/resources/<slug>/` sind korrekt (mit abschließendem Slash, sonst 301-Redirect):
  introduction-to-poker-theory, analytical-techniques, basic-strategy, preflop-analysis, tournament-play,
  poker-economics, game-theory, decision-making.
- Playlist: „MIT 15.S50 Poker Theory and Analysis, IAP 2015“, enthält alle acht Videos.
- Folien-PDFs, Präfix `https://ocw.mit.edu/courses/15-s50-poker-theory-and-analytics-january-iap-2015/`:
  - L1 `9d135ec110a473ab76fdf34ddaf5e665_MIT15_S50IAP15_L1_Intro.pdf`
  - L2 `9ebe68c1fa1e9346c4cd74e120e680e8_MIT15_S50IAP15_L2_Analysis.pdf`
  - L3 `b224c39d36b136343a739f53ee3c24f2_MIT15_S50IAP15_L3_Basic.pdf`
  - L4 `8826933a49d89d788b584cdd41f69182_MIT15_S50IAP15_L4_PreFlop.pdf`
  - L5 `46fde8cc2fdf3e4e0453fe3730680a5e_MIT15_S50IAP15_L5_Tournmt.pdf`
  - L6 `89425bceecb71c4904a1545c4811af44_MIT15_S50IAP15_L6_PokerEcon.pdf`
  - L7 `de12f68318d55abed783652357da6a5f_MIT15_S50IAP15_L7_GameTheor.pdf`
  - L8 `fc980934ed65eb7080df8069e9c22428_MIT15_S50IAP15_L8_Decisions.pdf`

## Abweichungen und Präzisierungen (für die App relevant)

1. **Semi-Bluff-Faustregel [L3, S. 64 bis 65, 73].** Beispiel: Hero 9♥T♥, Turn 4♣8♠7♦2♥, Pot 775, Hero bettet 450,
   Win% 16 %. WinAmt = 1.225 (Pot + Call des Gegners), LoseAmt = 450. Die Folie rechnet die volle Formel nur
   für Fold% = 20 %: `775 × 0,20 + 0,80 × (16 % × 1.225 − 84 % × 450) = 9,4`. Faustregel:
   `450 / 1.225 = 37 % − 16 % × 1,5 = 13 %`. Die exakte Break-even-Fold-Rate derselben Formel ist
   182 / 957 = **19,0 %**, die Faustregel ist hier optimistisch (im Transkript: „might be like 18 %“).
   → Die App zeigt beide Werte im Faustregel-Check.
2. **Spielertypen [L1, S. 45].** Die Folie ist ein 2×2: Spalten „Aggressive (Bets Often)“ / „Passive (Bets
   Infrequently)“, Zeilen „Tight (Calls Seldom)“ / „Loose (Calls Often)“. Zellen: TAG | Tight-Passive („Weak“) //
   LAG | „Calling Machine“. „Complete Fish“ ist ein Pfeil-Etikett an der Calling-Machine-Zelle, „Solid ABC“ an TAG.
   → Die App behält fünf Bot-Typen (laut Spezifikation) und erklärt den Fish als Extrem der Calling-Machine-Ecke.
3. **BB-Call-Multiplikator [L4, S. 95, 110].** „Optimal BB Call% = SB Push% × CM“; M 1: 10×, 2: 2×, 4: 1×,
   6: 2/3×, 9: 1/2×. Die Deckelung auf 100 % steht nicht auf der Folie (rechnerisch nötig).
4. **Call gegen Push [L4, S. 99 bis 100].** „Minimum Win% = 50 % + 5 % for each remaining player“; Tabelle
   (Spieler dahinter: Min-Win% / Multiplikator): 5: 75 % / 5 % · 4: 70 % / 10 % · 3: 65 % / 20 % · 2: 60 % / 30 % ·
   1: 55 % / 55 % · 0: 50 % / 100 %; „HeroRange = VillainRange × HRM“. Zusätzlich gibt es eine vereinfachte
   Positions-Tabelle (S. 101, 108) mit anderen Werten: MP 5 %, LP 10 %, CO 30 %, SB 50 %. Die App nutzt die erste.
5. **Merk-Ranges [L4, S. 31, 111].** Folie schreibt „=“ statt „≈“: TT+, AQ+ = 5 %; 55+, AT+ = 10 %;
   22+, A2+, KQ = 20 %; 22+, A2+, Broadway = 30 % (außerdem: „Pairs and cards adding to 16 = 50 %“).
   Dieselbe Broadway-Range wird im Push-Beispiel mit 27,60 % beziffert. → App zeigt Merkwert und exakten Wert.
6. **AKQ-Game [L8, S. 16 bis 31].** „Each player antes $1 and is dealt 1 card“, Spieler 1 check/bet, Spieler 2
   check/call oder fold. Bet-Größe $1 in den $2-Pot (S = 0,5). Gedruckt ist nur die Caller-Lösung:
   „All aces + 1/3 of Kings = 2/3 of hands that beat a bluff“. Die Bettor-Frequenzen (A immer, K nie, Q 1/3)
   folgen aus „Bluff ratio = S / (1 + S)“.
7. **Denk-Level [L5, S. 16, 24].** Die Folie listet L0 bis L5; die Spezifikation nutzt L0 bis L3.
   „exactly one level above your opponents“.
8. **Exploit-Matrix [L8, S. 52].** „If they fold too much, expand the marginal bluffs and contract the marginal
   bets“ (also weniger knappe Value-Bets). Übrige Zellen wie in der Spezifikation.
9. **Vier Prinzipien [L8, S. 33, 56].** Die Folie zeigt die drei Inschriften von Delphi: „Know Thyself“, „Nothing in
   Excess“, „Make a Pledge and Mischief is Nigh“; die Schlussfolie nennt „Know thyself, Nothing in excess, Mischief,
   Exploit at the margins“. Im Vortrag: Know thyself = „Know your own hand. Know your own distribution.“, Nothing in
   excess = „Play with balance.“, zur dritten Inschrift: „a real stretch to make that one work, so we'll just leave it at
   mischief. Mischief can sometimes be good.“ → Die App gibt genau das wieder und deutet „Mischief“ nicht weiter aus.
   Exploits: „a little read, you move the margins a little. Big read, you move the margins more“; „however confident
   you think you are in your read, you are probably overestimating it“.
10. **Denk-Level, Startannahme [L5, S. 35].** „A reasonable assumption is that new players are L1, average tournament
   players are L2, and cash game players are L3“; ein Spieler kann je nach Hand um ±1 Level schwanken.
11. **Bot-Typen im Simulator.** Die Ziel-Frequenzen (VPIP / Raise First In) sind keine MIT-Zahlen, sondern aus der
   Spielweise der Bots gemessen: TAG 20/21 (spielt die Charts), LAG 32/29, Tight-Passive 12/5, Calling Machine 45/6,
   Fish 62/13. Ein Test (`botplay.test.ts`) hält Spielweise und Ziel-Frequenzen zusammen.
12. **Tippfehler auf Folien.** L8 S. 44: „Call = 1.5 / (1 + 1.5) = 40 %“ (Zähler müsste 1 sein; 40 % stimmt).
   L3 S. 74: „$9.4 = 20% × $1225 + …“ (müsste $775 sein).

## Bestätigte Rechenbeispiele (Worked Examples)

- **Pot Odds [L3, S. 10, 21].** Hero A♥T♥, Flop 8♥3♥K♣, Pot 380, Villain all-in 370:
  „380 + 370 + 370 = 1120 … 370/1120 (33 %), which is less than his chance of winning (36 %)“.
  Exakte Win% 34 %, maximaler Call 404 (S. 18).
- **EV [L3, S. 22 bis 23, 39].** Hero 6♦7♦, Flop 8♠5♥K♣, Pot 320, Villain all-in 150:
  `32 % × 470 − 68 % × 150 = 48,4` (470 = Pot + Bet, 150 = eigener Call).
- **Implied Odds [L3, S. 33 bis 34, 38].** Hero K♦T♥, Flop T♣A♥6♦, Pot 375, Villain bettet 100, 5 Outs × 2 % = 10 %:
  `100 / 10 % = 1.000 − 575 = 425` zusätzlich nötig. Formel: `x = BetAmt / Win% − (Pot + BetAmt + CallAmt)`.
- **Fold Equity [L3, S. 48 bis 50, 73].** River, Pot 350, Hero bettet 150: „EV > 0 when Fold% > 150 / (350 + 150) = 30 %“.
- **Outs [L3, S. 16].** „Each Out is worth about 2 % equity per card“. Fehlerliste S. 45, 75.
  S. 59: „Preflop is basically always semi-bluffing“. S. 5: Blinds „are in the worst position for every round thereafter“.
- **Push-EV [L4, S. 5 bis 9, „Scenario A“].** Heads-up, Blinds 125/250 + Ante 25. BB: 1.100 (M 2,59),
  Hero (BTN/SB): 3.400 (M 8), Pot 425, Hero 9♠6♥. `WinAmt = 125 + 25 + 25 + 250 + (1.100 − 275) = 1.250`,
  `LoseAmt = 1.100 − 150 = 950`. Call-Range „22+, A2+, JT+ (27,60 %)“ =
  22+, A2s+, KTs+, QTs+, JTs, A2o+, KTo+, QTo+, JTo.
  `EV = (1 − 27,6 %) × 425 + 27,6 % × [34,26 % × 1.250 − 65,74 % × 950] = 307,7 − 54,2 = 253,5`.
- **Sklansky-Top-10 [L4, S. 19].** AA, KK, AKs, QQ, AKo, JJ, AQs, TT, AQo, 99 („Sklansky-Karlson rankings“).
- **+EV vs. optimal [L4, S. 33].** „55+, AT+ is profitable at 53 % to win. But it's not optimal because AT and AJ
  lose to AQ“; „22+ AQ+, which wins 60 % of the time“.
- **Push-Faustregeln [L4, S. 75, 107, 109].** Tabelle (ATC / Broadway / AT+,55+): 1 M: Late / Always / Always ·
  5 M: Button / Late / Always · 10 M: Small Blind / Cutoff / Always. „Always push top 10 % for M < 10“,
  „Push very wide from any position for M < 1“, „Push in late position with Broadway for M < 5“.
  Heads-up: „If you think Villain is tight, top 100 % is always optimal“, sonst 1 M: 100 %, 5 M: 75 %, 10 M: 50 %.
  SB vs. BB: „top 100 % is optimal for M = 1, then optimal slowly drifts to top 50 % for 10M“;
  „The biggest mistake would be pushing less often than 50 % of hands“.
- **M-Zonen [L5, S. 8, 11 bis 13].** „M < 2 – Dead Zone“, „2 < M < 8 – Steal Period“ („Your only move here is all-in
  or fold“), „8 < M < 12 – Steal/Re-steal Period“ („standard steal-bet will be 3BB, or about 2M“),
  „12 < M < 30 – Value Betting Zone“ (Detailfolie: „15 < M < 30“), „M > 30 – Set Mining Zone“.
- **Turnier allgemein [L5].** S. 6: „The most important tournament concept is tempo“. S. 11: „Gap Theory (Sklansky) –
  Calling requires a much stronger hand than betting“. S. 70: Bubble „Generally 10 % or so of the field away from the
  money“, „Average amateur players are way too tight“. S. 41, 46: „3BB + 1BB for each previous caller“, C-Bet
  „around 2/3rds of the pot“, „only good for M > 10“, „needs to work about 40 % of the time“.
- **ICM [L5, S. 72 bis 75].** 4 × 2.500, Payouts 1.000/600/400/0 → je 500; 5.000/2.500/2.500 → 766 / 616 / 616.
- **Mental Game, Bankroll [L5].** S. 61 Zeebo. S. 67 „Threshold of Misery“. S. 69 „Mark your bankroll to market“.
  S. 85 bis 86: „2 % chance of going broke“, „NL – 20 Max Buy-ins“, „Limit – 300 Big Bets“, „Single Table Tournaments –
  30 Entries“, „Multi-Table Tournaments – 50–100 Entries“; Kelly „60 % to win … risk 20 %“.
- **L1.** S. 33: C = Fundamental Concepts, P = Practice, A = Advanced Techniques. S. 36: „Determining sensitivity of
  decision rules to rounding“. S. 43: „Effective Stack Size = Min (Your Stack, Biggest Stack Still in Play)“.
  S. 48: „M = Effective Stack / Sum of Blinds and Antes“. S. 37: „[5 BB / 100 or 5 BB / hour]“,
  „[30 % for MTTs, 15 % for SnGs]“. S. 38: „online MTT grinder“, „Focus on Live Tournaments“,
  „Prefer conservative, low-variance play“.
- **L2 Stats [S. 38 bis 39].** „(# of Times / # of Opportunities) × 100“; VPIP, Raise First In. Nicht hilfreich (S. 7 bis 10):
  „Looking at graphs“, „Analyzing Walks (you can't even act!)“, „Analyzing Luck“, Stats ohne ausreichendes Sample.
- **L2 Villain 18 [S. 44 bis 60].** Hero im BB mit K♣Q♥, 6-handed Fifty50-Turnier, gegen Open-Shove von Villain 18 (SB).
  Hero 1.955 dahinter + 120 gesetzt; Villain all-in 725; 90 Dead Money; „Pot: 935“, „Odds: 1.55:1 – 39 %“.
  „In 73 hands, Villain 18 has played 11 % of hands, raising only once“; „short stack, with an M of about 2.7“.
  Default-Modell: Range 33,9 % → „The Default Model Says Push!“ (= Call), 15,83 % vs. 15,28 % (Fold).
  „Change 33 % to 11 %“ (10,71 % = 44+, A8s+, KQs, ATo+) → Fold, 14,85 % vs. 15,28 %.
  „It turns out it's a fold if he plays less than a 24 % Range“. Im echten Turnier hat Hero gecallt.
- **L7 Rose & Colin [S. 6 bis 7].** „Each player antes $50 for a $100 pot. Rose looks at a card from a full deck. Rose will
  win the pot at showdown if the card is a Spade, otherwise she will lose.“ Rose bettet $100 oder checkt; Colin callt
  $100 oder foldet. Lösung: Rose bettet jedes Pik; Colin callt die Hälfte; Bluffs zu Value 1:2
  („Rose should bluff on half of the hearts (or similar frequency)“).
- **L7 Cepheus [S. 4].** Heads-up Limit Hold'em; „After 900 CPU-years they have achieved an exploitability of less
  than 1/1000 of a big blind“. Regret Matching S. 9 bis 12, CFR S. 14, CFR+ S. 15.
- **L8 Indifferenz [S. 21, 44].** „Calling % = 1 / (1 + S)“, „Bluff ratio = S / (1 + S)“, „S = proportion of the pot
  bet“; Beispiel S = 1.080.000 / 720.000 = 1,5 → 40 %. RYOH S. 37. Prinzipien S. 56.
- **L6 (Brown, „Poker and Finance“).** Poker entstand an der bargeldarmen Frontier im Mississippi-Becken (erste
  Belege späte 1820er/frühe 1830er) als kreditschaffende Institution: gespielt um persönliche „poker checks“, die per
  „ring clearing“ verrechnet wurden. Etwa 20 Jahre später entstanden in derselben Region die Futures-Börsen
  (Chicago Board of Trade, 1840er) mit denselben Mechanismen (Mark-to-Market, Ring Clearing).
