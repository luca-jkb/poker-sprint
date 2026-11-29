import { useEffect, useRef, useState } from 'react'
import { num, pct } from '../content/format'
import {
  type RegretState, type ToyGame, akqGame, averageStrategy, currentStrategy, equilibrium, exploitability, initRegret,
  roseColin, stepRegret,
} from '../engine/toygames'
import { Icon, Segmented } from '../ui/kit'
import { Link } from '../ui/router'
import { SourceTags } from '../ui/text'

type GameId = 'akq' | 'rose-colin'
type Speed = 'slow' | 'medium' | 'fast'

const GAMES: Record<GameId, { game: ToyGame; lines: { label: string; kind: 'bet' | 'call'; index: number; color: string }[] }> = {
  akq: {
    game: akqGame(2, 1),
    lines: [
      { label: 'Dame blufft', kind: 'bet', index: 2, color: '#b180ff' },
      { label: 'König callt', kind: 'call', index: 1, color: '#328efa' },
    ],
  },
  'rose-colin': {
    game: roseColin(100, 100),
    lines: [
      { label: 'Rose blufft ohne Pik', kind: 'bet', index: 1, color: '#b180ff' },
      { label: 'Colin callt', kind: 'call', index: 0, color: '#328efa' },
    ],
  },
}

/** Schritte je Takt (alle 60 ms). */
const SPEED: Record<Speed, number> = { slow: 1, medium: 12, fast: 600 }
const MAX_ITERATIONS = 500_000

interface Point {
  it: number
  /** Durchschnittsstrategie je Linie. */
  avg: number[]
  /** Aktuelle Strategie je Linie. */
  cur: number[]
}

const W = 720
const H = 280
const PAD = { l: 44, r: 14, t: 14, b: 30 }

/** Verlauf der Strategie über die Iterationen (logarithmische x-Achse). */
function Chart({ points, lines, targets }: { points: Point[]; lines: { label: string; color: string }[]; targets: number[] }) {
  const maxIt = Math.max(100, points.at(-1)?.it ?? 1)
  const x = (it: number): number => PAD.l + (Math.log10(Math.max(1, it)) / Math.log10(maxIt)) * (W - PAD.l - PAD.r)
  const y = (p: number): number => PAD.t + (1 - p) * (H - PAD.t - PAD.b)
  const path = (pick: (p: Point) => number): string => points.map((p, i) => `${i ? 'L' : 'M'}${x(p.it).toFixed(1)},${y(pick(p)).toFixed(1)}`).join(' ')
  const decades = Array.from({ length: Math.floor(Math.log10(maxIt)) + 1 }, (_, i) => 10 ** i)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Regret Matching: Strategie über die Iterationen">
      {[0, 0.25, 0.5, 0.75, 1].map((p) => (
        <g key={p}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(p)} y2={y(p)} stroke="rgba(17,17,17,0.08)" />
          <text x={PAD.l - 8} y={y(p) + 4} textAnchor="end" fontSize="11" fill="rgba(17,17,17,0.5)">
            {p * 100} %
          </text>
        </g>
      ))}
      {decades.map((d) => (
        <text key={d} x={x(d)} y={H - 10} textAnchor="middle" fontSize="11" fill="rgba(17,17,17,0.5)">
          {num(d)}
        </text>
      ))}
      {lines.map((l, i) => (
        <g key={l.label}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(targets[i])} y2={y(targets[i])} stroke={l.color} strokeDasharray="5 5" strokeWidth="1.2" opacity="0.7" />
          <path d={path((p) => p.cur[i])} fill="none" stroke={l.color} strokeWidth="1" opacity="0.22" />
          <path d={path((p) => p.avg[i])} fill="none" stroke={l.color} strokeWidth="2.4" strokeLinejoin="round" />
        </g>
      ))}
    </svg>
  )
}

function Bar({ value, color }: { value: number; color: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink/6">
      <div className="h-full rounded-full transition-[width] duration-150 ease-out" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color }} />
    </div>
  )
}

