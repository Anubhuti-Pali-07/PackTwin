import { STATUS_META } from '../../components/ui'
import { fmt } from '../../engine/traced'
import type { Evaluation, RequirementResult } from '../../engine/types'
import { useDesignStore } from '../../store/designStore'
import { useEvaluation } from '../../store/useEvaluation'

/**
 * R1–R8 as dial gauges. Green / amber / red zones come from the target and the 5 % marginal band,
 * so a needle in the red is a fail. Click a gauge to open its receipt.
 */
export function RequirementGauges({ before }: { before?: Evaluation | null }) {
  const ev = useEvaluation()
  return (
    <div className="grid grid-cols-2 gap-x-2 gap-y-4 sm:grid-cols-4 2xl:grid-cols-8" data-testid="gauges">
      {ev.requirements.map((r) => {
        const old = before?.requirements.find((x) => x.def.id === r.def.id)
        const was = old && Math.abs(old.value.value - r.value.value) > 1e-9 ? old.value.value : undefined
        return <Gauge key={r.def.id} r={r} designId={ev.design.id} was={was} />
      })}
    </div>
  )
}

const START = 135 // degrees, 0 = 3 o'clock, clockwise
const SWEEP = 270
const CX = 80
const CY = 80

function polar(deg: number, radius: number) {
  const a = (deg * Math.PI) / 180
  return { x: CX + radius * Math.cos(a), y: CY + radius * Math.sin(a) }
}

function arc(from: number, to: number, radius: number) {
  const a = polar(from, radius)
  const b = polar(to, radius)
  const large = to - from > 180 ? 1 : 0
  return `M${a.x.toFixed(2)},${a.y.toFixed(2)} A${radius},${radius} 0 ${large} 1 ${b.x.toFixed(2)},${b.y.toFixed(2)}`
}

/** Scale range for a requirement: wide enough to show the target with room on both sides. */
function scaleOf(r: RequirementResult): [number, number] {
  const T = r.def.target
  const v = r.value.value
  if (r.def.comparator === '<=') {
    const min = r.def.unit === '°C' ? 20 : 0
    return [min, Math.max(T * 1.5, Math.min(v * 1.1, T * 3))]
  }
  return [0, Math.max(T * 2, Math.min(v * 1.1, T * 4))]
}

function niceStep(range: number) {
  const raw = range / 5
  const pow = 10 ** Math.floor(Math.log10(raw))
  const n = raw / pow
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * pow
}

function Gauge({ r, designId, was }: { r: RequirementResult; designId: string; was?: number }) {
  const openReceipt = useDesignStore((s) => s.openReceipt)
  const [min, max] = scaleOf(r)
  const T = r.def.target
  const toDeg = (v: number) => START + (SWEEP * (Math.min(max, Math.max(min, v)) - min)) / (max - min)
  const m = STATUS_META[r.status]

  // zones
  const zones =
    r.def.comparator === '<='
      ? [
          { from: min, to: T * 0.95, color: '#7cc58a' },
          { from: T * 0.95, to: T, color: '#f6cf7a' },
          { from: T, to: max, color: '#ef9f8b' },
        ]
      : [
          { from: min, to: T, color: '#ef9f8b' },
          { from: T, to: T * 1.05, color: '#f6cf7a' },
          { from: T * 1.05, to: max, color: '#7cc58a' },
        ]

  const step = niceStep(max - min)
  const ticks: number[] = []
  for (let t = Math.ceil(min / step) * step; t <= max + 1e-9; t += step) ticks.push(t)
  const needle = toDeg(r.value.value)
  const tip = polar(needle, 50)
  const tail = polar(needle + 180, 10)
  const ghost = was !== undefined ? polar(toDeg(was), 48) : null
  const unit = r.def.unit === '% of rating' ? '%' : r.def.unit

  return (
    <button
      type="button"
      onClick={() => openReceipt(r.value.id, { designId, requirementId: r.def.id })}
      className="group flex flex-col items-center rounded-lg p-1 hover:bg-canvas"
      title={`${r.def.id} ${r.def.title}: ${fmt(r.value.value)} ${r.def.unit} (target ${r.def.comparator === '<=' ? '≤' : '≥'} ${fmt(T)}). Click for the receipt.`}
    >
      <svg viewBox="0 0 160 160" className="w-full max-w-[170px]" role="img" aria-label={`${r.def.title} gauge`}>
        <defs>
          <radialGradient id={`bezel-${r.def.id}`} cx="50%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="75%" stopColor="#e6eaee" />
            <stop offset="100%" stopColor="#b9c2cb" />
          </radialGradient>
        </defs>
        <circle cx={CX} cy={CY} r={76} fill={`url(#bezel-${r.def.id})`} stroke="#c7ced6" />
        <circle cx={CX} cy={CY} r={66} fill="#ffffff" stroke="#e3e7eb" />
        {zones.map((z, i) =>
          z.to > z.from ? <path key={i} d={arc(toDeg(z.from), toDeg(z.to), 60)} stroke={z.color} strokeWidth={8} fill="none" /> : null,
        )}
        <path d={arc(START, START + SWEEP, 64.5)} stroke="#44505c" strokeWidth={1.2} fill="none" />
        {ticks.map((t) => {
          const d = toDeg(t)
          const a = polar(d, 64)
          const b = polar(d, 55)
          const lbl = polar(d, 44)
          return (
            <g key={t}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#44505c" strokeWidth={1.4} />
              <text x={lbl.x} y={lbl.y + 3.5} textAnchor="middle" fontSize={9} fill="#5b6b7c">{fmt(t)}</text>
            </g>
          )
        })}
        {/* target marker */}
        {(() => {
          const a = polar(toDeg(T), 67)
          const b = polar(toDeg(T), 53)
          return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#13202e" strokeWidth={2.4} />
        })()}
        <text x={CX} y={CY + 22} textAnchor="middle" fontSize={9} fill="#8a99a8">{unit}</text>
        {ghost && <line x1={CX} y1={CY} x2={ghost.x} y2={ghost.y} stroke="#9aa3ad" strokeWidth={3} strokeLinecap="round" strokeDasharray="4 3" opacity={0.9} />}
        <line x1={tail.x} y1={tail.y} x2={tip.x} y2={tip.y} stroke="#e0362c" strokeWidth={3} strokeLinecap="round" style={{ transition: 'all 0.5s ease-out' }} />
        <circle cx={CX} cy={CY} r={6} fill="#c9cfd5" stroke="#8a99a8" />
        <text x={CX} y={CY + 46} textAnchor="middle" fontSize={17} fontWeight={600} fill="#13202e" className="tnum">{fmt(r.value.value)}</text>
      </svg>
      <div className="-mt-1 text-center text-xs leading-tight">
        <div className="font-medium">{r.def.id} · {r.def.title}</div>
        <div className="mt-0.5 text-[11px] text-muted">target {r.def.comparator === '<=' ? '≤' : '≥'} {fmt(T)} {r.def.unit}</div>
        {was !== undefined && <div className="text-[11px] font-medium text-accent">was {fmt(was)} → now {fmt(r.value.value)}</div>}
        <span className={`mt-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${m.text} ${m.bg} ${m.border}`}>{m.icon} {m.label}</span>
      </div>
    </button>
  )
}
