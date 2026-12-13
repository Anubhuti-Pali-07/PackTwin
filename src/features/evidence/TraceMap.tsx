import { Num } from '../../components/Num'
import { EVIDENCE_META, STATUS_META } from '../../components/ui'
import { assumptionsBehind, evidenceMix, weakestEvidence } from '../../engine/receipt'
import { upstream, type Subsystem } from '../../engine/traced'
import type { Evaluation } from '../../engine/types'
import { useDesignStore } from '../../store/designStore'
import { ContractIcon } from '../contracts/ContractIcon'
import type { IconKind } from '../contracts/contractsStore'

/**
 * E7 traceability as flow cards: one card per requirement, reading left to right
 * components → assumptions → model → result, with an evidence bar underneath.
 * Same content as the old matrix. Click a card for its receipt; hover an assumption to light it up in the register.
 */
const SUBSYSTEM: Record<Subsystem, { label: string; icon: IconKind; color: string }> = {
  cell: { label: 'Cell', icon: 'cell', color: '#c27c0e' },
  electrical: { label: 'Electrical', icon: 'electrical', color: '#1f5fbf' },
  thermal: { label: 'Thermal', icon: 'thermal', color: '#c23b14' },
  sensing: { label: 'Sensing', icon: 'sensing', color: '#0f8b8d' },
  protection: { label: 'Protection', icon: 'protection', color: '#6b4fa8' },
  charging: { label: 'Charging', icon: 'charging', color: '#1b7a50' },
  mechanical: { label: 'Mechanical', icon: 'mechanical', color: '#5b6b7c' },
  cost: { label: 'Cost', icon: 'cost', color: '#a5660b' },
  application: { label: 'Mission', icon: 'vehicle', color: '#13202e' },
}

const STATUS_BAR: Record<string, string> = { pass: 'var(--color-pass)', marginal: 'var(--color-marginal)', fail: 'var(--color-fail)' }

export function TraceMap({ ev, hot, onHot, onPick }: { ev: Evaluation; hot: string | null; onHot: (id: string | null) => void; onPick: (id: string) => void }) {
  const openReceipt = useDesignStore((s) => s.openReceipt)
  return (
    <div className="grid gap-3 xl:grid-cols-2">
      {ev.requirements.map((r) => {
        const up = upstream(ev.values, r.value.id)
        const subsystems = [...new Set([r.value, ...up].map((v) => v.subsystem))]
        const as = assumptionsBehind(ev.values, r.value.id)
        const mix = evidenceMix(ev.values, r.value.id)
        const weakest = weakestEvidence(ev.values, r.value.id)
        const total = Math.max(1, mix.datasheet + mix.assumed + mix.measured)
        const st = STATUS_META[r.status]
        const lit = hot !== null && as.some((a) => a.id === hot)
        return (
          <div
            key={r.def.id}
            role="button"
            tabIndex={0}
            onClick={() => openReceipt(r.value.id, { requirementId: r.def.id })}
            onKeyDown={(e) => e.key === 'Enter' && openReceipt(r.value.id, { requirementId: r.def.id })}
            className={`group relative cursor-pointer overflow-hidden rounded-xl border bg-panel p-3 pl-4 transition hover:shadow-md ${lit ? 'border-[var(--color-ev-assumed)] ring-2 ring-[var(--color-ev-assumed)]/40' : 'border-line'} ${hot && !lit ? 'opacity-45' : ''}`}
          >
            <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: STATUS_BAR[r.status] }} />

            {/* header: requirement + result */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-ink text-xs font-bold text-white">{r.def.id}</span>
                <div className="text-sm font-semibold leading-tight">{r.def.title}</div>
              </div>
              <div className="flex shrink-0 items-center gap-2" onClick={(e) => e.stopPropagation()}>
                <span className="text-base font-semibold"><Num v={r.value} requirementId={r.def.id} /></span>
                <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${st.text} ${st.bg} ${st.border}`}>{st.icon} {st.label}</span>
              </div>
            </div>

            {/* pipeline */}
            <div className="mt-3 grid grid-cols-[minmax(0,1fr)_14px_minmax(0,1fr)_14px_minmax(0,1.2fr)] items-stretch gap-1.5">
              <Stage title="Components">
                <div className="flex flex-wrap gap-1">
                  {subsystems.map((s) => {
                    const m = SUBSYSTEM[s]
                    return (
                      <span key={s} title={m.label} className="flex items-center gap-1 rounded-md bg-panel px-1 py-0.5 text-[10px] ring-1 ring-line">
                        <svg viewBox="-20 -20 40 40" className="h-4 w-4"><ContractIcon kind={m.icon} color={m.color} /></svg>
                        {m.label}
                      </span>
                    )
                  })}
                </div>
              </Stage>
              <Arrow />
              <Stage title={`Assumptions (${as.length})`}>
                <div className="flex flex-wrap gap-1">
                  {as.length === 0 && <span className="text-[11px] text-muted">none</span>}
                  {as.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      title={`${a.text} = ${a.value} ${a.unit}`}
                      onMouseEnter={() => onHot(a.id)}
                      onMouseLeave={() => onHot(null)}
                      onClick={(e) => {
                        e.stopPropagation()
                        onPick(a.id)
                      }}
                      className={`rounded border border-dashed px-1.5 py-0.5 text-[10px] font-semibold ${hot === a.id ? 'bg-[var(--color-ev-assumed)] text-white' : 'bg-marginal-soft'}`}
                      style={{ borderColor: 'var(--color-ev-assumed)', color: hot === a.id ? undefined : 'var(--color-ev-assumed)' }}
                    >
                      {a.id}
                    </button>
                  ))}
                </div>
              </Stage>
              <Arrow />
              <Stage title="Model">
                <code className="block break-words font-mono text-[10.5px] leading-snug text-ink">{r.value.formula}</code>
              </Stage>
            </div>

            {/* evidence bar */}
            <div className="mt-3 flex items-center gap-3">
              <div className="flex h-2.5 flex-1 overflow-hidden rounded-full bg-canvas ring-1 ring-line" title="Evidence behind this result">
                <span style={{ width: `${(mix.measured / total) * 100}%`, background: EVIDENCE_META.measured.color }} />
                <span style={{ width: `${(mix.datasheet / total) * 100}%`, background: EVIDENCE_META.datasheet.color }} />
                <span style={{ width: `${(mix.assumed / total) * 100}%`, background: EVIDENCE_META.assumed.color, opacity: 0.85 }} />
              </div>
              <div className="flex shrink-0 gap-2 text-[10.5px] text-muted">
                <span><b style={{ color: EVIDENCE_META.datasheet.color }}>{mix.datasheet}</b> datasheet</span>
                <span><b style={{ color: EVIDENCE_META.assumed.color }}>{mix.assumed}</b> assumed</span>
                <span><b style={{ color: EVIDENCE_META.measured.color }}>{mix.measured}</b> measured</span>
              </div>
              <span className="shrink-0 rounded border px-1.5 py-0.5 text-[10.5px] font-semibold" style={{ color: EVIDENCE_META[weakest].color, borderColor: EVIDENCE_META[weakest].color }} title="Weakest evidence behind this result">
                weakest: {EVIDENCE_META[weakest].label}
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function Stage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-canvas/70 p-2">
      <div className="mb-1 text-[9.5px] font-semibold uppercase tracking-wide text-muted">{title}</div>
      {children}
    </div>
  )
}

function Arrow() {
  return (
    <svg viewBox="0 0 14 24" className="h-6 w-3.5 self-center text-[#9aa7b4]" aria-hidden>
      <path d="M2 4 L11 12 L2 20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
