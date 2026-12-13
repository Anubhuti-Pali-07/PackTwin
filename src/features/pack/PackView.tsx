import { useState } from 'react'
import { cellTemperature, centrality, gridOf, sensorCells } from '../../engine/layout'
import { fmt } from '../../engine/traced'
import type { Evaluation } from '../../engine/types'
import type { Lens } from '../../store/designStore'
import { blueColor, BLUES, heatColor, HEAT, inkOn, safetyColor, SAFETY } from './colorScale'

/**
 * One pack drawing, five discipline views (#15). Thermal lens = cell heat map + sensor blind spot (E6).
 * `heatScale` (0..1) lets the mission player and ageing view drive the temperatures.
 */
export interface PackViewProps {
  ev: Evaluation
  lens: Lens
  heatScale?: number
  /** 0..1 capacity retention: aged cells are drawn dimmer (#6) */
  dim?: number
  showCallout?: boolean
  maxWidth?: number
  /** Hide the hover line and legend (for small thumbnails) */
  bare?: boolean
  onPartClick?: (valueId: string) => void
}

interface Part {
  key: string
  label: string
  valueId: string
  amount: number
  unit: string
}

const PITCH = 26
const R = 10.5
const PAD = 22
const BMS_W = 46

export function PackView({ ev, lens, heatScale = 1, dim = 1, showCallout = true, maxWidth = 760, bare = false, onPartClick }: PackViewProps) {
  const [hover, setHover] = useState<string | null>(null)
  const d = ev.design
  const v = (id: string) => ev.values[id].value
  const g = gridOf(d)
  const amb = ev.ambientC
  const rise = v('thermal.rideRise') * heatScale
  const kHot = v('thermal.hotspotFactor')
  const sensors = sensorCells(d)
  const sensorSet = new Set(sensors.map((p) => `${p.x},${p.y}`))

  const temps: number[][] = []
  for (let x = 0; x < g.nx; x++) {
    temps[x] = []
    for (let y = 0; y < g.ny; y++) temps[x][y] = cellTemperature(amb, rise, kHot, centrality(x, y, g))
  }
  const flat = temps.flat()
  const tMin = Math.min(...flat)
  const tMax = Math.max(...flat)
  const hottest = (() => {
    let best = { x: 0, y: 0, T: -Infinity }
    temps.forEach((col, x) => col.forEach((T, y) => (T > best.T ? (best = { x, y, T }) : null)))
    return best
  })()
  const sensorTemps = sensors.map((p) => ({ ...p, T: temps[p.x][p.y] }))
  const hottestSensor = sensorTemps.reduce((a, b) => (b.T > a.T ? b : a), sensorTemps[0])

  // Parts for the mechanical / cost lenses
  const mass = (id: string) => ev.values[id]?.value ?? 0
  const partsMass: Part[] = [
    { key: 'cell', label: 'Each cell', valueId: 'cell.mass', amount: mass('cell.mass') / 1000, unit: 'kg' },
    { key: 'busbars', label: 'Busbars', valueId: 'mech.busbarMass', amount: mass('mech.busbarMass'), unit: 'kg' },
    { key: 'thermal', label: 'Thermal parts', valueId: 'mech.thermalParts', amount: mass('mech.thermalParts'), unit: 'kg' },
    { key: 'bms', label: 'BMS', valueId: 'mech.bmsMass', amount: mass('mech.bmsMass'), unit: 'kg' },
    { key: 'enclosure', label: 'Enclosure', valueId: 'mech.enclosureMass', amount: mass('mech.enclosureMass'), unit: 'kg' },
  ]
  const partsCost: Part[] = [
    { key: 'cell', label: 'Each cell', valueId: 'cell.price', amount: mass('cell.price'), unit: '$' },
    { key: 'busbars', label: 'Busbars', valueId: 'cost.busbars', amount: mass('cost.busbars'), unit: '$' },
    { key: 'thermal', label: 'Thermal parts', valueId: 'cost.thermalParts', amount: mass('cost.thermalParts'), unit: '$' },
    { key: 'bms', label: 'BMS', valueId: 'cost.bms', amount: mass('cost.bms'), unit: '$' },
    { key: 'enclosure', label: 'Enclosure', valueId: 'cost.enclosure', amount: mass('cost.enclosure'), unit: '$' },
  ]
  const parts = lens === 'mechanical' ? partsMass : lens === 'cost' ? partsCost : null
  const partMax = parts ? Math.max(...parts.map((p) => p.amount)) || 1 : 1
  const partFill = (key: string) => {
    if (!parts) return undefined
    const p = parts.find((x) => x.key === key)!
    return blueColor(0.15 + 0.85 * (p.amount / partMax))
  }

  const util = v('elec.currentUtilisation') / 100
  const limitR4 = ev.requirements.find((r) => r.def.id === 'R4')?.def.target ?? 55

  const cellFill = (x: number, y: number): string => {
    const T = temps[x][y]
    switch (lens) {
      case 'thermal':
        return heatColor(tMax - tMin < 0.5 ? 0.15 : (T - Math.min(amb, tMin)) / Math.max(1, Math.max(tMax, limitR4) - Math.min(amb, tMin)))
      case 'electrical':
        return safetyColor(util * 0.75)
      case 'safety': {
        const m = (limitR4 - T) / limitR4 // headroom
        return safetyColor(m > 0.2 ? 0 : m < 0 ? 1 : 0.75 - (m / 0.2) * 0.75)
      }
      default:
        return partFill('cell')!
    }
  }

  const cellTip = (x: number, y: number): string => {
    const T = temps[x][y]
    const base = `Cell ${x + 1}·${y + 1}`
    switch (lens) {
      case 'thermal':
        return `${base}: ${fmt(T)} °C${sensorSet.has(`${x},${y}`) ? ' (NTC sensor here)' : ''}`
      case 'electrical':
        return `${base}: peak ${fmt(v('elec.peakCellCurrent'))} A of ${fmt(v('elec.peakLimit'))} A allowed (${fmt(util * 100)} %). Equal current sharing assumed.`
      case 'safety':
        return `${base}: ${fmt(limitR4 - T)} K below the ${limitR4} °C limit`
      case 'mechanical':
        return `${base}: ${fmt(v('cell.mass'))} g`
      case 'cost':
        return `${base}: $${fmt(v('cell.price'))}`
    }
  }

  const gridW = g.nx * PITCH
  const gridH = g.ny * PITCH
  const W = PAD * 2 + gridW + 12 + BMS_W
  const H = PAD * 2 + gridH + (showCallout && lens === 'thermal' ? 40 : 0)
  const cx = (x: number) => PAD + PITCH / 2 + x * PITCH
  const cy = (y: number) => PAD + PITCH / 2 + y * PITCH
  const enclosureFill = partFill('enclosure') ?? '#f4f6f9'
  const gap = hottest.T - hottestSensor.T
  const tip = hover

  return (
    <div className="relative" style={{ maxWidth }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${d.name} pack, ${lens} view`} onMouseLeave={() => setHover(null)}>
        {/* enclosure */}
        <rect
          x={4} y={4} width={W - 8} height={PAD * 2 + gridH - 8} rx={12}
          fill={enclosureFill} stroke="#9aa7b4" strokeWidth={parts ? 3 : 1.5}
          onMouseEnter={() => setHover(parts ? `Enclosure: ${fmt(parts.find((p) => p.key === 'enclosure')!.amount)} ${parts[0].unit}` : 'Enclosure')}
          onClick={() => onPartClick?.(lens === 'cost' ? 'cost.enclosure' : 'mech.enclosureMass')}
          style={{ cursor: onPartClick ? 'pointer' : undefined }}
        />
        {/* thermal parts: spreader plate or fan */}
        {d.cooling === 'al-spreader' && (
          <rect x={PAD - 6} y={PAD - 6} width={gridW + 12} height={gridH + 12} rx={6} fill={partFill('thermal') ?? '#dfe5ec'} stroke="#b9c4cf"
            onMouseEnter={() => setHover(`Al heat spreader${parts ? `: ${fmt(parts.find((p) => p.key === 'thermal')!.amount)} ${parts[0].unit}` : ''}`)} />
        )}
        {d.cooling === 'forced-air' && (
          <g onMouseEnter={() => setHover('Fan + duct (forced air)')}>
            <circle cx={PAD + gridW + 12 + BMS_W / 2} cy={PAD + gridH - 16} r={14} fill={partFill('thermal') ?? '#eef4fb'} stroke="#8db6e3" />
            <path d={`M${PAD + gridW + 12 + BMS_W / 2 - 8} ${PAD + gridH - 16}h16M${PAD + gridW + 12 + BMS_W / 2} ${PAD + gridH - 24}v16`} stroke="#4f86c9" strokeWidth={2} />
          </g>
        )}
        {/* busbars: one strip per parallel group (column) */}
        {Array.from({ length: g.nx }, (_, x) => (
          <rect key={`bus${x}`} x={cx(x) - 3} y={PAD + 2} width={6} height={gridH - 4} rx={3} fill={partFill('busbars') ?? '#c7ced6'}
            onMouseEnter={() => setHover(`Busbar, series group ${x + 1}`)} />
        ))}
        {/* cells */}
        {Array.from({ length: g.nx }, (_, x) =>
          Array.from({ length: g.ny }, (_, y) => {
            const fill = cellFill(x, y)
            return (
              <circle
                key={`${x},${y}`} cx={cx(x)} cy={cy(y)} r={R} fill={fill} fillOpacity={0.35 + 0.65 * dim}
                stroke={hover === cellTip(x, y) ? '#13202e' : 'rgba(19,32,46,0.25)'} strokeWidth={hover === cellTip(x, y) ? 2 : 1}
                onMouseEnter={() => setHover(cellTip(x, y))}
                data-temp={temps[x][y].toFixed(2)}
              />
            )
          }),
        )}
        {/* hottest cell ring (thermal / safety) */}
        {(lens === 'thermal' || lens === 'safety') && (
          <circle cx={cx(hottest.x)} cy={cy(hottest.y)} r={R + 3.5} fill="none" stroke="#c23b14" strokeWidth={2} strokeDasharray="3 2" />
        )}
        {/* sensors */}
        {lens !== 'mechanical' && lens !== 'cost' &&
          sensorTemps.map((p, i) => (
            <g key={`s${i}`} onMouseEnter={() => setHover(`NTC ${i + 1} reads ${fmt(p.T)} °C`)}>
              <circle cx={cx(p.x)} cy={cy(p.y)} r={4.2} fill="#13202e" stroke="#fff" strokeWidth={1.5} />
            </g>
          ))}
        {/* BMS block */}
        <g onMouseEnter={() => setHover(parts ? `BMS: ${fmt(parts.find((p) => p.key === 'bms')!.amount)} ${parts[0].unit}` : `BMS: limit ${fmt(v('prot.bmsCurrentLimit'))} A, charge start ≤ ${fmt(v('prot.chargeStartLimit'))} °C`)}
          onClick={() => onPartClick?.(lens === 'cost' ? 'cost.bms' : lens === 'mechanical' ? 'mech.bmsMass' : 'prot.chargeStartLimit')}
          style={{ cursor: onPartClick ? 'pointer' : undefined }}>
          <rect x={PAD + gridW + 12} y={PAD} width={BMS_W} height={Math.min(gridH, 70)} rx={6} fill={partFill('bms') ?? '#e9e4f4'} stroke="#6b4fa8" />
          <text x={PAD + gridW + 12 + BMS_W / 2} y={PAD + Math.min(gridH, 70) / 2 + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill={inkOn(partFill('bms') ?? '#e9e4f4')}>BMS</text>
        </g>
        {/* call-out */}
        {showCallout && lens === 'thermal' && (
          <text x={PAD} y={PAD * 2 + gridH + 18} fontSize={11} fill="#13202e">
            Hottest cell <tspan fontWeight={700}>{fmt(hottest.T)} °C</tspan> · hottest sensor <tspan fontWeight={700}>{fmt(hottestSensor.T)} °C</tspan> ·{' '}
            <tspan fontWeight={700} fill={gap > 3 ? '#c23b14' : '#1b7a50'}>gap {fmt(gap)} K</tspan>
          </text>
        )}
      </svg>
      {!bare && (
        <>
          <div className="mt-1 min-h-[20px] text-xs text-muted" aria-live="polite">{tip ?? 'Hover a cell or part to see its value.'}</div>
          <LensLegend lens={lens} tMin={Math.min(amb, tMin)} tMax={Math.max(tMax, limitR4)} parts={parts} />
        </>
      )}
    </div>
  )
}

function LensLegend({ lens, tMin, tMax, parts }: { lens: Lens; tMin: number; tMax: number; parts: Part[] | null }) {
  if (parts) {
    return (
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {parts.map((p) => (
          <span key={p.key} className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm" style={{ background: blueColor(0.15 + 0.85 * (p.amount / (Math.max(...parts.map((x) => x.amount)) || 1))) }} />
            {p.label}: <span className="tnum font-medium">{p.unit === '$' ? `$${fmt(p.amount)}` : `${fmt(p.amount)} kg`}</span>
          </span>
        ))}
        <span className="text-muted">Darker = heavier / costlier part</span>
      </div>
    )
  }
  const stops = lens === 'thermal' ? HEAT : lens === 'electrical' || lens === 'safety' ? SAFETY : BLUES
  const [left, right] =
    lens === 'thermal' ? [`${fmt(tMin)} °C`, `${fmt(tMax)} °C`] : lens === 'electrical' ? ['low current', 'at rating'] : ['plenty of margin', 'over the limit']
  return (
    <div className="mt-2 flex items-center gap-2 text-xs text-muted">
      <span>{left}</span>
      <span className="h-2.5 w-40 rounded-full" style={{ background: `linear-gradient(90deg, ${stops.join(',')})` }} />
      <span>{right}</span>
      {lens === 'thermal' && <span className="ml-2 flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full bg-ink ring-2 ring-white" /> NTC sensor · dashed ring = hottest cell</span>}
    </div>
  )
}
