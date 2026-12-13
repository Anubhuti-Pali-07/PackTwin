import { useEffect, useMemo, useRef, useState } from 'react'
import { computeRipple, type RippleResult } from '../../engine/ripple'
import type { Subsystem } from '../../engine/traced'
import type { Evaluation, Status } from '../../engine/types'
import { STATUS_META } from '../../components/ui'
import { useDesignStore } from '../../store/designStore'
import { getEvaluation, useEvalContext, useEvaluation } from '../../store/useEvaluation'

/**
 * #1 Impact Ripple: graph of subsystems → requirements. After any change, a pulse travels along
 * the cause → effect chain and the caption builds up step by step. Rewind replays it slowly.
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
const W = 640
const H = 250
const COL = { input: 40, sub: 250, req: 540 }

function subStatus(ev: Evaluation, sub: Subsystem): Status {
  // worst status of the requirements whose value lives in this subsystem
  let worst: Status = 'pass'
  for (const r of ev.requirements) {
    if (r.value.subsystem !== sub) continue
    if (r.status === 'fail') return 'fail'
    if (r.status === 'marginal') worst = 'marginal'
  }
  return worst
}

export function ImpactRipple({ compact = false }: { compact?: boolean }) {
  const ev = useEvaluation()
  const ctx = useEvalContext()
  const rippleFrom = useDesignStore((s) => s.rippleFrom)
  const rippleSeq = useDesignStore((s) => s.rippleSeq)
  const before = useMemo(() => (rippleFrom ? getEvaluation(rippleFrom.design, rippleFrom.ambientC, ctx) : null), [rippleFrom, ctx])
  const ripple: RippleResult | null = useMemo(() => (before && before !== ev ? computeRipple(before, ev) : null), [before, ev])

  const [shown, setShown] = useState(0)
  const [slow, setSlow] = useState(false)
  const timer = useRef<number | null>(null)
  const steps = ripple?.chain.length ?? 0

  useEffect(() => {
    if (timer.current) window.clearInterval(timer.current)
    if (!steps) return
    let i = 0
    const tick = () => {
      i += 1
      setShown(i)
      if (i >= steps && timer.current) window.clearInterval(timer.current)
    }
    timer.current = window.setInterval(tick, slow ? 900 : 320)
    tick()
    return () => {
      if (timer.current) window.clearInterval(timer.current)
    }
  }, [ripple, steps, slow, rippleSeq])

  const subY = (i: number) => 18 + i * ((H - 36) / (SUBSYSTEMS.length - 1))
  const reqY = (i: number) => 18 + i * ((H - 36) / (ev.requirements.length - 1))
  const nodePos = (node: string): [number, number] => {
    const si = SUBSYSTEMS.findIndex((s) => s.id === node)
    if (si >= 0) return [COL.sub, subY(si)]
    const ri = ev.requirements.findIndex((r) => r.def.id === node)
    if (ri >= 0) return [COL.req, reqY(ri)]
    return [COL.input, H / 2] // application / inputs
  }

  // static links: subsystem → requirement it feeds
  const links = ev.requirements.map((r, ri) => ({ from: SUBSYSTEMS.findIndex((s) => s.id === r.value.subsystem), to: ri }))
  const path = ripple ? ['input', ...ripple.path] : []
  const shownPath = path.slice(0, Math.min(path.length, shown + 1))
  const activeNodes = new Set(shownPath)
  const firstInput = ripple?.changedInputs[0]

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto block w-full max-w-[720px]" role="img" aria-label="Impact ripple graph">
        {links.map((l, i) => (
          <line key={i} x1={COL.sub + 50} y1={subY(l.from)} x2={COL.req - 26} y2={reqY(l.to)} stroke="var(--color-line)" strokeWidth={1}>
            <title>{`${SUBSYSTEMS[l.from]?.label} → ${ev.requirements[l.to].def.id}: ${ev.requirements[l.to].value.formula ?? ''}`}</title>
          </line>
        ))}
        {/* active chain */}
        {shownPath.slice(1).map((node, i) => {
          // requirement nodes are fed by the last subsystem on the chain, not by each other
          const isReq = ev.requirements.some((r) => r.def.id === node)
          const from = isReq ? [...shownPath.slice(0, i + 1)].reverse().find((n) => !ev.requirements.some((r) => r.def.id === n)) ?? shownPath[i] : shownPath[i]
          const [x1, y1] = nodePos(from)
          const [x2, y2] = nodePos(node)
          const step = ripple!.chain.find((s) => String(s.node) === node)
          return (
            <line key={`a${i}`} x1={x1 + (from === 'input' ? 46 : 50)} y1={y1} x2={x2 - (x2 === COL.req ? 26 : 50)} y2={y2} stroke="var(--color-accent)" strokeWidth={2.5} strokeLinecap="round" className="ripple-edge">
              <title>{step?.text}</title>
            </line>
          )
        })}
        {/* input node */}
        <g>
          <rect x={COL.input - 36} y={H / 2 - 18} width={84} height={36} rx={8} fill={ripple ? 'var(--color-accent-soft)' : 'var(--color-canvas)'} stroke={ripple ? 'var(--color-accent)' : 'var(--color-line)'} />
          <text x={COL.input + 6} y={H / 2 - 2} textAnchor="middle" fontSize={10} fontWeight={600} fill="var(--color-ink)">Your change</text>
          <text x={COL.input + 6} y={H / 2 + 11} textAnchor="middle" fontSize={9} fill="var(--color-muted)">{firstInput ? truncate(firstInput.label, 16) : 'move a slider'}</text>
        </g>
        {SUBSYSTEMS.map((s, i) => {
          const st = subStatus(ev, s.id)
          const on = activeNodes.has(s.id)
          return (
            <g key={s.id}>
              <rect x={COL.sub - 50} y={subY(i) - 11} width={100} height={22} rx={11} fill={on ? 'var(--color-accent)' : `var(--color-${st}-soft)`} stroke={on ? 'var(--color-accent)' : `var(--color-${st})`} strokeOpacity={0.5} className={on ? 'ripple-node' : ''} />
              <text x={COL.sub} y={subY(i) + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill={on ? '#fff' : 'var(--color-ink)'}>{s.label}</text>
            </g>
          )
        })}
        {ev.requirements.map((r, i) => {
          const on = activeNodes.has(r.def.id)
          const m = STATUS_META[r.status]
          return (
            <g key={r.def.id}>
              <rect x={COL.req - 26} y={reqY(i) - 10} width={70} height={20} rx={5} fill={`var(--color-${r.status}-soft)`} stroke={`var(--color-${r.status})`} strokeWidth={on ? 2.5 : 1} className={on ? 'ripple-node' : ''} />
              <text x={COL.req + 9} y={reqY(i) + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill={`var(--color-${r.status})`}>{m.icon} {r.def.id}</text>
            </g>
          )
        })}
      </svg>
      <div className="mt-2 flex items-start gap-3">
        <p className="min-h-[2.5em] flex-1 text-sm leading-snug" aria-live="polite" data-testid="ripple-caption">
          {ripple?.chain.length
            ? ripple.chain.slice(0, Math.max(1, shown)).map((s, i) => (
                <span key={i}>
                  {i > 0 && <span className="mx-1 text-accent">→</span>}
                  <span className={s.status ? `font-semibold ${STATUS_META[s.status].text}` : ''}>{s.text}</span>
                </span>
              ))
            : <span className="text-muted">{ripple?.caption || 'Change any input on the workbench (or the ambient) and the chain of effects appears here.'}</span>}
        </p>
        {ripple && ripple.chain.length > 0 && !compact && (
          <button onClick={() => { setSlow(true); setShown(0) }} className="shrink-0 rounded-md border border-line px-2.5 py-1 text-xs hover:bg-canvas" title="Replay the chain slowly">
            ⟲ Rewind
          </button>
        )}
      </div>
    </div>
  )
}

const truncate = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
