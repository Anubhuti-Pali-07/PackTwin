import { useState } from 'react'
import type { Assumption } from '../../data/assumptions'

/**
 * E7 assumptions register as a board of cards. Same content as the old table
 * (ID, assumption, value, basis, used by, upgrade to measured), drawn so you can see at a glance:
 * which assumptions the current design leans on, how many requirements each one feeds, and what test would remove it.
 */
export interface BoardItem extends Assumption {
  used: string[]
}

export function AssumptionBoard({ items, designName, reqIds, hot, onHot, picked }: {
  items: BoardItem[]
  designName: string
  reqIds: string[]
  hot: string | null
  onHot: (id: string | null) => void
  picked: string | null
}) {
  const [filter, setFilter] = useState<string | null>(null)
  const [showUnused, setShowUnused] = useState(true)

  const used = items.filter((a) => a.used.length > 0)
  const unused = items.filter((a) => a.used.length === 0)
  const maxUse = Math.max(1, ...items.map((a) => a.used.length))
  const match = (a: BoardItem) => !filter || a.used.includes(filter)
  const top = [...used].sort((a, b) => b.used.length - a.used.length)[0]

  return (
    <div className="space-y-4">
      {/* summary + filters */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-5">
          <Big n={used.length} label={`behind ${designName}`} color="var(--color-ev-assumed)" />
          <Big n={unused.length} label="not used now" color="var(--color-muted)" />
          {top && <Big n={top.used.length} label={`most used: ${top.id}`} color="var(--color-ink)" suffix=" req." />}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5 text-xs">
          <span className="mr-1 text-muted">Show assumptions behind</span>
          <Chip active={filter === null} onClick={() => setFilter(null)}>All</Chip>
          {reqIds.map((r) => (
            <Chip key={r} active={filter === r} onClick={() => setFilter(filter === r ? null : r)}>
              {r}
            </Chip>
          ))}
          <label className="ml-2 flex items-center gap-1.5 text-muted">
            <input type="checkbox" checked={showUnused} onChange={(e) => setShowUnused(e.target.checked)} className="accent-[var(--color-accent)]" />
            show unused
          </label>
        </div>
      </div>

      <Group title={`Used by ${designName}`} count={used.filter(match).length}>
        {used.filter(match).map((a) => (
          <Card key={a.id} a={a} maxUse={maxUse} reqIds={reqIds} hot={hot} picked={picked} onHot={onHot} />
        ))}
      </Group>

      {showUnused && !filter && unused.length > 0 && (
        <Group title={`Not used by ${designName} (kept for other designs)`} count={unused.length} muted>
          {unused.map((a) => (
            <Card key={a.id} a={a} maxUse={maxUse} reqIds={reqIds} hot={hot} picked={picked} onHot={onHot} />
          ))}
        </Group>
      )}
    </div>
  )
}

function Card({ a, maxUse, reqIds, hot, picked, onHot }: { a: BoardItem; maxUse: number; reqIds: string[]; hot: string | null; picked: string | null; onHot: (id: string | null) => void }) {
  const isUsed = a.used.length > 0
  const lit = hot === a.id || picked === a.id
  const mission = a.id.startsWith('M')
  return (
    <article
      id={`assumption-${a.id}`}
      onMouseEnter={() => onHot(a.id)}
      onMouseLeave={() => onHot(null)}
      className={`flex flex-col rounded-xl border bg-panel p-3 transition ${lit ? 'border-[var(--color-ev-assumed)] shadow-md ring-2 ring-[var(--color-ev-assumed)]/40' : 'border-line hover:shadow-sm'} ${isUsed ? '' : 'opacity-60'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span
          className="rounded-md border border-dashed px-1.5 py-0.5 text-xs font-bold"
          style={{ borderColor: 'var(--color-ev-assumed)', color: 'var(--color-ev-assumed)', background: 'var(--color-marginal-soft)' }}
        >
          {a.id}
        </span>
        <span className="text-[10px] uppercase tracking-wide text-muted">{mission ? 'Mission' : 'Engineering'}</span>
      </div>

      <h3 className="mt-2 text-[13px] font-semibold leading-snug">{a.text}</h3>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="tnum text-2xl font-semibold">{a.value}</span>
        <span className="text-xs text-muted">{a.unit === '–' ? '' : a.unit}</span>
      </div>
      <p className="mt-1 text-[11px] text-muted">
        <span className="font-medium text-ink/70">Basis: </span>
        {a.basis}
      </p>

      {/* which requirements it feeds: 8 slots, filled where used */}
      <div className="mt-2.5">
        <div className="mb-1 flex items-center justify-between text-[10px] text-muted">
          <span>Feeds</span>
          <span>{isUsed ? `${a.used.length} of ${reqIds.length}` : 'none now'}</span>
        </div>
        <div className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${reqIds.length}, minmax(0, 1fr))` }}>
          {reqIds.map((r) => {
            const on = a.used.includes(r)
            return (
              <span
                key={r}
                title={on ? `Used by ${r}` : `${r}: not used`}
                className={`rounded py-0.5 text-center text-[9px] font-semibold ${on ? 'text-white' : 'bg-canvas text-[#b4bec8]'}`}
                style={on ? { background: `color-mix(in srgb, var(--color-ev-assumed) ${55 + (45 * a.used.length) / maxUse}%, white)` } : undefined}
              >
                {r}
              </span>
            )
          })}
        </div>
      </div>

      {/* path to measured */}
      <div className="mt-3 flex items-start gap-2 rounded-lg bg-pass-soft px-2 py-1.5 text-[11px]" style={{ color: 'var(--color-ev-measured)' }}>
        <svg viewBox="0 0 16 16" width={14} height={14} style={{ width: 14, height: 14, flexShrink: 0, marginTop: 2 }} aria-hidden>
          <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>
          <span className="font-semibold">Make it measured: </span>
          {a.upgrade}
        </span>
      </div>
    </article>
  )
}

function Group({ title, count, muted, children }: { title: string; count: number; muted?: boolean; children: React.ReactNode }) {
  return (
    <section>
      <div className={`mb-2 flex items-center gap-2 text-xs font-semibold ${muted ? 'text-muted' : 'text-ink'}`}>
        {title}
        <span className="rounded-full bg-canvas px-2 py-0.5 text-[11px] font-medium ring-1 ring-line">{count}</span>
        <span className="h-px flex-1 bg-line" />
      </div>
      {count === 0 ? <p className="text-xs text-muted">No assumptions behind this requirement.</p> : <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>{children}</div>}
    </section>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`rounded-md px-2 py-1 font-medium ${active ? 'bg-ink text-white' : 'bg-panel ring-1 ring-line hover:bg-canvas'}`}>
      {children}
    </button>
  )
}

function Big({ n, label, color, suffix = '' }: { n: number; label: string; color: string; suffix?: string }) {
  return (
    <div>
      <div className="tnum text-2xl font-semibold leading-none" style={{ color }}>
        {n}
        <span className="text-sm">{suffix}</span>
      </div>
      <div className="mt-0.5 text-[11px] text-muted">{label}</div>
    </div>
  )
}