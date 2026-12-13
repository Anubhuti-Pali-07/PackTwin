import { useMemo, useRef, useState, type MouseEvent } from 'react'
import { STATUS_META } from '../../components/ui'
import { evaluateContracts, PARTY_LABEL, type Party } from '../../engine/contracts'
import { fmt } from '../../engine/traced'
import type { Status } from '../../engine/types'
import { useDesignStore } from '../../store/designStore'
import { useEvaluation } from '../../store/useEvaluation'
import { ContractIcon } from './ContractIcon'
import { ICON_CHOICES, useContractsStore, type IconKind } from './contractsStore'

/**
 * #17 Interface Contracts as a picture: each component is an icon, each promise a straight
 * colour-coded arrow (colour = the team that makes the promise). Broken promises turn red and dashed.
 * Hover a line to see who promised what to whom. The side bar lists every contract and lets you
 * show / hide, add and remove components and connections.
 */
interface NodeDef {
  id: string
  label: string
  icon: IconKind
  x: number
  y: number
  external?: boolean
  custom?: boolean
}

interface LinkDef {
  id: string
  from: string
  to: string
  promise: string
  status: Status | 'custom'
  now: string
  sentence: string
  custom?: boolean
}

const R = 36
const W = 1000

/** Colour of each team (the line takes the colour of the side that makes the promise). */
const TEAM_COLOR: Record<string, string> = {
  cell: '#2f6fa8',
  electrical: '#d39b00',
  thermal: '#d2552b',
  sensing: '#7b4fc4',
  protection: '#1b8a55',
  charging: '#0f8b8d',
  mechanical: '#6b7280',
  cost: '#c2477e',
  vehicle: '#334155',
  rider: '#334155',
  operator: '#334155',
}
const CUSTOM_COLOR = '#475569'

const BUILT_IN: NodeDef[] = [
  { id: 'cell', label: 'Cell', icon: 'cell', x: 130, y: 80 },
  { id: 'thermal', label: 'Thermal', icon: 'thermal', x: 130, y: 270 },
  { id: 'sensing', label: 'Sensing', icon: 'sensing', x: 130, y: 450 },
  { id: 'protection', label: 'BMS', icon: 'protection', x: 390, y: 270 },
  { id: 'electrical', label: 'Electrical', icon: 'electrical', x: 650, y: 80 },
  { id: 'charging', label: 'Charging', icon: 'charging', x: 650, y: 270 },
  { id: 'mechanical', label: 'Mechanical', icon: 'mechanical', x: 650, y: 410 },
  { id: 'cost', label: 'Cost', icon: 'cost', x: 650, y: 530 },
  { id: 'vehicle', label: 'Vehicle', icon: 'vehicle', x: 890, y: 80, external: true },
  { id: 'rider', label: 'Rider', icon: 'rider', x: 890, y: 250, external: true },
  { id: 'operator', label: 'Operator', icon: 'operator', x: 890, y: 450, external: true },
]

const colorOf = (n: NodeDef | undefined) => (n ? TEAM_COLOR[n.id] ?? CUSTOM_COLOR : CUSTOM_COLOR)

