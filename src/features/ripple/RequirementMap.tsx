import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Num } from '../../components/Num'
import { STATUS_META } from '../../components/ui'
import { getCell } from '../../data/cells'
import { computeRipple, type RippleResult } from '../../engine/ripple'
import { fmt, type Subsystem } from '../../engine/traced'
import type { Design, Evaluation, Status } from '../../engine/types'
import { useDesignStore } from '../../store/designStore'
import { getEvaluation, useEvalContext, useEvaluation } from '../../store/useEvaluation'

/**
 * Requirements & impact map: the scorecard (E1) and the Impact Ripple (#1) in ONE section.
 *   left   = what you just changed in the side bar
 *   middle = the subsystems the change travels through
 *   right  = R1–R8 with target, result and pass / fail
 * After every change a line lights up from your change, through the subsystems, to the requirements it moved.
 */

const SUBSYSTEMS: { id: Subsystem; label: string }[] = [
  { id: 'cell', label: 'Cell' },
  { id: 'electrical', label: 'Electrical' },
  { id: 'thermal', label: 'Thermal' },
  { id: 'sensing', label: 'Sensing' },
  { id: 'protection', label: 'BMS' },
  { id: 'charging', label: 'Charging' },
  { id: 'mechanical', label: 'Mechanical' },
  { id: 'cost', label: 'Cost' },
]

const COOLING_NAME: Record<string, string> = { natural: 'Natural', 'al-spreader': 'Al spreader', 'forced-air': 'Forced air' }

/** Plain-English list of what changed in the side bar (and the ambient). */
function describeChange(before: Design, after: Design, ambBefore: number, ambAfter: number): string[] {
  const out: string[] = []
  const num = (label: string, a: number, b: number, unit = '') => a !== b && out.push(`${label}: ${a} → ${b}${unit}`)
  if (before.cellId !== after.cellId) {
    const name = (id: string) => {
      try {
        return getCell(id).name
      } catch {
        return id
      }
    }
    out.push(`Cell: ${name(before.cellId)} → ${name(after.cellId)}`)
  }
  num('Series (S)', before.series, after.series)
  num('Parallel (P)', before.parallel, after.parallel)
  if (before.cooling !== after.cooling) out.push(`Cooling: ${COOLING_NAME[before.cooling]} → ${COOLING_NAME[after.cooling]}`)
  num('NTC sensors', before.sensorCount, after.sensorCount)
  if (before.sensorLayout !== after.sensorLayout) out.push(`Sensor layout: ${before.sensorLayout} → ${after.sensorLayout}`)
  num('BMS current limit', before.bmsCurrentLimitA, after.bmsCurrentLimitA, ' A')
  num('Charge-start limit', before.chargeStartLimitC, after.chargeStartLimitC, ' °C')
  num('Charger power', before.chargerPowerW, after.chargerPowerW, ' W')
  num('Ambient', ambBefore, ambAfter, ' °C')
  return out
}

function subsystemStatus(ev: Evaluation, sub: Subsystem): Status {
  let worst: Status = 'pass'
  for (const r of ev.requirements) {
    if (r.value.subsystem !== sub) continue
    if (r.status === 'fail') return 'fail'
    if (r.status === 'marginal') worst = 'marginal'
  }
  return worst
}

interface Box {
  x: number
  y: number
  w: number
  h: number
}

