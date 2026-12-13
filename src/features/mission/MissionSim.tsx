import { useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import { STATUS_META } from '../../components/ui'
import { getCell } from '../../data/cells'
import { PHASE_LABEL, pointAt, type MissionTimeline, type Phase } from '../../engine/mission'
import { cellTemperature, centrality, gridOf, sensorCells } from '../../engine/layout'
import { fmt } from '../../engine/traced'
import type { Evaluation } from '../../engine/types'
import { elecAt, elecSeries } from './missionElectrical'
import { formatClock, type MissionClock } from './useMissionClock'

/**
 * Mission simulation shown on top of every Diagnose view.
 * Animated top view of the pack (cells coloured by temperature, current flowing through the series path,
 * parallel-group busbars, NTC sensors, hot spot), live readouts and the two mission charts, all on one clock.
 */

const COOLING: Record<string, string> = { natural: 'Passive air', 'al-spreader': 'Al spreader', 'forced-air': 'Forced air' }

const PHASE_BADGE: Record<Phase, { text: string; cls: string }> = {
  ride: { text: 'RIDE · discharging', cls: 'bg-accent-soft text-accent' },
  rest: { text: 'SWAP · resting', cls: 'bg-canvas text-muted' },
  blocked: { text: 'CHARGE BLOCKED · too hot', cls: 'bg-fail-soft text-fail' },
  'charge-cc': { text: 'CHARGE · constant current', cls: 'bg-pass-soft text-pass' },
  'charge-cv': { text: 'CHARGE · CV taper', cls: 'bg-pass-soft text-pass' },
  done: { text: 'FULL · back on shelf', cls: 'bg-pass-soft text-pass' },
}

/** cool blue → teal → yellow → red, t in 0..1 */
const STOPS = ['#2a6fb5', '#2f9fb3', '#8fd0a5', '#f3d36b', '#ef8a3c', '#d7372a']
function tempColor(t: number) {
  const x = Math.max(0, Math.min(1, t)) * (STOPS.length - 1)
  const i = Math.min(STOPS.length - 2, Math.floor(x))
  const f = x - i
  const h = (s: string, k: number) => parseInt(s.slice(1 + 2 * k, 3 + 2 * k), 16)
  const c = [0, 1, 2].map((k) => Math.round(h(STOPS[i], k) + (h(STOPS[i + 1], k) - h(STOPS[i], k)) * f))
  return `rgb(${c.join(',')})`
}

export function MissionSim({ ev, clock, tl }: { ev: Evaluation; clock: MissionClock; tl: MissionTimeline }) {
  const [showFlow, setShowFlow] = useState(true)
  const [showGroups, setShowGroups] = useState(true)
  const [showSensors, setShowSensors] = useState(true)
  const [showLabels, setShowLabels] = useState(false)

  const t = Math.min(clock.t, tl.totalMin)
  const p = pointAt(tl, t)
  const e = elecAt(ev, tl, t)
  const d = ev.design
  const cell = getCell(d.cellId)
  const amb = ev.ambientC
  const kHot = ev.values['thermal.hotspotFactor'].value
  const limitCharge = ev.values['prot.chargeStartLimit'].value
  const r4 = ev.requirements.find((r) => r.def.id === 'R4')!.def.target
  const peakHot = Math.max(...tl.points.map((q) => q.tHot))
  const tTop = Math.max(peakHot, r4, amb + 5)

  const latest = [...tl.events].filter((x) => x.t <= t + 1e-6).pop()
  const series = useMemo(() => {
    const el = elecSeries(ev, tl, 0.5)
    return tl.points.map((q, i) => ({
      t: Number(q.t.toFixed(1)),
      hot: Number(q.tHot.toFixed(1)),
      avg: Number(q.tAvg.toFixed(1)),
      sensor: Number(q.tSensor.toFixed(1)),
      soc: Number(q.soc.toFixed(1)),
      volt: Number((el[i]?.voltage ?? 0).toFixed(2)),
      amp: Number((el[i]?.current ?? 0).toFixed(1)),
    }))
  }, [ev, tl])

  // ---------- pack geometry (SVG units) ----------
  const g = gridOf(d)
  const R = 16 // cell radius
  const P = 2 * R + 8 // pitch
  const padX = 42
  const padY = 46
  const W = padX * 2 + g.nx * P
  const H = padY * 2 + g.ny * P
  const cx = (x: number) => padX + x * P + P / 2
  const cy = (y: number) => padY + y * P + P / 2
  const rise = p.tAvg - amb
  const temps: number[][] = []
  let hot = { x: 0, y: 0, T: -Infinity }
  for (let x = 0; x < g.nx; x++) {
    temps[x] = []
    for (let y = 0; y < g.ny; y++) {
      const T = cellTemperature(amb, rise, kHot, centrality(x, y, g))
      temps[x][y] = T
      if (T > hot.T) hot = { x, y, T }
    }
  }
  const sensors = sensorCells(d).map((s, i) => ({ ...s, n: i + 1, T: temps[s.x]?.[s.y] ?? amb }))
  const hottestSensor = sensors.reduce((a, b) => (b.T > a.T ? b : a), sensors[0])

  // series path: down column 0, across, up column 1, … (serpentine)
  const pathD = (() => {
    const pts: string[] = []
    for (let x = 0; x < g.nx; x++) {
      const down = x % 2 === 0
      const y0 = down ? cy(0) : cy(g.ny - 1)
      const y1 = down ? cy(g.ny - 1) : cy(0)
      pts.push(`${x === 0 ? 'M' : 'L'}${cx(x)},${x === 0 ? padY - 18 : y0} L${cx(x)},${y1}`)
    }
    const lastDown = (g.nx - 1) % 2 === 0
    pts.push(`L${cx(g.nx - 1)},${lastDown ? H - padY + 18 : padY - 18}`)
    return pts.join(' ')
  })()
  const plusAtTop = (g.nx - 1) % 2 === 1
  const flowing = Math.abs(e.current) > 0.5
  const flowDur = flowing ? Math.max(0.6, 6 / Math.max(0.3, Math.abs(e.current) / Math.max(1, ev.values['elec.peakPackCurrent'].value / 3))) : 0
  const badge = PHASE_BADGE[p.phase]

  return (
    <div className="space-y-3">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_330px]">
        {/* ---------- animated pack ---------- */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm">
              <span className="font-semibold">{d.name}</span>
              <span className="text-muted"> · {cell?.name ?? d.cellId}</span>
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${badge.cls}`} data-testid="sim-phase">{badge.text}</span>
          </div>

          <div className="relative overflow-hidden rounded-xl bg-[#0e1a2b]">
            <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', maxHeight: 360, display: 'block' }} role="img" aria-label="Animated pack top view">
              <defs>
                <radialGradient id="sim-gloss" cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity={0.75} />
                  <stop offset="35%" stopColor="#ffffff" stopOpacity={0.12} />
                  <stop offset="100%" stopColor="#000000" stopOpacity={0.25} />
                </radialGradient>
                <style>{`@keyframes simflow { to { stroke-dashoffset: -28; } }`}</style>
              </defs>
              {/* module frame */}
              <rect x={padX - 12} y={padY - 10} width={g.nx * P + 24} height={g.ny * P + 20} rx={12} fill="#13243a" stroke="#3a5576" strokeWidth={2} />

              {/* parallel-group busbars (each column is one parallel group) */}
              {showGroups &&
                Array.from({ length: g.nx }, (_, x) =>
                  Array.from({ length: Math.max(0, g.ny - 1) }, (_, y) => (
                    <rect key={`b${x}-${y}`} x={cx(x) - 3.5} y={cy(y) + R - 2} width={7} height={P - 2 * R + 4} rx={1.5} fill="#c98b3c" />
                  )),
                )}

              {/* cells */}
              {temps.map((col, x) =>
                col.map((T, y) => (
                  <g key={`c${x}-${y}`}>
                    <circle cx={cx(x)} cy={cy(y)} r={R} fill={tempColor((T - amb) / Math.max(1, tTop - amb))} />
                    <circle cx={cx(x)} cy={cy(y)} r={R} fill="url(#sim-gloss)" />
                    {showLabels && <text x={cx(x)} y={cy(y) + 3.5} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#0e1a2b">{T.toFixed(0)}</text>}
                  </g>
                )),
              )}

              {/* current flow along the series path */}
              {showFlow && (
                <>
                  <path d={pathD} fill="none" stroke="#5fe0c8" strokeOpacity={0.18} strokeWidth={3} />
                  {flowing && (
                    <path
                      d={pathD}
                      fill="none"
                      stroke="#6ff2d6"
                      strokeWidth={5}
                      strokeLinecap="round"
                      strokeDasharray="0.1 14"
                      style={{
                        animation: `simflow ${flowDur}s linear infinite`,
                        animationDirection: e.current > 0 ? 'normal' : 'reverse',
                        animationPlayState: clock.playing ? 'running' : 'paused',
                      }}
                    />
                  )}
                </>
              )}

              {/* terminals */}
              <line x1={cx(0)} y1={padY - 30} x2={cx(0)} y2={padY - 10} stroke="#4f86ff" strokeWidth={2.5} />
              <circle cx={cx(0)} cy={padY - 32} r={10} fill="#3b6fe0" />
              <text x={cx(0)} y={padY - 28} textAnchor="middle" fontSize={14} fontWeight={700} fill="#fff">−</text>
              {(() => {
                const yT = plusAtTop ? padY - 32 : H - padY + 32
                const yL = plusAtTop ? padY - 10 : H - padY + 10
                return (
                  <>
                    <line x1={cx(g.nx - 1)} y1={yL} x2={cx(g.nx - 1)} y2={plusAtTop ? yT + 10 : yT - 10} stroke="#ff5a5a" strokeWidth={2.5} />
                    <circle cx={cx(g.nx - 1)} cy={yT} r={10} fill="#e0362c" />
                    <text x={cx(g.nx - 1)} y={yT + 4.5} textAnchor="middle" fontSize={13} fontWeight={700} fill="#fff">+</text>
                  </>
                )
              })()}

              {/* sensors */}
              {showSensors &&
                sensors.map((s) => (
                  <g key={`s${s.n}`}>
                    <rect x={cx(s.x) + R * 0.35} y={cy(s.y) - R * 0.95} width={9} height={9} transform={`rotate(45 ${cx(s.x) + R * 0.35 + 4.5} ${cy(s.y) - R * 0.95 + 4.5})`} fill="#ffffff" stroke="#0e1a2b" strokeWidth={1.2} />
                    <text x={cx(s.x) + R * 0.35 + 4.5} y={cy(s.y) - R - 6} textAnchor="middle" fontSize={9} fontWeight={700} fill="#ffffff">T{s.n}</text>
                  </g>
                ))}

              {/* hot spot */}
              <circle cx={cx(hot.x)} cy={cy(hot.y)} r={R + 5} fill="none" stroke="#ffffff" strokeWidth={2} strokeDasharray="4 3" />
            </svg>
            <div className="pointer-events-none absolute bottom-2 left-3 text-xs font-semibold text-white">hot spot {hot.T.toFixed(1)} °C</div>
            <div className="pointer-events-none absolute bottom-2 right-3 text-xs font-semibold text-white">
              {d.series}S{d.parallel}P · {g.ny}×{g.nx} grid · {COOLING[d.cooling] ?? d.cooling}
            </div>
          </div>

          {/* controls */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={clock.toggle}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-white hover:opacity-90"
              aria-label={clock.playing ? 'Pause' : 'Play'}
              data-testid="sim-play"
            >
              {clock.playing ? (
                <svg viewBox="0 0 12 12" width={12} height={12} style={{ width: 12, height: 12 }}><rect x={2} y={1.5} width={3} height={9} fill="currentColor" /><rect x={7} y={1.5} width={3} height={9} fill="currentColor" /></svg>
              ) : (
                <svg viewBox="0 0 12 12" width={12} height={12} style={{ width: 12, height: 12 }}><path d="M3 1.5 L10.5 6 L3 10.5 Z" fill="currentColor" /></svg>
              )}
            </button>
            <input type="range" min={0} max={clock.total} step={0.5} value={clock.t} onChange={(ev2) => clock.seek(Number(ev2.target.value))} className="min-w-[180px] flex-1 accent-[#1f9e8a]" aria-label="Scrub mission" />
            <span className="tnum w-24 text-right font-mono text-sm">{formatClock(t)}</span>
            <select value={clock.speed} onChange={(ev2) => clock.setSpeed(Number(ev2.target.value))} className="h-8 rounded-md border border-line bg-panel px-1.5 text-xs" aria-label="Speed">
              <option value={2}>1×</option>
              <option value={5}>2×</option>
              <option value={10}>4×</option>
              <option value={20}>8×</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
            <Toggle on={showFlow} set={setShowFlow}>current flow</Toggle>
            <Toggle on={showGroups} set={setShowGroups}>parallel groups</Toggle>
            <Toggle on={showSensors} set={setShowSensors}>sensors</Toggle>
            <Toggle on={showLabels} set={setShowLabels}>°C labels</Toggle>
            <span className="ml-auto flex items-center gap-2 text-muted">
              cool
              <span className="inline-block h-2 w-28 rounded-full" style={{ background: `linear-gradient(90deg, ${STOPS.join(',')})` }} />
              hot
            </span>
          </div>
        </div>

        {/* ---------- live readouts ---------- */}
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Readout label="SoC" value={`${p.soc.toFixed(0)} %`} />
            <Readout label="Pack voltage" value={`${e.voltage.toFixed(1)} V`} />
            <Readout label="Pack current" value={`${e.current.toFixed(1)} A`} hint={e.current < -0.5 ? 'charging' : e.current > 0.5 ? 'discharging' : 'idle'} />
            <Readout label="Power" value={`${e.power.toFixed(2)} kW`} />
            <Readout label="Hottest sensor" value={`${(hottestSensor?.T ?? amb).toFixed(1)} °C`} hint={hottestSensor ? `T${hottestSensor.n}` : ''} />
            <Readout label="True hot spot" value={`${hot.T.toFixed(1)} °C`} tone={hot.T > r4 ? 'fail' : hot.T > limitCharge && p.phase !== 'ride' ? 'marginal' : undefined} />
          </div>
          <div className="rounded-lg border border-line p-2.5 text-xs">
            <div className="mb-1 flex justify-between text-muted">
              <span>BMS state</span>
              <span>{ev.app.name} · {amb} °C</span>
            </div>
            <div className="font-semibold">{PHASE_LABEL[p.phase]}</div>
            <div className="mt-1.5 h-2 rounded-full bg-canvas ring-1 ring-line">
              <div className="h-full rounded-full bg-pass" style={{ width: `${p.soc}%` }} />
            </div>
          </div>
          {latest && (
            <div className={`rounded-lg border px-3 py-2 text-xs ${latest.severity === 'info' ? 'border-line bg-canvas' : `${STATUS_META[latest.severity].bg} ${STATUS_META[latest.severity].border}`}`} aria-live="polite">
              <span className="font-semibold">{latest.title}:</span> {latest.caption}
            </div>
          )}
          <div className="flex flex-wrap gap-1">
            {tl.events.map((x, i) => (
              <button key={i} onClick={() => clock.seek(x.t)} className={`rounded px-1.5 py-0.5 text-[10.5px] ring-1 ring-line ${x.t <= t + 1e-6 ? 'bg-panel' : 'text-muted'}`} title={x.caption}>
                {x.severity !== 'info' && <span className={`mr-0.5 font-bold ${STATUS_META[x.severity].text}`}>{STATUS_META[x.severity].icon}</span>}
                {x.title}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ---------- charts ---------- */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-line p-3">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Temperature through the mission <span className="font-normal normal-case">ride → swap → charge</span></div>
          <LineChart responsive style={{ width: '100%', height: 210 }} data={series} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" />
            <ReferenceArea x1={0} x2={tl.marks.rideEnd} fill="var(--color-accent)" fillOpacity={0.06} />
            <ReferenceArea x1={tl.marks.chargeStart} x2={tl.marks.done} fill="var(--color-pass)" fillOpacity={0.06} />
            {tl.marks.chargeStart > tl.marks.chargeRequest && <ReferenceArea x1={tl.marks.chargeRequest} x2={tl.marks.chargeStart} fill="var(--color-fail)" fillOpacity={0.08} />}
            <XAxis dataKey="t" type="number" domain={[0, Math.ceil(tl.totalMin)]} tick={{ fontSize: 10 }} unit=" min" />
            <YAxis tick={{ fontSize: 10 }} unit="°" domain={[(lo: number) => Math.floor(Math.min(lo, amb) - 1), (hi: number) => Math.ceil(Math.max(hi, r4, limitCharge) + 2)]} />
            <Tooltip contentStyle={{ fontSize: 12 }} labelFormatter={(l) => `t = ${l} min`} />
            <ReferenceLine y={r4} stroke="var(--color-fail)" strokeDasharray="4 3" label={{ value: `R4 limit ${r4} °C`, fontSize: 9, fill: 'var(--color-fail)', position: 'insideTopRight' }} />
            <ReferenceLine y={limitCharge} stroke="var(--color-marginal)" strokeDasharray="4 3" label={{ value: `charge limit ${limitCharge} °C`, fontSize: 9, fill: 'var(--color-marginal)', position: 'insideBottomRight' }} />
            <ReferenceLine x={t} stroke="var(--color-ink)" strokeWidth={2} />
            <Line dataKey="hot" name="Hottest cell" stroke="#d7372a" dot={false} strokeWidth={2} isAnimationActive={false} />
            <Line dataKey="avg" name="Average cell" stroke="#ef9a1a" dot={false} strokeWidth={2} isAnimationActive={false} />
            <Line dataKey="sensor" name="Hottest sensor (what the BMS sees)" stroke="#2f6fd6" dot={false} strokeWidth={2} strokeDasharray="5 3" isAnimationActive={false} />
          </LineChart>
          <Legend items={[['#d7372a', 'Hottest cell'], ['#ef9a1a', 'Average cell'], ['#2f6fd6', 'Hottest sensor (what the BMS sees)', true]]} />
        </div>
        <div className="rounded-lg border border-line p-3">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">State of charge, pack voltage and current</div>
          <LineChart responsive style={{ width: '100%', height: 210 }} data={series} margin={{ top: 8, right: 0, left: -18, bottom: 0 }}>
            <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" />
            <ReferenceArea yAxisId="soc" x1={0} x2={tl.marks.rideEnd} fill="var(--color-accent)" fillOpacity={0.06} />
            <ReferenceArea yAxisId="soc" x1={tl.marks.chargeStart} x2={tl.marks.done} fill="var(--color-pass)" fillOpacity={0.06} />
            <XAxis dataKey="t" type="number" domain={[0, Math.ceil(tl.totalMin)]} tick={{ fontSize: 10 }} unit=" min" />
            <YAxis yAxisId="soc" tick={{ fontSize: 10 }} unit="%" domain={[0, 100]} />
            <YAxis yAxisId="amp" orientation="right" tick={{ fontSize: 10 }} unit=" A" domain={['auto', 'auto']} />
            <YAxis yAxisId="volt" hide domain={['auto', 'auto']} />
            <Tooltip contentStyle={{ fontSize: 12 }} labelFormatter={(l) => `t = ${l} min`} />
            <ReferenceLine yAxisId="soc" x={t} stroke="var(--color-ink)" strokeWidth={2} />
            <ReferenceLine yAxisId="amp" y={0} stroke="#b4bec8" />
            <Line yAxisId="soc" dataKey="soc" name="SoC (%)" stroke="#1f9e8a" dot={false} strokeWidth={2} isAnimationActive={false} />
            <Line yAxisId="amp" dataKey="amp" name="Pack current (A)" stroke="#6b4fd8" dot={false} strokeWidth={1.4} isAnimationActive={false} />
            <Line yAxisId="volt" dataKey="volt" name="Pack voltage (V)" stroke="#c27c0e" dot={false} strokeWidth={1.6} isAnimationActive={false} />
          </LineChart>
          <Legend items={[['#1f9e8a', 'SoC (%)'], ['#6b4fd8', 'Pack current (A, + = discharge)'], ['#c27c0e', `Pack voltage (${fmt(Math.min(...series.map((s) => s.volt)))}–${fmt(Math.max(...series.map((s) => s.volt)))} V)`]]} />
        </div>
      </div>
      <p className="text-[11px] text-muted">Voltage uses a placeholder OCV-vs-SoC line around the cell's nominal voltage; replace it with the datasheet curve. Temperatures, SoC and timing come from the same engine values as R1–R8.</p>
    </div>
  )
}

function Readout({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'fail' | 'marginal' }) {
  return (
    <div className={`rounded-lg border p-2.5 ${tone === 'fail' ? 'border-fail/40 bg-fail-soft' : tone === 'marginal' ? 'border-marginal/40 bg-marginal-soft' : 'border-line bg-panel'}`}>
      <div className="flex justify-between text-[11px] text-muted">
        <span>{label}</span>
        {hint && <span>{hint}</span>}
      </div>
      <div className="tnum mt-0.5 font-mono text-lg font-semibold">{value}</div>
    </div>
  )
}

function Toggle({ on, set, children }: { on: boolean; set: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center gap-1.5">
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="accent-[#1f9e8a]" />
      {children}
    </label>
  )
}

function Legend({ items }: { items: [string, string, boolean?][] }) {
  return (
    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
      {items.map(([c, l, dashed]) => (
        <span key={l} className="flex items-center gap-1.5">
          <span style={{ display: 'inline-block', width: 16, height: 0, borderTop: `2px ${dashed ? 'dashed' : 'solid'} ${c}` }} />
          {l}
        </span>
      ))}
    </div>
  )
}