/** Regret-Matching-Visualizer [MIT L7]: die Durchschnittsstrategie konvergiert sichtbar zum Gleichgewicht. */
export function RegretPage() {
  const [id, setId] = useState<GameId>('akq')
  const [speed, setSpeed] = useState<Speed>('medium')
  const [running, setRunning] = useState(false)
  const [, redraw] = useState(0)
  const info = GAMES[id]
  const g = info.game
  const state = useRef<RegretState>(initRegret(g))
  const points = useRef<Point[]>([])
  const nextRecord = useRef(1)

  const record = (): void => {
    const st = state.current
    const avg = averageStrategy(st)
    const cur = currentStrategy(st)
    points.current.push({ it: st.iterations, avg: info.lines.map((l) => avg[l.kind][l.index]), cur: info.lines.map((l) => cur[l.kind][l.index]) })
  }
  const advance = (steps: number): void => {
    const st = state.current
    for (let k = 0; k < steps && st.iterations < MAX_ITERATIONS; k++) {
      stepRegret(g, st, 1)
      // Messpunkte in wachsenden Abständen: dicht am Anfang, dünn später.
      if (st.iterations >= nextRecord.current) {
        record()
        nextRecord.current = Math.max(nextRecord.current + 1, Math.ceil(nextRecord.current * 1.04))
      }
    }
    redraw((x) => x + 1)
  }
  const reset = (game: GameId = id): void => {
    setRunning(false)
    setId(game)
    state.current = initRegret(GAMES[game].game)
    points.current = []
    nextRecord.current = 1
    redraw((x) => x + 1)
  }

  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => {
      if (state.current.iterations >= MAX_ITERATIONS) setRunning(false)
      else advance(SPEED[speed])
    }, speed === 'slow' ? 350 : 60)
    return () => window.clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, speed, id])

  const st = state.current
  const avg = averageStrategy(st)
  const cur = currentStrategy(st)
  const eq = equilibrium(g)
  const ex = exploitability(g, avg).total
  const targets = info.lines.map((l) => eq[l.kind][l.index])
  const infosets = [
    ...g.p1Labels.map((label, i) => ({ who: 'Spieler 1', label, action: 'Bet', regret: st.regretP1[i], cur: cur.bet[i], avg: avg.bet[i], gto: eq.bet[i] })),
    ...g.p2Labels.map((label, i) => ({ who: 'Spieler 2', label, action: 'Call', regret: st.regretP2[i], cur: cur.call[i], avg: avg.call[i], gto: eq.call[i] })),
  ]
  const maxRegret = Math.max(1e-9, ...infosets.flatMap((r) => r.regret.map(Math.abs)))

  return (
    <div className="mx-auto max-w-4xl pt-4">
      <Link to="/modul/5/drills" className="btn btn-ghost -ml-3">
        <Icon name="back" size={16} /> Turn, River &amp; Game Theory
      </Link>
      <section className="pt-8 pb-7 text-center">
        <p className="eyebrow">Regret-Matching-Visualizer</p>
        <h1 className="display mt-4 text-balance">Ein Lerner findet das Gleichgewicht.</h1>
        <p className="muted mx-auto mt-4 max-w-xl text-[15px] leading-[1.4]">
          Zwei Lerner spielen gegeneinander und wählen häufiger, was sie bereuen, nicht gespielt zu haben. Ihre aktuelle Strategie springt,
          der Durchschnitt nähert sich dem Gleichgewicht.
        </p>
      </section>

      <section className="card-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            label="Spiel"
            value={id}
            onChange={(v) => reset(v)}
            options={[
              { value: 'akq', label: 'AKQ-Game' },
              { value: 'rose-colin', label: 'Rose & Colin' },
            ]}
          />
          <Segmented
            label="Tempo"
            value={speed}
            onChange={setSpeed}
            options={[
              { value: 'slow', label: 'langsam' },
              { value: 'medium', label: 'mittel' },
              { value: 'fast', label: 'schnell' },
            ]}
          />
          <span className="ml-auto flex gap-2">
            <button type="button" className="btn btn-primary" onClick={() => setRunning(!running)}>
              {running ? 'Pause' : st.iterations === 0 ? 'Start' : 'Weiter'}
            </button>
            <button type="button" className="btn" onClick={() => advance(1)} disabled={running}>
              +1 Schritt
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => reset()}>
              Zurücksetzen
            </button>
          </span>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl bg-ink/4 p-3">
            <div className="eyebrow-sm muted">Iterationen</div>
            <div className="num mt-2 text-[22px] leading-none tracking-[-0.03em]">{num(st.iterations)}</div>
          </div>
          {info.lines.map((l, i) => (
            <div key={l.label} className="rounded-xl bg-ink/4 p-3">
              <div className="eyebrow-sm muted flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: l.color }} />
                {l.label}
              </div>
              <div className="num mt-2 text-[22px] leading-none tracking-[-0.03em]">
                {pct(avg[l.kind][l.index], 1)}
                <span className="muted text-[13px]"> · Ziel {pct(targets[i], 1)}</span>
              </div>
            </div>
          ))}
          <div className="rounded-xl bg-ink/4 p-3">
            <div className="eyebrow-sm muted">Exploitability</div>
            <div className="num mt-2 text-[22px] leading-none tracking-[-0.03em]">{num(ex, g.pot > 10 ? 2 : 4)}</div>
          </div>
        </div>

        <div className="mt-4">
          <Chart points={points.current} lines={info.lines} targets={targets} />
          <p className="muted mt-1 flex flex-wrap gap-x-5 gap-y-1 text-[12px]">
            <span>Kräftige Linie: Durchschnittsstrategie</span>
            <span>Blasse Linie: aktuelle Strategie</span>
            <span>Gestrichelt: Gleichgewicht</span>
            <span>x-Achse: Iterationen (logarithmisch)</span>
          </p>
        </div>
      </section>

      <section className="card mt-3 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="eyebrow-sm muted">Regrets und Strategien je Entscheidungspunkt</h2>
          <SourceTags tags={['MIT L7']} />
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-[13px]">
            <thead>
              <tr className="muted">
                <th className="py-1.5 font-normal">Entscheidung</th>
                <th className="py-1.5 font-normal">Regret (Aktion / Alternative)</th>
                <th className="py-1.5 font-normal">aktuell</th>
                <th className="py-1.5 font-normal">Durchschnitt</th>
                <th className="py-1.5 font-normal">Gleichgewicht</th>
              </tr>
            </thead>
            <tbody>
              {infosets.map((r) => (
                <tr key={`${r.who}-${r.label}`} className="border-t border-ink/8">
                  <td className="py-2 pr-3">
                    {r.who}: {r.action} mit „{r.label}“
                  </td>
                  <td className="w-[180px] py-2 pr-4">
                    <div className="flex flex-col gap-1">
                      <Bar value={Math.max(0, r.regret[0]) / maxRegret} color="#111111" />
                      <Bar value={Math.max(0, r.regret[1]) / maxRegret} color="rgba(17,17,17,0.3)" />
                    </div>
                  </td>
                  <td className="num py-2">{pct(r.cur)}</td>
                  <td className="num py-2 font-medium">{pct(r.avg, 1)}</td>
                  <td className="num py-2">{pct(r.gto, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted mt-4 text-[13px] leading-[1.45]">
          Jede Runde berechnet der Lerner für jede Aktion, wie viel mehr sie gebracht hätte als die gespielte Mischung. Das ist ihr Regret. Die
          nächste Strategie wählt Aktionen proportional zum aufsummierten positiven Regret. CFR macht dasselbe an jedem Entscheidungspunkt eines
          großen Spielbaums; so wurde Heads-up Limit Hold’em gelöst.
        </p>
      </section>
    </div>
  )
}