export function RequirementMap() {
  const ev = useEvaluation()
  const ctx = useEvalContext()
  const rippleFrom = useDesignStore((s) => s.rippleFrom)
  const rippleSeq = useDesignStore((s) => s.rippleSeq)
  const openReceipt = useDesignStore((s) => s.openReceipt)
  const openNegotiator = useDesignStore((s) => s.openNegotiator)

  const before = useMemo(() => (rippleFrom ? getEvaluation(rippleFrom.design, rippleFrom.ambientC, ctx) : null), [rippleFrom, ctx])
  const ripple: RippleResult | null = useMemo(() => (before && before !== ev ? computeRipple(before, ev) : null), [before, ev])
  const changes = rippleFrom ? describeChange(rippleFrom.design, ev.design, rippleFrom.ambientC, ev.ambientC) : []

  // Step-by-step reveal of the chain (Rewind replays it slowly).
  const [shown, setShown] = useState(0)
  const [slow, setSlow] = useState(false)
  const steps = ripple?.chain.length ?? 0
  useEffect(() => {
    if (!steps) return
    let i = 0
    const id = window.setInterval(() => {
      i += 1
      setShown(i)
      if (i >= steps) window.clearInterval(id)
    }, slow ? 900 : 320)
    return () => window.clearInterval(id)
  }, [ripple, steps, slow, rippleSeq])

  const path = ripple ? ripple.path : []
  const shownPath = path.slice(0, Math.min(path.length, shown))
  const active = new Set(shownPath)
  const changedReq = new Map(ripple?.requirementChanges.map((r) => [r.id, r]) ?? [])

  // Measure node positions so the SVG lines follow the real layout (works at any screen width).
  const wrap = useRef<HTMLDivElement>(null)
  const nodes = useRef<Record<string, HTMLElement | null>>({})
  const [boxes, setBoxes] = useState<Record<string, Box>>({})
  const [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    const measure = () => {
      const base = el.getBoundingClientRect()
      const next: Record<string, Box> = {}
      for (const [id, n] of Object.entries(nodes.current)) {
        if (!n) continue
        const r = n.getBoundingClientRect()
        next[id] = { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height }
      }
      setBoxes(next)
      setSize({ w: base.width, h: base.height })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ev, changes.length])

  const right = (id: string) => (boxes[id] ? { x: boxes[id].x + boxes[id].w, y: boxes[id].y + boxes[id].h / 2 } : null)
  const left = (id: string) => (boxes[id] ? { x: boxes[id].x, y: boxes[id].y + boxes[id].h / 2 } : null)
  const curve = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const dx = Math.max(30, (b.x - a.x) / 2)
    return `M${a.x},${a.y} C${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}`
  }

  // Static links: each requirement is fed by the subsystem that computes its value.
  const staticLinks = ev.requirements.map((r) => ({ from: `sub:${r.value.subsystem}`, to: `req:${r.def.id}` }))
  // Active chain: change → subsystems in order → requirements (fed by the last subsystem before them).
  const activeLinks: { from: string; to: string }[] = []
  let prev = 'change'
  for (const node of shownPath) {
    const isReq = ev.requirements.some((r) => r.def.id === node)
    if (isReq) activeLinks.push({ from: prev, to: `req:${node}` })
    else {
      activeLinks.push({ from: prev, to: `sub:${node}` })
      prev = `sub:${node}`
    }
  }

  return (
    <div>
      <div ref={wrap} className="relative grid gap-4 lg:grid-cols-[210px_130px_minmax(0,1fr)] lg:gap-x-14">
        {/* lines (desktop only; on a phone the three columns stack) */}
        <svg className="pointer-events-none absolute inset-0 hidden lg:block" width={size.w} height={size.h} aria-hidden>
          {staticLinks.map((l, i) => {
            const a = right(l.from)
            const b = left(l.to)
            return a && b ? <path key={`s${i}`} d={curve(a, b)} fill="none" stroke="var(--color-line)" strokeWidth={1.2} /> : null
          })}
          {activeLinks.map((l, i) => {
            // subsystem → subsystem (same column): bend out to the left instead of looping back
            const sameColumn = l.from.startsWith('sub:') && l.to.startsWith('sub:')
            const a = sameColumn ? left(l.from) : right(l.from)
            const b = left(l.to)
            if (!a || !b) return null
            const d = sameColumn ? `M${a.x},${a.y} C${a.x - 34},${a.y} ${b.x - 34},${b.y} ${b.x},${b.y}` : curve(a, b)
            return <path key={`a${i}-${rippleSeq}`} d={d} fill="none" stroke="var(--color-accent)" strokeWidth={2.5} strokeLinecap="round" className="ripple-edge" />
          })}
        </svg>

        {/* LEFT: what you changed */}
        <div className="lg:self-center">
          <div
            ref={(n) => { nodes.current.change = n }}
            className={`relative rounded-lg border p-3 ${changes.length ? 'border-accent bg-accent-soft' : 'border-line bg-canvas'}`}
            data-testid="your-change"
          >
            <div className="text-xs font-semibold">Your change</div>
            {changes.length ? (
              <ul className="mt-1.5 space-y-1 text-xs">
                {changes.map((c) => <li key={c} className="font-medium text-accent">{c}</li>)}
              </ul>
            ) : (
              <p className="mt-1 text-[11px] text-muted">Change any input in the side bar (or the ambient) to see what it affects.</p>
            )}
          </div>
        </div>

        {/* MIDDLE: subsystems */}
        <div className="flex flex-wrap gap-2 lg:flex-col lg:justify-around">
          {SUBSYSTEMS.map((s) => {
            const st = subsystemStatus(ev, s.id)
            const on = active.has(s.id)
            return (
              <div
                key={s.id}
                ref={(n) => { nodes.current[`sub:${s.id}`] = n }}
                className={`relative rounded-full border px-3 py-1 text-center text-xs font-semibold ${on ? 'ripple-node border-accent bg-accent text-white' : `${STATUS_META[st].bg} ${STATUS_META[st].border}`}`}
              >
                {s.label}
              </div>
            )
          })}
        </div>

        {/* RIGHT: requirements with target, result, pass/fail */}
        <div className="space-y-1.5">
          {ev.requirements.map((r) => {
            const m = STATUS_META[r.status]
            const on = active.has(r.def.id)
            const ch = changedReq.get(r.def.id)
            return (
              <div
                key={r.def.id}
                ref={(n) => { nodes.current[`req:${r.def.id}`] = n }}
                onClick={() => openReceipt(r.value.id, { designId: ev.design.id, requirementId: r.def.id })}
                className={`relative grid cursor-pointer grid-cols-[34px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 rounded-lg border px-3 py-2 text-xs hover:bg-canvas sm:grid-cols-[34px_minmax(0,1fr)_92px_92px_auto] ${on ? 'ripple-node border-accent ring-1 ring-accent' : `border-line ${r.status !== 'pass' ? m.bg : 'bg-panel'}`}`}
              >
                <span className="font-semibold">{r.def.id}</span>
                <span className="min-w-0">
                  <span className="font-medium">{r.def.title}</span>
                  <span className="ml-1 cursor-help text-muted" title={`Why this target: ${r.def.why}`}>ⓘ</span>
                </span>
                <span className="tnum hidden text-right text-muted sm:block">{r.def.comparator === '<=' ? '≤' : '≥'} {fmt(r.def.target)} {r.def.unit}</span>
                <span className="text-right">
                  <Num v={r.value} designId={ev.design.id} requirementId={r.def.id} />
                  {ch && Math.abs(ch.toValue - ch.fromValue) > 1e-9 && <span className="block text-[10px] text-muted">was {fmt(ch.fromValue)}</span>}
                </span>
                <span className="col-span-2 col-start-2 flex items-center justify-start gap-1.5 sm:col-span-1 sm:col-start-auto sm:justify-end">
                  <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${m.text} ${m.bg} ${m.border}`}>
                    {m.icon} {m.label}
                  </span>
                  {r.status !== 'pass' && (
                    <button
                      onClick={(e) => { e.stopPropagation(); openNegotiator(r.def.id, ev.design.id) }}
                      className="rounded border border-accent/40 px-1.5 py-0.5 text-[11px] font-medium text-accent hover:bg-accent-soft"
                      data-tour="fix"
                    >
                      Fix →
                    </button>
                  )}
                </span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Caption: the chain in words */}
      <div className="mt-4 flex items-start gap-3 border-t border-line pt-3">
        <p className="min-h-[1.5em] flex-1 text-sm leading-snug" aria-live="polite" data-testid="ripple-caption">
          {ripple?.chain.length ? (
            ripple.chain.slice(0, Math.max(1, shown)).map((s, i) => (
              <span key={i}>
                {i > 0 && <span className="mx-1 text-accent">→</span>}
                <span className={s.status ? `font-semibold ${STATUS_META[s.status].text}` : ''}>{s.text}</span>
              </span>
            ))
          ) : (
            <span className="text-muted">{ripple?.caption || 'Click any row or number to see how it was worked out.'}</span>
          )}
        </p>
        {ripple && ripple.chain.length > 0 && (
          <button onClick={() => { setSlow(true); setShown(0) }} className="shrink-0 rounded-md border border-line px-2.5 py-1 text-xs hover:bg-canvas" title="Replay the chain slowly">
            ⟲ Rewind
          </button>
        )}
      </div>
    </div>
  )
}