export function ContractsView() {
  const ev = useEvaluation()
  const openNegotiator = useDesignStore((s) => s.openNegotiator)
  const { hidden, customNodes, customLinks } = useContractsStore()
  const results = useMemo(() => evaluateContracts(ev), [ev])
  const [hover, setHover] = useState<string | null>(null)
  const [tip, setTip] = useState<{ x: number; y: number; w: number; id: string } | null>(null)
  const box = useRef<HTMLDivElement>(null)

  // Nodes: built-ins (unless hidden) + custom ones on extra rows at the bottom.
  const customPlaced: NodeDef[] = customNodes.map((c, i) => ({ id: c.id, label: c.label, icon: c.icon, x: 120 + (i % 4) * 257, y: 680 + Math.floor(i / 4) * 150, custom: true }))
  const nodes = [...BUILT_IN.filter((n) => !hidden.includes(n.id)), ...customPlaced]
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const H = customPlaced.length ? 680 + Math.ceil(customPlaced.length / 4) * 150 - 40 : 610

  const links: LinkDef[] = [
    ...results.map((r) => ({
      id: r.def.id,
      from: r.def.from as string,
      to: r.def.to as string,
      promise: r.def.promise,
      status: r.status as Status,
      now: `${fmt(r.value)} ${r.unit} / ${r.target.comparator === '<=' ? '≤' : '≥'} ${fmt(r.limit)} ${r.unit}`,
      sentence: r.sentence,
    })),
    ...customLinks.map((l) => ({ id: l.id, from: l.from, to: l.to, promise: l.promise, status: 'custom' as const, now: 'not modelled', sentence: 'Your own promise. The engine does not check it yet.', custom: true })),
  ].filter((l) => byId.has(l.from) && byId.has(l.to))

  const broken = links.filter((l) => l.status === 'fail')
  const label = (id: string) => byId.get(id)?.label ?? PARTY_LABEL[id as Party] ?? customNodes.find((c) => c.id === id)?.label ?? id

  const onMove = (e: MouseEvent, id: string) => {
    const r = box.current?.getBoundingClientRect()
    if (r) setTip({ x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, id })
    setHover(id)
  }
  const tipLink = tip ? links.find((l) => l.id === tip.id) : null

  return (
    <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
      <Sidebar links={links} hover={hover} setHover={setHover} label={label} openNegotiator={openNegotiator} />

      <div className="min-w-0">
        {broken.length > 0 ? (
          <div className="mb-3 space-y-1.5">
            {broken.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-fail/30 bg-fail-soft px-3 py-2 text-sm">
                <span><span className="font-semibold text-fail">✗ {l.id}</span> {l.sentence}</span>
                <button onClick={() => openNegotiator(l.id)} className="rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-white">Show fixes →</button>
              </div>
            ))}
          </div>
        ) : (
          <p className="mb-3 text-sm text-pass">✓ Every team keeps its promises for {ev.design.name} at {ev.ambientC} °C.</p>
        )}

        <div ref={box} className="relative" onMouseLeave={() => { setTip(null); setHover(null) }}>
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Interface contract map">
            {links.map((l) => {
              const a = byId.get(l.from)!
              const b = byId.get(l.to)!
              const dx = b.x - a.x
              const dy = b.y - a.y
              const len = Math.hypot(dx, dy) || 1
              const ux = dx / len
              const uy = dy / len
              // two promises between the same pair: draw them side by side
              const twin = links.some((o) => o !== l && ((o.from === l.to && o.to === l.from) || (o.from === l.from && o.to === l.to)))
              // offset twins sideways: one shared direction (lower id → higher id), opposite signs
              const [p, q] = l.from < l.to ? [a, b] : [b, a]
              const cl = Math.hypot(q.x - p.x, q.y - p.y) || 1
              const off = twin ? (l.from < l.to ? 12 : -12) : 0
              const ox = (-(q.y - p.y) / cl) * off
              const oy = ((q.x - p.x) / cl) * off
              const x1 = a.x + ux * (R + 4) + ox
              const y1 = a.y + uy * (R + 4) + oy
              const x2 = b.x - ux * (R + 10) + ox
              const y2 = b.y - uy * (R + 10) + oy
              const color = l.status === 'fail' ? '#c23b14' : l.status === 'custom' ? CUSTOM_COLOR : colorOf(a)
              const dim = hover && hover !== l.id ? 0.18 : 1
              const width = hover === l.id ? 4 : l.status === 'fail' ? 3.2 : 2.4
              const dash = l.status === 'fail' ? '8 5' : l.status === 'marginal' ? '4 4' : l.status === 'custom' ? '2 5' : undefined
              const head = `${x2 + ux * 10},${y2 + uy * 10} ${x2 - uy * 6},${y2 + ux * 6} ${x2 + uy * 6},${y2 - ux * 6}`
              const t = twin ? (l.from < l.to ? 0.35 : 0.65) : 0.5
              const mx = x1 + (x2 - x1) * t
              const my = y1 + (y2 - y1) * t
              return (
                <g key={l.id} opacity={dim} style={{ cursor: l.status === 'fail' || l.status === 'marginal' ? 'pointer' : 'default' }}
                  onMouseMove={(e) => onMove(e, l.id)}
                  onClick={() => (l.status === 'fail' || l.status === 'marginal') && openNegotiator(l.id)}>
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={16} />
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={width} strokeDasharray={dash} strokeLinecap="round" />
                  <polygon points={head} fill={color} />
                  <rect x={mx - 15} y={my - 9} width={30} height={18} rx={9} fill="#fff" stroke={color} strokeWidth={1.2} />
                  <text x={mx} y={my + 4} textAnchor="middle" fontSize={10} fontWeight={700} fill={color}>{l.id}</text>
                </g>
              )
            })}

            {nodes.map((n) => {
              const c = colorOf(n)
              const st = links.filter((l) => l.from === n.id || l.to === n.id).some((l) => l.status === 'fail')
              return (
                <g key={n.id}>
                  <circle cx={n.x} cy={n.y} r={R} fill={n.external ? '#f4f6f9' : '#ffffff'} stroke={st ? '#c23b14' : c} strokeWidth={st ? 3 : 2.2} strokeDasharray={n.custom ? '5 4' : undefined} />
                  <g transform={`translate(${n.x} ${n.y})`}>
                    <ContractIcon kind={n.icon} color={c} />
                  </g>
                  {n.x === 130 && !n.custom ? (
                    <text x={n.x - R - 10} y={n.y + 5} textAnchor="end" fontSize={13} fontWeight={600} fill="#13202e">{n.label}</text>
                  ) : (
                    <text x={n.x} y={n.y + R + 17} textAnchor="middle" fontSize={13} fontWeight={600} fill="#13202e">{n.label}</text>
                  )}
                  <title>{n.label}</title>
                </g>
              )
            })}
          </svg>

          {tip && tipLink && (
            <div
              className="pointer-events-none absolute z-10 w-72 rounded-lg border border-line bg-panel p-3 text-xs shadow-xl"
              style={{ left: Math.max(0, Math.min(tip.x + 14, tip.w - 300)), top: tip.y + 14 }}
              role="tooltip"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{tipLink.id} · {label(tipLink.from)} → {label(tipLink.to)}</span>
                {tipLink.status === 'custom' ? <span className="text-muted">custom</span> : <span className={`font-semibold ${STATUS_META[tipLink.status].text}`}>{STATUS_META[tipLink.status].icon} {STATUS_META[tipLink.status].label}</span>}
              </div>
              <div className="mt-1 text-muted">Promise: <span className="text-ink">{tipLink.promise}</span></div>
              <div className="mt-1 text-muted">Now: <span className="tnum font-medium text-ink">{tipLink.now}</span></div>
              <div className="mt-1">{tipLink.sentence}</div>
              {(tipLink.status === 'fail' || tipLink.status === 'marginal') && <div className="mt-1 font-medium text-accent">Click the line for fixes</div>}
            </div>
          )}
        </div>

        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
          <span>Line colour = team that makes the promise:</span>
          {BUILT_IN.filter((n) => !n.external).map((n) => (
            <span key={n.id} className="flex items-center gap-1"><span className="inline-block h-1 w-4 rounded" style={{ background: TEAM_COLOR[n.id] }} />{n.label}</span>
          ))}
          <span className="flex items-center gap-1"><span className="inline-block h-0.5 w-5 border-t-[3px] border-dashed border-fail" />broken</span>
          <span className="flex items-center gap-1"><span className="inline-block h-0.5 w-5 border-t-2 border-dotted border-slate-500" />your own (not modelled)</span>
        </div>
      </div>
    </div>
  )
}

