# Poker Sprint

Poker-Lern-App für No-Limit Hold'em (6-max Cash mit Blinds 0,50 $/1 $ und 100 $ Stack, dazu ein Turnier-Modul).
Beträge im Cash Game stehen in Dollar (ein Big Blind ist 1 $), im Turnier in Chips.
Jedes Modul, jede Lektion und jeder Drill ist frei wählbar. Es wird nichts gespeichert: ein Reload startet frisch.

Die gültige Spezifikation steht in [`docs/SPEC.md`](docs/SPEC.md), der Abgleich der MIT-Inhalte mit den
OCW-Folien in [`docs/QUELLEN-CHECK.md`](docs/QUELLEN-CHECK.md).

## Starten

```bash
npm install
npm run dev        # http://localhost:5173
```

## Prüfen

```bash
npm test           # Unit- und Golden-Tests (Vitest)
npm run typecheck  # TypeScript
npm run lint       # oxlint
npm run build      # Produktions-Build nach dist/
```

## Was drin ist

- **Bibliothek:** sieben Module mit Lektionen, Drills und Boss-Test, von den Handrankings bis Game Theory, Turnier und Exploits.
- **Freies Training:** Session-Builder (Module und Konzepte mischen, Schwierigkeit, Modus, Länge); Fehler kommen in derselben Session noch einmal.
- **Simulator:** 6-max gegen fünf Bots, Cash Game oder Sit & Go, mit HUD, Coach-Ampel, Hand-Replay und Leak-Review.
- **Prüfung:** 40 gemischte Aufgaben aus allen Modulen.
- **Werkzeuge:** Toy-Game-Arena, Regret-Matching-Visualizer, Rechner für M, ICM und Bankroll.
- **Für Einsteiger:** Lektionen und Quizzes zeigen Karten, Board und Tisch als Bild; die Auflösung hebt hervor, welche Karten zählen.
  Ein Spickzettel mit den Handrankings ist im Training und im Simulator jederzeit aufklappbar (Taste H), nicht aber in Boss-Test und Prüfung.
- **Vokabeln:** Modul 1 beginnt mit der Lektion „Die ersten Wörter“. Jedes Modul hat ganz oben einen Vokabel-Trainer mit seinen eigenen
  Wörtern (Wort ↔ Bedeutung, dazu Bild-Fragen mit Karten); die Erklärungen kommen aus dem Glossar. Er zählt nicht für Boss-Test und Prüfung.
- **Gemischter Drill:** Jede Modulseite bietet einen Drill quer durch dieses und alle vorherigen Module.

Jede Lektion, Formel und jedes Feedback trägt eine Quelle: `[MIT L1]` bis `[MIT L8]` (verlinkt auf MIT OpenCourseWare) oder `[Coach]`.
Der Coach im Simulator nutzt vereinfachte Heuristiken, keinen Solver.

## Aufbau

- `src/engine/`: Poker-Engine ohne UI mit Karten, Evaluator, Ranges, Equity (Web Worker), Pots, Wettlogik, ICM, Toy Games, Charts;
  für den Simulator Bot-Strategien (`botplay.ts`), Tisch-Logik (`table.ts`) und Coach (`coach.ts`)
- `src/content/`: Module, Lektionen und Drill-Generatoren mit Quellen-Tags
- `src/learn/`: Session-Logik mit adaptiver Schwierigkeit, Fehler-Wiederholung und Zusammenfassung
- `src/store/`: Zustand der laufenden Session, nur im Arbeitsspeicher
- `src/ui/`, `src/pages/`: Oberfläche (React, Tailwind)

Equities, Wahrscheinlichkeiten und Combos werden zur Laufzeit berechnet. Fest hinterlegt sind nur die vereinfachten
Preflop-Charts `[Coach]`, die mit `[MIT]` markierten Regeln und die Ziel-Frequenzen der Bot-Typen.
