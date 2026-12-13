import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Num } from '../../components/Num'
import { STATUS_META } from '../../components/ui'
import { getCell } from '../../data/cells'
import { computeRipple } from '../../engine/ripple'
import { fmt } from '../../engine/traced'
import type { Design, RequirementResult } from '../../engine/types'
import { useDesignStore } from '../../store/designStore'
import { RequirementGauges } from './RequirementGauges'
import { getEvaluation, useEvalContext, useEvaluation } from '../../store/useEvaluation'

/**
 * Pack photo in the middle, R1–R8 around it like a flow chart (target, result, pass/fail),
 * each box wired to the part of the pack it is about. Below: a radar of "before your change" vs "now".
 *
 * The photo is /public/pack-photo.jpg. Hot-spot positions are in % of the photo (x, y).
 */
const HOTSPOT: Record<string, { x: number; y: number; part: string }> = {
  R1: { x: 40, y: 32, part: 'cells (energy)' },
  R2: { x: 7, y: 35, part: 'power leads' },
  R3: { x: 22, y: 52, part: 'busbars' },
  R4: { x: 57, y: 57, part: 'hottest cells' },
  R5: { x: 96, y: 62, part: 'charger leads' },
  R6: { x: 61, y: 50, part: 'NTC sensor' },
  R7: { x: 88, y: 80, part: 'enclosure (mass)' },
  R8: { x: 84, y: 48, part: 'BMS + parts (cost)' },
}
const LEFT = ['R1', 'R2', 'R3', 'R4']
const RIGHT = ['R5', 'R6', 'R7', 'R8']
const COOLING: Record<string, string> = { natural: 'Natural', 'al-spreader': 'Al spreader', 'forced-air': 'Forced air' }

function describeChange(a: Design, b: Design, ambA: number, ambB: number): string[] {
  const out: string[] = []
  const n = (label: string, x: number, y: number, unit = '') => x !== y && out.push(`${label}: ${x} → ${y}${unit}`)
  const cellName = (id: string) => {
    try {
      return getCell(id).name
    } catch {
      return id
    }
  }
  if (a.cellId !== b.cellId) out.push(`Cell: ${cellName(a.cellId)} → ${cellName(b.cellId)}`)
  n('Series (S)', a.series, b.series)
  n('Parallel (P)', a.parallel, b.parallel)
  if (a.cooling !== b.cooling) out.push(`Cooling: ${COOLING[a.cooling]} → ${COOLING[b.cooling]}`)
  n('NTC sensors', a.sensorCount, b.sensorCount)
  if (a.sensorLayout !== b.sensorLayout) out.push(`Sensor layout: ${a.sensorLayout} → ${b.sensorLayout}`)
  n('BMS current limit', a.bmsCurrentLimitA, b.bmsCurrentLimitA, ' A')
  n('Charge-start limit', a.chargeStartLimitC, b.chargeStartLimitC, ' °C')
  n('Charger power', a.chargerPowerW, b.chargerPowerW, ' W')
  n('Ambient', ambA, ambB, ' °C')
  return out
}

interface Pt {
  x: number
  y: number
}

