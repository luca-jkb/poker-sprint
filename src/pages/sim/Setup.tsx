import { type ReactNode, useState } from 'react'
import { BOT_PROFILES, BOT_TYPES, type BotType } from '../../engine/bots'
import { CASH, SNG } from '../../engine/table'
import type { Context } from '../../engine/tags'
import { useSim } from '../../store/sim'
import { Segmented } from '../../ui/kit'
import { SourceTags } from '../../ui/text'

const PRESETS: { label: string; mix: BotType[] }[] = [
  { label: 'Gemischt', mix: ['TAG', 'LAG', 'TP', 'CM', 'FISH'] },
  { label: 'Regulars', mix: ['TAG', 'TAG', 'LAG', 'TP', 'TP'] },
  { label: 'Loose Runde', mix: ['FISH', 'FISH', 'CM', 'CM', 'LAG'] },
]

function Setting({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
      <div className="max-w-sm">
        <h2 className="text-[15px]">{label}</h2>
        <p className="muted mt-0.5 text-[13px] leading-snug">{hint}</p>
      </div>
      {children}
    </div>
  )
}

const same = (a: readonly BotType[], b: readonly BotType[]): boolean => [...a].sort().join() === [...b].sort().join()

/** Vor dem Start: Spielform, Bot-Mix und Coach-Modus wählen. */
export function Setup({ loading }: { loading: boolean }) {
  const start = useSim((s) => s.start)
  const [mode, setMode] = useState<Context>('cash')
  const [mix, setMix] = useState<BotType[]>(PRESETS[0].mix)
  const [coach, setCoach] = useState(true)

  return (
    <div className="mx-auto max-w-3xl">
      <section className="pt-12 pb-9 text-center sm:pt-16">
        <p className="eyebrow">Simulator</p>
        <h1 className="display mt-4 text-balance">Volle Hände gegen fünf Bots.</h1>
        <p className="muted mx-auto mt-5 max-w-xl text-[15px] leading-[1.4]">
          6-max mit HUD, Coach-Ampel und Hand-Replay. Jede Entscheidung bekommt eine Begründung mit Quelle; am Ende zeigt das Leak-Review, wo
          du Chips liegen lässt. HUD und Statistik gelten nur für diese Session.
        </p>
        <div className="mt-5 flex justify-center">
          <SourceTags tags={['MIT L1', 'MIT L2', 'Coach']} />
        </div>
      </section>

      <section className="card divide-y divide-ink/8 px-5 sm:px-6">
        <Setting
          label="Spielform"
          hint={
            mode === 'cash'
              ? `Cash Game: Blinds 0,50 $/1 $, jede Hand startet mit ${CASH.stack / CASH.bb} $. Coach-Kontext: Cash.`
              : `Sit & Go: ${SNG.stack.toLocaleString('de-DE')} Chips, die Blinds steigen alle ${SNG.handsPerLevel} Hände: Praxis für Push/Fold. Coach-Kontext: Turnier.`
          }
        >
          <Segmented
            label="Spielform"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'cash', label: 'Cash Game' },
              { value: 'tournament', label: 'Sit & Go' },
            ]}
          />
        </Setting>

        <div className="py-4">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <div className="max-w-sm">
              <h2 className="text-[15px]">Bot-Mix</h2>
              <p className="muted mt-0.5 text-[13px] leading-snug">Wer wo sitzt, wird ausgelost. Am Tisch verrät nur das HUD, wer wie spielt.</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <button key={p.label} type="button" className="chip" aria-pressed={same(mix, p.mix)} onClick={() => setMix(p.mix)}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {mix.map((type, i) => (
              <label key={i} className="flex flex-col gap-1.5">
                <span className="eyebrow-sm muted">Bot {i + 1}</span>
                <select
                  className="input h-10 w-full cursor-pointer px-2.5 text-[14px]"
                  value={type}
                  onChange={(e) => setMix(mix.map((x, k) => (k === i ? (e.target.value as BotType) : x)))}
                >
                  {BOT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {BOT_PROFILES[t].name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <ul className="muted mt-4 grid gap-x-6 gap-y-1 text-[13px] leading-snug sm:grid-cols-2">
            {BOT_TYPES.filter((t) => mix.includes(t)).map((t) => (
              <li key={t}>
                <span className="font-medium text-ink">{BOT_PROFILES[t].name}</span> · VPIP {BOT_PROFILES[t].vpip} %, RFI {BOT_PROFILES[t].rfi} %: {BOT_PROFILES[t].description}
              </li>
            ))}
          </ul>
        </div>

        <Setting
          label="Coach-Modus"
          hint={coach ? 'An: Nach jeder Entscheidung siehst du Ampel, Begründung und Quelle.' : 'Aus: Du spielst ohne Hinweise. Die Auswertung kommt im Replay und im Review.'}
        >
          <Segmented
            label="Coach-Modus"
            value={coach ? 'on' : 'off'}
            onChange={(v) => setCoach(v === 'on')}
            options={[
              { value: 'on', label: 'an' },
              { value: 'off', label: 'aus' },
            ]}
          />
        </Setting>
      </section>

      <section className="cta-bar mt-3 flex flex-wrap items-center justify-between gap-6 p-7 sm:p-9">
        <div className="max-w-md">
          <h2 className="headline">{mode === 'cash' ? 'Cash Game mit 100 $ Stack.' : 'Sit & Go mit steigenden Blinds.'}</h2>
          <p className="mt-2.5 text-[15px] leading-[1.4] text-white/60">Tasten: F = Fold, C = Check oder Call, R = Bet oder Raise, 1 bis 5 = Größe, Enter = nächste Hand.</p>
        </div>
        <button type="button" className="btn btn-on-dark btn-lg" disabled={loading} onClick={() => void start({ mode, mix, coach })}>
          {loading ? 'Tisch wird vorbereitet …' : 'Simulator starten'}
        </button>
      </section>
      <p className="mt-4 text-center text-[12px] text-ink/45">Der Coach nutzt vereinfachte Heuristiken, keinen Solver.</p>
    </div>
  )
}
