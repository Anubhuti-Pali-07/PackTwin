import { useState } from 'react'
import { Segmented } from '../../components/ui'
import { cellTemperature, centrality, gridOf, sensorCells } from '../../engine/layout'
import { fmt } from '../../engine/traced'
import { useDesignStore } from '../../store/designStore'
import { useEvaluation } from '../../store/useEvaluation'
import { heatColor } from '../pack/colorScale'

/**
 * Live top-view picture of the pack: base plate, cell tray, nickel busbars, balance wires, NTC sensors,
 * BMS board and power leads. Everything follows the design record (S, P, cooling, sensors),
 * so it redraws the moment you change an input. "Heat" mode colours each cell by temperature.
 */
const PITCH = 46
const R = 20
const BMS_W = 190
const WIRE_COLORS = ['#d62f2f', '#e8811d', '#e3c51c', '#3c9a3c', '#2f6fd1', '#7b45c4', '#ffffff', '#9aa3ad']

export function PackPicture() {
  const ev = useEvaluation()
  const openReceipt = useDesignStore((s) => s.openReceipt)
  const [mode, setMode] = useState<'real' | 'heat'>('real')
  const [hover, setHover] = useState<string | null>(null)
  const d = ev.design
  const g = gridOf(d)
  const v = (id: string) => ev.values[id].value
  const sensors = sensorCells(d)

  // Geometry
  const plateX = 120
  const plateY = 30
  const trayX = plateX + 70
  const trayY = plateY + 70
  const trayW = g.nx * PITCH + 24
  const trayH = g.ny * PITCH + 24
  const bmsX = trayX + trayW + 30
  const bmsY = trayY - 10
  const bmsH = Math.max(trayH + 20, 230)
  const plateW = bmsX + BMS_W + 30 - plateX
  const plateH = Math.max(trayH, bmsH) + 140
  const W = plateX + plateW + 130
  const H = plateY + plateH + 30
  const cx = (x: number) => trayX + 12 + PITCH / 2 + x * PITCH
  const cy = (y: number) => trayY + 12 + PITCH / 2 + y * PITCH
  const top = cy(0)
  const bottom = cy(g.ny - 1)

  const amb = ev.ambientC
  const rise = v('thermal.rideRise')
  const kHot = v('thermal.hotspotFactor')
  const tMax = cellTemperature(amb, rise, kHot, 1)
  const temp = (x: number, y: number) => cellTemperature(amb, rise, kHot, centrality(x, y, g))

  // Series links alternate top / bottom (serpentine), like a real welded module.
  const links = Array.from({ length: Math.max(0, g.nx - 1) }, (_, i) => ({ x1: cx(i), x2: cx(i + 1), y: i % 2 === 0 ? top : bottom }))
  // Balance (sense) wires: one per series node, from the pack's − end to its + end.
  const nodes = [{ x: cx(0), y: bottom }, ...links.map((l) => ({ x: (l.x1 + l.x2) / 2, y: l.y })), { x: cx(g.nx - 1), y: g.nx % 2 === 0 ? top : bottom }]
  const balTopY = trayY - 22
  const balBotY = trayY + trayH + 22
  const conn1 = { x: bmsX + 14, y: bmsY + 30 }
  const conn2 = { x: bmsX + 14, y: bmsY + bmsH / 2 }
  const coolingLabel = d.cooling === 'al-spreader' ? 'Al heat spreader' : d.cooling === 'forced-air' ? 'Forced-air duct' : 'Thermal pad (natural convection)'
  const trayBorder = d.cooling === 'al-spreader' ? '#c9d1d9' : d.cooling === 'forced-air' ? '#b8d2ee' : '#8f6f6f'

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-muted">
          <span className="font-semibold text-ink">{d.series}S{d.parallel}P</span> · {d.series * d.parallel} cells · {fmt(v('elec.packVoltage'))} V ·{' '}
          {fmt(v('elec.nominalEnergy'))} Wh · {fmt(v('mech.packMass'))} kg · {coolingLabel} · {d.sensorCount} NTC
        </div>
        <Segmented label="Picture mode" value={mode} onChange={setMode} options={[{ value: 'real', label: 'Real view' }, { value: 'heat', label: 'Heat view' }]} />
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Top view of ${d.name}: ${d.series} in series, ${d.parallel} in parallel`} onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="pp-plate" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#c3c8cd" />
            <stop offset="0.5" stopColor="#a9afb5" />
            <stop offset="1" stopColor="#959ba1" />
          </linearGradient>
          <radialGradient id="pp-cap" cx="40%" cy="35%" r="70%">
            <stop offset="0" stopColor="#f4f6f8" />
            <stop offset="0.7" stopColor="#c9ced3" />
            <stop offset="1" stopColor="#9aa1a8" />
          </radialGradient>
          <linearGradient id="pp-nickel" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#d6d9dc" />
            <stop offset="1" stopColor="#aeb3b8" />
          </linearGradient>
          <linearGradient id="pp-pcb" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#1f9a4a" />
            <stop offset="1" stopColor="#137a37" />
          </linearGradient>
          <filter id="pp-shadow" x="-10%" y="-10%" width="120%" height="130%">
            <feDropShadow dx="0" dy="4" stdDeviation="5" floodOpacity="0.25" />
          </filter>
        </defs>

        {/* base plate with screws */}
        <rect x={plateX} y={plateY} width={plateW} height={plateH} rx={10} fill="url(#pp-plate)" filter="url(#pp-shadow)" />
        {[[plateX + 22, plateY + 22], [plateX + plateW - 22, plateY + 22], [plateX + 22, plateY + plateH - 22], [plateX + plateW - 22, plateY + plateH - 22]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={7} fill="#7d848b" stroke="#55595e" strokeWidth={2} />
        ))}

        {/* forced air: fan */}
        {d.cooling === 'forced-air' && (
          <g onMouseEnter={() => setHover('Fan + duct: forced-air cooling')}>
            <circle cx={trayX + trayW / 2} cy={plateY + plateH - 32} r={20} fill="#d5e5f6" stroke="#4f86c9" strokeWidth={2} />
            {[0, 120, 240].map((a) => (
              <ellipse key={a} cx={trayX + trayW / 2} cy={plateY + plateH - 42} rx={5} ry={10} fill="#4f86c9" transform={`rotate(${a} ${trayX + trayW / 2} ${plateY + plateH - 32})`} />
            ))}
          </g>
        )}

        {/* thermal layer + tray */}
        <rect x={trayX - 10} y={trayY - 10} width={trayW + 20} height={trayH + 20} rx={10} fill={trayBorder}
          onMouseEnter={() => setHover(`${coolingLabel}: effective h ${fmt(v('thermal.h'))} W/m²K`)}
          onClick={() => openReceipt('thermal.h')} style={{ cursor: 'pointer' }} />
        <rect x={trayX} y={trayY} width={trayW} height={trayH} rx={8} fill="#26292d" />

        {/* cells */}
        {Array.from({ length: g.nx }, (_, x) =>
          Array.from({ length: g.ny }, (_, y) => {
            const T = temp(x, y)
            const heat = mode === 'heat'
            return (
              <g key={`${x},${y}`} onMouseEnter={() => setHover(`Cell ${x + 1}·${y + 1}: ${fmt(T)} °C at end of ride`)}>
                <circle cx={cx(x)} cy={cy(y)} r={R} fill="#1d6f76" />
                <circle cx={cx(x)} cy={cy(y)} r={R - 3} fill={heat ? heatColor((T - amb) / Math.max(1, Math.max(tMax, 55) - amb)) : 'url(#pp-cap)'} stroke="#e8ecef" strokeWidth={1.2} />
                <circle cx={cx(x)} cy={cy(y)} r={R - 9} fill="none" stroke={heat ? 'rgba(0,0,0,0.15)' : '#a3a9af'} strokeWidth={1} />
              </g>
            )
          }),
        )}

        {/* busbars: one strip per parallel group, plus serpentine series links */}
        {mode === 'real' && (
          <g opacity={0.95} pointerEvents="none">
            {Array.from({ length: g.nx }, (_, x) => (
              <g key={`bb${x}`}>
                <rect x={cx(x) - 8} y={top - 6} width={16} height={bottom - top + 12} rx={4} fill="url(#pp-nickel)" />
                {Array.from({ length: g.ny }, (_, y) => (
                  <g key={y}>
                    <rect x={cx(x) - 11} y={cy(y) - 11} width={22} height={22} rx={7} fill="url(#pp-nickel)" />
                    <circle cx={cx(x) - 4} cy={cy(y) - 3} r={1.4} fill="#7e848a" />
                    <circle cx={cx(x) + 4} cy={cy(y) - 3} r={1.4} fill="#7e848a" />
                    <circle cx={cx(x) - 4} cy={cy(y) + 3} r={1.4} fill="#7e848a" />
                    <circle cx={cx(x) + 4} cy={cy(y) + 3} r={1.4} fill="#7e848a" />
                  </g>
                ))}
              </g>
            ))}
            {links.map((l, i) => <rect key={`ln${i}`} x={l.x1} y={l.y - 8} width={l.x2 - l.x1} height={16} rx={4} fill="url(#pp-nickel)" />)}
          </g>
        )}

        {/* balance wires to the BMS */}
        {nodes.map((n, i) => {
          const goTop = n.y === top
          const lane = (goTop ? balTopY : balBotY) + (goTop ? -1 : 1) * (i % 6) * 2.2
          const target = { x: conn1.x, y: conn1.y - 12 + (i * 24) / Math.max(1, nodes.length - 1) }
          const color = WIRE_COLORS[i % WIRE_COLORS.length]
          return (
            <g key={`bw${i}`} onMouseEnter={() => setHover(`Balance wire ${i}: cell-group voltage sense to BMS`)}>
              <path d={`M${n.x},${n.y} V${lane} H${bmsX - 14 - (i % 6) * 2} V${target.y} H${target.x}`} fill="none" stroke="#111" strokeWidth={3.2} strokeLinejoin="round" opacity={0.35} />
              <path d={`M${n.x},${n.y} V${lane} H${bmsX - 14 - (i % 6) * 2} V${target.y} H${target.x}`} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
              <circle cx={n.x} cy={n.y} r={3} fill="#e8ecef" stroke="#555" />
            </g>
          )
        })}

        {/* NTC sensors with their wires */}
        {sensors.map((p, i) => {
          const sx = cx(p.x) + PITCH / 2 - (p.x === g.nx - 1 ? PITCH : 0)
          const sy = cy(p.y) + (g.ny > 1 ? PITCH / 2 : 0) - (p.y === g.ny - 1 && g.ny > 1 ? PITCH : 0)
          const T = temp(p.x, p.y)
          const midY = trayY + trayH / 2 + (i - sensors.length / 2) * 5
          return (
            <g key={`ntc${i}`} onMouseEnter={() => setHover(`NTC ${i + 1} reads ${fmt(T)} °C (hottest cell ${fmt(tMax)} °C)`)} onClick={() => openReceipt('sense.blindSpot')} style={{ cursor: 'pointer' }}>
              <path d={`M${sx},${sy} V${midY} H${conn2.x}`} fill="none" stroke="#f2f2f2" strokeWidth={1.8} opacity={0.9} />
              <rect x={sx - 9} y={sy - 9} width={18} height={18} rx={2} fill="#b8862b" stroke="#7a5716" />
              <circle cx={sx} cy={sy} r={2} fill="#f2f2f2" />
            </g>
          )
        })}

        {/* BMS board */}
        <g onMouseEnter={() => setHover(`BMS: discharge limit ${fmt(v('prot.bmsCurrentLimit'))} A, charging allowed below ${fmt(v('prot.chargeStartLimit'))} °C`)} onClick={() => openReceipt('prot.chargeStartLimit')} style={{ cursor: 'pointer' }}>
          <rect x={bmsX} y={bmsY} width={BMS_W} height={bmsH} rx={6} fill="url(#pp-pcb)" stroke="#0e5e2a" />
          {Array.from({ length: 7 }, (_, i) => (
            <path key={i} d={`M${bmsX + 40 + i * 18},${bmsY + 8} V${bmsY + 30 + i * 9} H${bmsX + 150}`} stroke="#3fb565" strokeWidth={1} fill="none" opacity={0.6} />
          ))}
          <text x={bmsX + BMS_W / 2 + 10} y={bmsY + 70} textAnchor="middle" fontSize={12} fontWeight={700} fill="#e9f7ee" letterSpacing={0.5}>PACKTWIN BMS</text>
          <rect x={bmsX + 70} y={bmsY + bmsH / 2 - 22} width={44} height={44} rx={3} fill="#111" />
          {Array.from({ length: 6 }, (_, i) => <rect key={`pin${i}`} x={bmsX + 74 + i * 7} y={bmsY + bmsH / 2 - 26} width={3} height={4} fill="#c9ced3" />)}
          <text x={bmsX + 92} y={bmsY + bmsH / 2 + 34} textAnchor="middle" fontSize={7} fill="#cfe9d6">{d.series}S AFE</text>
          {Array.from({ length: Math.max(3, Math.min(5, Math.floor((bmsH - 80) / 36))) }, (_, i) => (
            <rect key={`fet${i}`} x={bmsX + BMS_W - 42} y={bmsY + 70 + i * 36} width={28} height={26} rx={2} fill="#1a1a1a" stroke="#333" />
          ))}
          {/* connectors */}
          <rect x={conn1.x - 6} y={conn1.y - 18} width={22} height={40} rx={2} fill="#e9e4d6" stroke="#b9b29f" />
          <rect x={conn2.x - 6} y={conn2.y - 16} width={22} height={34} rx={2} fill="#e9e4d6" stroke="#b9b29f" />
          <rect x={bmsX + 8} y={bmsY + bmsH - 52} width={22} height={40} rx={2} fill="#e9e4d6" stroke="#b9b29f" />
        </g>

        {/* power: + from the first group to the left terminal, − from the last group into the BMS */}
        <path d={`M${cx(0)},${bottom} V${trayY + trayH + 6} H${plateX + 40} V${plateY + plateH - 70} H${plateX - 70}`} stroke="#c62828" strokeWidth={6} fill="none" strokeLinejoin="round" />
        <path d={`M${cx(g.nx - 1)},${g.nx % 2 === 0 ? top : bottom} V${g.nx % 2 === 0 ? trayY - 6 : trayY + trayH + 6} H${bmsX + 19} V${bmsY + bmsH - 32}`} stroke="#222" strokeWidth={6} fill="none" strokeLinejoin="round" />
        <g onMouseEnter={() => setHover(`Pack +: ${fmt(v('elec.packVoltage'))} V nominal, peak ${fmt(v('elec.peakPackCurrent'))} A`)}>
          <rect x={plateX - 110} y={plateY + plateH - 82} width={44} height={24} rx={7} fill="#c62828" />
          <rect x={plateX - 122} y={plateY + plateH - 80} width={16} height={20} rx={5} fill="#222" />
          <text x={plateX - 88} y={plateY + plateH - 92} textAnchor="middle" fontSize={11} fontWeight={700} fill="#c62828">P+</text>
        </g>
        <path d={`M${bmsX + BMS_W - 10},${bmsY + bmsH - 60} H${plateX + plateW + 60}`} stroke="#222" strokeWidth={6} />
        <g onMouseEnter={() => setHover('Pack −: switched by the BMS MOSFETs')}>
          <rect x={plateX + plateW + 56} y={bmsY + bmsH - 72} width={44} height={24} rx={7} fill="#2c63c4" />
          <rect x={plateX + plateW + 96} y={bmsY + bmsH - 70} width={16} height={20} rx={5} fill="#222" />
          <text x={plateX + plateW + 78} y={bmsY + bmsH - 80} textAnchor="middle" fontSize={11} fontWeight={700} fill="#2c63c4">P−</text>
        </g>
      </svg>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span aria-live="polite">{hover ?? 'Hover any part to see what it is. Click the BMS, a sensor or the thermal layer for its receipt.'}</span>
        {mode === 'heat' && (
          <span className="flex items-center gap-2">
            {fmt(amb)} °C
            <span className="h-2.5 w-32 rounded-full" style={{ background: 'linear-gradient(90deg,#fff4d6,#fdd38a,#f59f55,#de5a3a,#a8233a,#5e0f2c)' }} />
            {fmt(Math.max(tMax, 55))} °C
          </span>
        )}
      </div>
    </div>
  )
}
