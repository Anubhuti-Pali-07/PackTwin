import { STATUS_META } from '../../components/ui'
import { fmt } from '../../engine/traced'
import type { Evaluation, RequirementResult } from '../../engine/types'
import { useDesignStore } from '../../store/designStore'
import { designColor } from './designColors'

/**
 * Compare speedometers: one dial per requirement R1–R8 for the main design (red needle),
 * with thin coloured marker needles for the other designs so all options can be read on one dial.
 * Green / amber / red zones come from the target and the 5 % marginal band. Click a dial for its receipt.
 */
export interface Marker {
  id: string
  name: string
  color: string
  value: number
}

export function CompareGauges({ main, others, order }: { main: Evaluation; others: Evaluation[]; order: string[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-2 gap-y-4 sm:grid-cols-4" data-testid="compare-gauges">
      {main.requirements.map((r) => {
        const markers: Marker[] = others.map((o) => ({
          id: o.design.id,
          name: o.design.name,
          color: designColor(o.design.id, order.indexOf(o.design.id)),
          value: o.requirements.find((x) => x.def.id === r.def.id)!.value.value,
        }))
        return <CompareGauge key={r.def.id} r={r} designId={main.design.id} markers={markers} mainColor={designColor(main.design.id, order.indexOf(main.design.id))} />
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

function niceStep(range: number) {
  const raw = range / 5
  const pow = 10 ** Math.floor(Math.log10(raw))
  const n = raw / pow
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * pow
}

/** Scale wide enough to show the target and every design's value. */
function scaleOf(r: RequirementResult, all: number[]): [number, number] {
  const T = r.def.target
  const top = Math.max(...all)
  if (r.def.comparator === '<=') {
    const min = r.def.unit === '°C' ? 20 : 0
    return [min, Math.max(T * 1.5, Math.min(top * 1.1, T * 3))]
  }
  return [0, Math.max(T * 2, Math.min(top * 1.1, T * 4))]
}

function CompareGauge({ r, designId, markers, mainColor }: { r: RequirementResult; designId: string; markers: Marker[]; mainColor: string }) {
  const openReceipt = useDesignStore((s) => s.openReceipt)
  const T = r.def.target
  const [min, max] = scaleOf(r, [r.value.value, ...markers.map((m) => m.value)])
  const toDeg = (v: number) => START + (SWEEP * (Math.min(max, Math.max(min, v)) - min)) / (max - min)
  const m = STATUS_META[r.status]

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
  const unit = r.def.unit === '% of rating' ? '%' : r.def.unit
  const off = (v: number) => v > max || v < min

  return (
    <button
      type="button"
      onClick={() => openReceipt(r.value.id, { designId, requirementId: r.def.id })}
      className="group flex flex-col items-center rounded-lg p-1 hover:bg-canvas"
      title={`${r.def.id} ${r.def.title}: ${fmt(r.value.value)} ${r.def.unit} (target ${r.def.comparator === '<=' ? '≤' : '≥'} ${fmt(T)}). ${markers.map((x) => `${x.name} ${fmt(x.value)}`).join(', ')}. Click for the receipt.`}
    >
      <svg viewBox="-4 -4 168 168" className="w-full max-w-[180px]" role="img" aria-label={`${r.def.title} gauge`}>
        <defs>
          <radialGradient id={`cmp-bezel-${r.def.id}`} cx="50%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="75%" stopColor="#e6eaee" />
            <stop offset="100%" stopColor="#b9c2cb" />
          </radialGradient>
        </defs>
        <circle cx={CX} cy={CY} r={76} fill={`url(#cmp-bezel-${r.def.id})`} stroke="#c7ced6" />
        <circle cx={CX} cy={CY} r={66} fill="#ffffff" stroke="#e3e7eb" />
        {zones.map((z, i) => (z.to > z.from ? <path key={i} d={arc(toDeg(z.from), toDeg(z.to), 60)} stroke={z.color} strokeWidth={8} fill="none" /> : null))}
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

        {/* other designs: thin coloured needles + a triangle on the rim */}
        {markers.map((mk) => {
          const d = toDeg(mk.value)
          const p = polar(d, 46)
          const t1 = polar(d, 74)
          const t2 = polar(d - 4, 81)
          const t3 = polar(d + 4, 81)
          return (
            <g key={mk.id} opacity={0.95}>
              <line x1={CX} y1={CY} x2={p.x} y2={p.y} stroke={mk.color} strokeWidth={2} strokeLinecap="round" strokeDasharray={off(mk.value) ? '3 2' : undefined} />
              <path d={`M${t1.x},${t1.y} L${t2.x},${t2.y} L${t3.x},${t3.y} Z`} fill={mk.color} />
            </g>
          )
        })}

        {/* main design: red needle */}
        <line x1={tail.x} y1={tail.y} x2={tip.x} y2={tip.y} stroke="#e0362c" strokeWidth={3.2} strokeLinecap="round" style={{ transition: 'all 0.5s ease-out' }} />
        <circle cx={CX} cy={CY} r={6} fill="#c9cfd5" stroke="#8a99a8" />
        <text x={CX} y={CY + 46} textAnchor="middle" fontSize={17} fontWeight={600} fill={mainColor} className="tnum">{fmt(r.value.value)}</text>
      </svg>
      <div className="-mt-1 text-center text-xs leading-tight">
        <div className="font-medium">{r.def.id} · {r.def.title}</div>
        <div className="mt-0.5 text-[11px] text-muted">target {r.def.comparator === '<=' ? '≤' : '≥'} {fmt(T)} {r.def.unit}</div>
        <div className="mt-0.5 flex flex-wrap justify-center gap-x-2 text-[11px]">
          {markers.map((mk) => (
            <span key={mk.id} style={{ color: mk.color }}>
              ▲ {mk.name} {fmt(mk.value)}
            </span>
          ))}
        </div>
        <span className={`mt-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${m.text} ${m.bg} ${m.border}`}>{m.icon} {m.label}</span>
      </div>
    </button>
  )
}