export function PackRequirementMap() {
  const ev = useEvaluation()
  const ctx = useEvalContext()
  const rippleFrom = useDesignStore((s) => s.rippleFrom)
  const rippleSeq = useDesignStore((s) => s.rippleSeq)
  const before = useMemo(() => (rippleFrom ? getEvaluation(rippleFrom.design, rippleFrom.ambientC, ctx) : null), [rippleFrom, ctx])
  const ripple = useMemo(() => (before && before !== ev ? computeRipple(before, ev) : null), [before, ev])
  const changes = rippleFrom ? describeChange(rippleFrom.design, ev.design, rippleFrom.ambientC, ev.ambientC) : []
  const moved = new Set(ripple?.requirementChanges.map((r) => r.id) ?? [])
  const req = (id: string) => ev.requirements.find((r) => r.def.id === id)!

  // Measure boxes and the photo so the connector lines follow the real layout.
  const wrap = useRef<HTMLDivElement>(null)
  const img = useRef<HTMLImageElement>(null)
  const boxes = useRef<Record<string, HTMLElement | null>>({})
  const [lines, setLines] = useState<{ id: string; from: Pt; to: Pt }[]>([])
  const [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    const measure = () => {
      const base = el.getBoundingClientRect()
      const ir = img.current?.getBoundingClientRect()
      if (!ir || ir.width === 0) return
      const next: { id: string; from: Pt; to: Pt }[] = []
      for (const id of [...LEFT, ...RIGHT]) {
        const b = boxes.current[id]?.getBoundingClientRect()
        if (!b) continue
        const isLeft = LEFT.includes(id)
        next.push({
          id,
          from: { x: (isLeft ? b.right : b.left) - base.left, y: b.top + b.height / 2 - base.top },
          to: { x: ir.left - base.left + (HOTSPOT[id].x / 100) * ir.width, y: ir.top - base.top + (HOTSPOT[id].y / 100) * ir.height },
        })
      }
      setLines(next)
      setSize({ w: base.width, h: base.height })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    img.current?.addEventListener('load', measure)
    const imgEl = img.current
    return () => {
      ro.disconnect()
      imgEl?.removeEventListener('load', measure)
    }
  }, [ev])

  // Caption reveal
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const steps = ripple?.chain.length ?? 0
    if (!steps) return
    let i = 0
    const t = window.setInterval(() => {
      i += 1
      setShown(i)
      if (i >= steps) window.clearInterval(t)
    }, 320)
    return () => window.clearInterval(t)
  }, [ripple, rippleSeq])

  return (
    <div className="space-y-6">
      {/* ── Photo with requirement boxes around it ── */}
      <div ref={wrap} className="relative grid items-center gap-4 lg:grid-cols-[250px_minmax(0,1fr)_250px] lg:gap-x-10">
        <svg className="pointer-events-none absolute inset-0 z-10 hidden lg:block" width={size.w} height={size.h} aria-hidden>
          {lines.map((l) => {
            const r = req(l.id)
            const hot = moved.has(l.id)
            const color = hot ? 'var(--color-accent)' : `var(--color-${r.status})`
            const midX = (l.from.x + l.to.x) / 2
            return (
              <g key={`${l.id}-${rippleSeq}`}>
                <path d={`M${l.from.x},${l.from.y} C${midX},${l.from.y} ${midX},${l.to.y} ${l.to.x},${l.to.y}`} fill="none" stroke={color} strokeWidth={hot ? 2.6 : 1.6} strokeDasharray={hot ? undefined : '5 4'} className={hot ? 'ripple-edge' : ''} opacity={0.9} />
                <circle cx={l.to.x} cy={l.to.y} r={7} fill={color} fillOpacity={0.25} stroke={color} strokeWidth={2} />
                <circle cx={l.to.x} cy={l.to.y} r={2.5} fill={color} />
              </g>
            )
          })}
        </svg>

        <div className="order-2 space-y-3 lg:order-1">{LEFT.map((id) => <ReqBox key={id} r={req(id)} hot={moved.has(id)} was={ripple?.requirementChanges.find((c) => c.id === id)?.fromValue} refFn={(n) => { boxes.current[id] = n }} />)}</div>

        <div className="order-1 lg:order-2">
          <img ref={img} src="/pack-photo.jpg" alt={`Battery pack top view: cells, busbars, NTC sensors and BMS of ${ev.design.name}`} className="w-full select-none rounded-lg" draggable={false} />
          <p className="mt-1 text-center text-[11px] text-muted">
            {ev.design.name} · {ev.design.series}S{ev.design.parallel}P · {fmt(ev.values['elec.packVoltage'].value)} V · {fmt(ev.values['elec.nominalEnergy'].value)} Wh · {ev.ambientC} °C ambient
          </p>
        </div>

        <div className="order-3 space-y-3">{RIGHT.map((id) => <ReqBox key={id} r={req(id)} hot={moved.has(id)} was={ripple?.requirementChanges.find((c) => c.id === id)?.fromValue} refFn={(n) => { boxes.current[id] = n }} />)}</div>
      </div>

      {/* ── Speedometers: every requirement, grey needle = before your change, red = now ── */}
      <div className="border-t border-dashed border-line pt-5">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Your change on the dials</h3>
          <span className="text-[11px] text-muted">
            <span className="mr-1 inline-block h-0.5 w-4 border-t-2 border-dashed border-[#9aa3ad] align-middle" />before ·
            <span className="mx-1 inline-block h-0.5 w-4 bg-[#e0362c] align-middle" />now · black mark = target · click a dial for its receipt
          </span>
        </div>
        <RequirementGauges before={before} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="contents">
          <div className={`rounded-lg border p-3 ${changes.length ? 'border-accent bg-accent-soft' : 'border-line bg-canvas'}`} data-testid="your-change">
            <div className="text-sm font-semibold">Your change</div>
            {changes.length ? (
              <ul className="mt-1.5 space-y-1 text-sm">{changes.map((c) => <li key={c} className="font-medium text-accent">{c}</li>)}</ul>
            ) : (
              <p className="mt-1 text-xs text-muted">Change any input in the side bar (or the ambient). The dials then show a grey needle for before and a red one for now, and the boxes that moved light up blue.</p>
            )}
          </div>
          {ripple && (
            <div className="rounded-lg border border-line p-3">
              <div className="text-sm font-semibold">What it did</div>
              <p className="mt-1 text-sm leading-snug" aria-live="polite" data-testid="ripple-caption">
                {ripple.chain.length
                  ? ripple.chain.slice(0, Math.max(1, shown)).map((s, i) => (
                      <span key={i}>
                        {i > 0 && <span className="mx-1 text-accent">→</span>}
                        <span className={s.status ? `font-semibold ${STATUS_META[s.status].text}` : ''}>{s.text}</span>
                      </span>
                    ))
                  : ripple.caption}
              </p>
              {ripple.requirementChanges.length > 0 && (
                <table className="mt-2 w-full text-xs">
                  <tbody>
                    {ripple.requirementChanges.map((c) => (
                      <tr key={c.id} className="border-t border-line/70">
                        <td className="py-1 font-semibold">{c.id}</td>
                        <td className="tnum py-1 text-right text-muted">{fmt(c.fromValue)} →</td>
                        <td className="tnum py-1 text-right font-medium">{fmt(c.toValue)} {c.unit === '% of rating' ? '%' : c.unit}</td>
                        <td className={`py-1 pl-2 ${STATUS_META[c.to].text}`}>{STATUS_META[c.to].icon}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function ReqBox({ r, hot, was, refFn }: { r: RequirementResult; hot: boolean; was?: number; refFn: (n: HTMLElement | null) => void }) {
  const openReceipt = useDesignStore((s) => s.openReceipt)
  const openNegotiator = useDesignStore((s) => s.openNegotiator)
  const m = STATUS_META[r.status]
  const cmp = r.def.comparator === '<=' ? '≤' : '≥'
  return (
    <div
      ref={refFn}
      onClick={() => openReceipt(r.value.id, { requirementId: r.def.id })}
      className={`relative cursor-pointer rounded-lg border bg-panel p-2.5 text-xs shadow-sm hover:bg-canvas ${hot ? 'ripple-node border-accent ring-2 ring-accent/40' : m.border}`}
      title={`Why this target: ${r.def.why}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold"><span className="text-muted">{r.def.id}</span> {r.def.title}</span>
        <span className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${m.text} ${m.bg} ${m.border}`}>{m.icon} {m.label}</span>
      </div>
      <div className="mt-1.5 flex items-end justify-between gap-2">
        <span className="text-muted">Target {cmp} {fmt(r.def.target)} {r.def.unit}</span>
        <span className="text-right">
          <span className="text-[13px] font-semibold"><Num v={r.value} requirementId={r.def.id} /></span>
          {was !== undefined && Math.abs(was - r.value.value) > 1e-9 && <span className="block text-[10px] text-muted">was {fmt(was)}</span>}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between text-[10px] text-muted">
        <span>→ {HOTSPOT[r.def.id].part}</span>
        {r.status !== 'pass' && (
          <button onClick={(e) => { e.stopPropagation(); openNegotiator(r.def.id) }} className="rounded border border-accent/40 px-1.5 py-0.5 font-medium text-accent hover:bg-accent-soft">Fix →</button>
        )}
      </div>
    </div>
  )
}
