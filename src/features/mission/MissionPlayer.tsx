import { useMemo } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import { STATUS_META } from '../../components/ui'
import { PHASE_LABEL, pointAt, type MissionTimeline } from '../../engine/mission'
import { fmt } from '../../engine/traced'
import type { Evaluation } from '../../engine/types'
import { PackView } from '../pack/PackView'
import { formatClock, type MissionClock } from './useMissionClock'

const PHASE_TONE: Record<string, string> = {
  ride: 'bg-accent-soft text-accent',
  rest: 'bg-canvas text-muted',
  blocked: 'bg-fail-soft text-fail',
  'charge-cc': 'bg-pass-soft text-pass',
  'charge-cv': 'bg-pass-soft text-pass',
  done: 'bg-pass-soft text-pass',
}

/** E3 Mission animation: clock, SoC, temperatures and BMS state through ride → swap → charge. */
export function MissionPlayer({ ev, clock, tl, compact = false, yDomain }: { ev: Evaluation; clock: MissionClock; tl: MissionTimeline; compact?: boolean; yDomain?: [number, number] }) {
  const t = Math.min(clock.t, tl.totalMin)
  const p = pointAt(tl, t)
  const limit = ev.values['prot.chargeStartLimit'].value
  const r4 = ev.requirements.find((r) => r.def.id === 'R4')!.def.target
  const passed = tl.events.filter((e) => e.t <= t + 1e-6)
  const latest = passed[passed.length - 1]
  const data = useMemo(() => tl.points.filter((_, i) => i % 2 === 0).map((q) => ({ t: Number(q.t.toFixed(1)), hot: Number(q.tHot.toFixed(1)), sensor: Number(q.tSensor.toFixed(1)), soc: Number(q.soc.toFixed(1)) })), [tl])
  const done = t >= tl.totalMin - 1e-6

  return (
    <div className="space-y-3">
      <div className={`grid gap-3 ${compact ? '' : 'md:grid-cols-[220px_minmax(0,1fr)]'}`}>
        <div className="space-y-2 rounded-lg border border-line p-3">
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-muted">Clock</span>
            <span className="tnum text-lg font-semibold">{formatClock(t)}</span>
          </div>
          <div className={`rounded px-2 py-1 text-xs font-semibold ${PHASE_TONE[p.phase]}`} data-testid="bms-state">BMS: {PHASE_LABEL[p.phase]}</div>
          <div>
            <div className="flex justify-between text-xs"><span className="text-muted">State of charge</span><span className="tnum font-medium">{fmt(p.soc)} %</span></div>
            <div className="mt-1 h-2 rounded-full bg-canvas ring-1 ring-line"><div className="h-full rounded-full bg-pass" style={{ width: `${p.soc}%` }} /></div>
          </div>
          <dl className="space-y-0.5 text-xs">
            <div className="flex justify-between"><dt className="text-muted">Hottest cell</dt><dd className={`tnum font-semibold ${p.tHot > r4 ? 'text-fail' : ''}`}>{fmt(p.tHot)} °C</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Hottest sensor</dt><dd className="tnum font-medium">{fmt(p.tSensor)} °C</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Average cell</dt><dd className="tnum">{fmt(p.tAvg)} °C</dd></div>
          </dl>
          {!compact && <PackView ev={ev} lens="thermal" heatScale={p.heatScale} showCallout={false} maxWidth={200} bare />}
        </div>

        <div className="min-w-0">
          <LineChart responsive style={{ width: '100%', height: compact ? 190 : 240 }} data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" />
            <ReferenceArea x1={0} x2={tl.marks.rideEnd} fill="var(--color-accent)" fillOpacity={0.05} />
            {tl.marks.chargeStart > tl.marks.chargeRequest && <ReferenceArea x1={tl.marks.chargeRequest} x2={tl.marks.chargeStart} fill="var(--color-fail)" fillOpacity={0.08} />}
            <XAxis dataKey="t" type="number" domain={[0, Math.ceil(clock.total)]} tick={{ fontSize: 10 }} unit=" min" />
            <YAxis yAxisId="T" tick={{ fontSize: 10 }} unit="°" domain={yDomain ?? ['auto', 'auto']} />
            <YAxis yAxisId="soc" orientation="right" tick={{ fontSize: 10 }} unit="%" domain={[0, 100]} hide={compact} />
            <Tooltip contentStyle={{ fontSize: 12 }} labelFormatter={(l) => `t = ${l} min`} />
            <ReferenceLine yAxisId="T" y={limit} stroke="var(--color-marginal)" strokeDasharray="4 3" label={{ value: `charge limit ${limit} °C`, fontSize: 9, fill: 'var(--color-marginal)', position: 'insideTopRight' }} />
            <ReferenceLine yAxisId="T" y={r4} stroke="var(--color-fail)" strokeDasharray="4 3" label={{ value: `R4 ${r4} °C`, fontSize: 9, fill: 'var(--color-fail)', position: 'insideTopLeft' }} />
            <ReferenceLine yAxisId="T" x={t} stroke="var(--color-ink)" strokeWidth={2} />
            <Line yAxisId="T" dataKey="hot" name="Hottest cell" stroke="#c23b14" dot={false} strokeWidth={2} isAnimationActive={false} />
            <Line yAxisId="T" dataKey="sensor" name="Hottest sensor" stroke="#6b4fa8" dot={false} strokeWidth={2} strokeDasharray="5 3" isAnimationActive={false} />
            <Line yAxisId="soc" dataKey="soc" name="SoC" stroke="#1b7a50" dot={false} strokeWidth={1.5} isAnimationActive={false} />
          </LineChart>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
            <span><span className="mr-1 inline-block h-0.5 w-4 bg-[#c23b14] align-middle" />Hottest cell</span>
            <span><span className="mr-1 inline-block h-0.5 w-4 border-t-2 border-dashed border-[#6b4fa8] align-middle" />Hottest sensor</span>
            <span><span className="mr-1 inline-block h-0.5 w-4 bg-[#1b7a50] align-middle" />State of charge</span>
            {tl.marks.chargeStart > tl.marks.chargeRequest && <span><span className="mr-1 inline-block h-2.5 w-3 bg-fail/20 align-middle" />charge blocked</span>}
          </div>
        </div>
      </div>

      {latest && (
        <div className={`rounded-lg border px-3 py-2 text-sm ${latest.severity === 'info' ? 'border-line bg-canvas' : `${STATUS_META[latest.severity].bg} ${STATUS_META[latest.severity].border}`}`} aria-live="polite" data-testid="mission-caption">
          <span className="font-semibold">{latest.title}:</span> {latest.caption}
        </div>
      )}

      {!compact && (
        <ol className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {tl.events.map((e, i) => {
            const seen = e.t <= t + 1e-6
            return (
              <li key={i}>
                <button onClick={() => clock.seek(e.t)} className={`w-full rounded-md border px-2.5 py-1.5 text-left text-xs ${seen ? 'border-line bg-panel' : 'border-dashed border-line text-muted'}`}>
                  <span className="tnum mr-1.5 text-muted">{formatClock(e.t)}</span>
                  {e.severity !== 'info' && <span className={`mr-1 font-bold ${STATUS_META[e.severity].text}`}>{STATUS_META[e.severity].icon}</span>}
                  <span className="font-semibold">{e.title}</span>
                  {seen && <span className="mt-0.5 block text-muted">{e.caption}</span>}
                </button>
              </li>
            )
          })}
        </ol>
      )}
      {done && !compact && <p className="text-xs text-muted">End of the day. Drag the timeline or click an event to look again.</p>}
    </div>
  )
}

export function ClockControls({ clock }: { clock: MissionClock }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button onClick={clock.toggle} className="rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-white hover:brightness-110" data-testid="play">
        {clock.playing ? '❚❚ Pause' : clock.t >= clock.total ? '↺ Replay' : '▶ Play'}
      </button>
      <input type="range" min={0} max={clock.total} step={0.5} value={clock.t} onChange={(e) => clock.seek(Number(e.target.value))} className="min-w-[200px] flex-1 accent-[var(--color-accent)]" aria-label="Scrub timeline" />
      <label className="flex items-center gap-1.5 text-xs text-muted">
        Speed
        <select value={clock.speed} onChange={(e) => clock.setSpeed(Number(e.target.value))} className="h-7 rounded border border-line bg-panel px-1">
          <option value={5}>5 min/s</option>
          <option value={10}>10 min/s</option>
          <option value={20}>20 min/s</option>
          <option value={40}>40 min/s</option>
        </select>
      </label>
    </div>
  )
}