/* ─────────────────────────────── Side bar ─────────────────────────────── */

function Sidebar({ links, hover, setHover, label, openNegotiator }: {
  links: LinkDef[]; hover: string | null; setHover: (id: string | null) => void; label: (id: string) => string; openNegotiator: (key: string) => void
}) {
  const { hidden, customNodes, toggleHidden, addNode, removeNode, addLink, removeLink, reset } = useContractsStore()
  const allNodes = [...BUILT_IN.filter((n) => !hidden.includes(n.id)).map((n) => ({ id: n.id, label: n.label })), ...customNodes.map((c) => ({ id: c.id, label: c.label }))]

  // add component form
  const [name, setName] = useState('')
  const [icon, setIcon] = useState<IconKind>('custom')
  const [linkTo, setLinkTo] = useState('protection')
  const [dir, setDir] = useState<'gives' | 'gets'>('gives')
  const [promise, setPromise] = useState('')
  // add connection form
  const [cFrom, setCFrom] = useState('cell')
  const [cTo, setCTo] = useState('protection')
  const [cPromise, setCPromise] = useState('')

  const add = () => {
    if (!name.trim()) return
    const id = addNode(name, icon)
    if (linkTo) addLink(dir === 'gives' ? id : linkTo, dir === 'gives' ? linkTo : id, promise)
    setName('')
    setPromise('')
  }

  return (
    <aside className="space-y-5 lg:max-h-[78vh] lg:overflow-y-auto lg:pr-1">
      <section>
        <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Contracts ({links.length})</h3>
        <ul className="divide-y divide-line rounded-lg border border-line text-xs">
          {links.map((l) => {
            const st = l.status === 'custom' ? null : STATUS_META[l.status]
            const from = BUILT_IN.find((n) => n.id === l.from)
            return (
              <li key={l.id} onMouseEnter={() => setHover(l.id)} onMouseLeave={() => setHover(null)}
                className={`flex items-start gap-2 px-2.5 py-2 ${hover === l.id ? 'bg-accent-soft' : ''}`}>
                <span className="mt-1 inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: l.status === 'fail' ? '#c23b14' : l.custom ? CUSTOM_COLOR : colorOf(from) }} />
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">{l.id}</span> {label(l.from)} → {label(l.to)}
                  <span className="block text-muted">{l.promise}</span>
                  <span className="tnum block">{l.now}</span>
                </span>
                {st ? (
                  <button disabled={l.status === 'pass'} onClick={() => openNegotiator(l.id)} className={`shrink-0 font-bold ${st.text}`} title={l.status === 'pass' ? st.label : 'Show fixes'}>{st.icon}</button>
                ) : (
                  <button onClick={() => removeLink(l.id)} className="shrink-0 text-muted hover:text-fail" title="Remove this connection">✕</button>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      <section>
        <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Components</h3>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
          {BUILT_IN.map((n) => (
            <li key={n.id}>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={!hidden.includes(n.id)} onChange={() => toggleHidden(n.id)} />
                <span className="inline-block h-2 w-2 rounded-full" style={{ background: TEAM_COLOR[n.id] }} />
                {n.label}
              </label>
            </li>
          ))}
          {customNodes.map((c) => (
            <li key={c.id} className="flex items-center gap-1.5">
              <button onClick={() => removeNode(c.id)} className="text-muted hover:text-fail" title="Remove component">✕</button>
              <span className="font-medium">{c.label}</span>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-[11px] text-muted">Untick to hide a component and its promises.</p>
      </section>

      <section className="space-y-2 rounded-lg border border-line p-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Add a component</h3>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, e.g. Fuse or Cooling plate" className="h-8 w-full rounded border border-line bg-panel px-2 text-xs" />
        <select value={icon} onChange={(e) => setIcon(e.target.value as IconKind)} className="h-8 w-full rounded border border-line bg-panel px-2 text-xs">
          {ICON_CHOICES.map((o) => <option key={o.value} value={o.value}>Icon: {o.label}</option>)}
        </select>
        <div className="flex gap-1.5">
          <select value={dir} onChange={(e) => setDir(e.target.value as 'gives' | 'gets')} className="h-8 flex-1 rounded border border-line bg-panel px-1 text-xs">
            <option value="gives">promises to</option>
            <option value="gets">gets a promise from</option>
          </select>
          <select value={linkTo} onChange={(e) => setLinkTo(e.target.value)} className="h-8 flex-1 rounded border border-line bg-panel px-1 text-xs">
            <option value="">(no link)</option>
            {allNodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
          </select>
        </div>
        <input value={promise} onChange={(e) => setPromise(e.target.value)} placeholder="The promise, e.g. Opens above 200 A" className="h-8 w-full rounded border border-line bg-panel px-2 text-xs" />
        <button onClick={add} disabled={!name.trim()} className="w-full rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40">Add component</button>
      </section>

      <section className="space-y-2 rounded-lg border border-line p-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Add a connection</h3>
        <div className="flex items-center gap-1.5">
          <select value={cFrom} onChange={(e) => setCFrom(e.target.value)} className="h-8 flex-1 rounded border border-line bg-panel px-1 text-xs">
            {allNodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
          </select>
          <span className="text-xs text-muted">→</span>
          <select value={cTo} onChange={(e) => setCTo(e.target.value)} className="h-8 flex-1 rounded border border-line bg-panel px-1 text-xs">
            {allNodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
          </select>
        </div>
        <input value={cPromise} onChange={(e) => setCPromise(e.target.value)} placeholder="The promise" className="h-8 w-full rounded border border-line bg-panel px-2 text-xs" />
        <button onClick={() => { if (cFrom !== cTo) { addLink(cFrom, cTo, cPromise); setCPromise('') } }} disabled={cFrom === cTo} className="w-full rounded-md border border-accent px-3 py-1.5 text-xs font-medium text-accent disabled:opacity-40">Add connection</button>
      </section>

      <button onClick={reset} className="text-[11px] text-muted underline hover:text-fail">Reset map to the default components</button>
    </aside>
  )
}

