import { useEffect, useMemo, useState, type DragEvent } from 'react'
import { STATUS_META } from '../../components/ui'
import { describePatch, limitOf, proposeFixes, targetStatus, type FixProposal, type FixTarget } from '../../engine/fixes'
import { targetFromKey } from './target'
import { fmt } from '../../engine/traced'
import type { Evaluation } from '../../engine/types'
import { useDesignStore } from '../../store/designStore'
import { useEvalContext, useEvaluation } from '../../store/useEvaluation'

/**
 * #2 Conflict Negotiator: 2–4 fix cards with price tags. Drag a card (or press Preview) to see a ghost
 * of the result; Apply saves it as a new variant; Undo is always available in the header.
 */
export function Negotiator() {
  const target = useDesignStore((s) => s.negotiator)
  const close = useDesignStore((s) => s.closeNegotiator)
  useEffect(() => {
    if (!target) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [target, close])
  if (!target) return null
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 sm:p-8" role="dialog" aria-modal="true" aria-label="Conflict negotiator">
      <button className="fixed inset-0 bg-ink/25" aria-label="Close" onClick={close} />
      <div className="relative w-full max-w-4xl rounded-xl border border-line bg-panel p-5 shadow-2xl">
        <NegotiatorBody designId={target.designId} targetKey={target.key} onClose={close} />
      </div>
    </div>
  )
}

function NegotiatorBody({ designId, targetKey, onClose }: { designId: string; targetKey: string; onClose: () => void }) {
  const ev = useEvaluation(designId)
  const ctx = useEvalContext()
  const createVariant = useDesignStore((s) => s.createVariant)
  const target = targetFromKey(ev, targetKey)
  const proposals = useMemo(() => proposeFixes(ev.design, ev.ambientC, target, ctx), [ev, target, ctx])
  const [preview, setPreview] = useState<FixProposal | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [applied, setApplied] = useState<string | null>(null)
  const cur = ev.values[target.valueId]
  const status = targetStatus(ev, target)
  const cmp = target.comparator === '<=' ? '≤' : '≥'

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const id = e.dataTransfer.getData('text/plain')
    const p = proposals.find((x) => x.fix.id === id)
    if (p) setPreview(p)
  }

  const apply = (p: FixProposal) => {
    const id = createVariant(ev.design.id, p.patch, p.fix.label)
    setApplied(id)
  }

  if (applied) {
    return (
      <div className="space-y-3 text-center">
        <div className="text-3xl text-pass">✓</div>
        <p className="text-sm">Saved as a new variant and selected it. Your original design is unchanged.</p>
        <div className="flex justify-center gap-2">
          <button onClick={() => { useDesignStore.getState().undo(); onClose() }} className="rounded-md border border-line px-3 py-1.5 text-xs hover:bg-canvas">Undo</button>
          <button onClick={onClose} className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white">Done</button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-muted">Conflict negotiator · {ev.design.name} · {ev.ambientC} °C</div>
          <h2 className="mt-1 text-lg font-semibold">{target.label}</h2>
          <p className="mt-0.5 text-sm">
            Now <span className="tnum font-semibold">{fmt(cur.value)} {cur.unit}</span> vs {cmp} {fmt(limitOf(ev, target))} {cur.unit}{' '}
            <span className={`font-semibold ${STATUS_META[status].text}`}>{STATUS_META[status].icon} {STATUS_META[status].label}</span>
          </p>
        </div>
        <button onClick={onClose} className="rounded px-2 py-1 text-xs text-muted hover:bg-canvas">Esc ✕</button>
      </header>

      {proposals.length === 0 ? (
        <p className="text-sm text-muted">No single change in the fix catalogue improves this. Try the workbench, or a different cell in Setup.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
          <div className="grid gap-3 sm:grid-cols-2">
            {proposals.map((p) => (
              <article
                key={p.fix.id}
                draggable
                onDragStart={(e) => e.dataTransfer.setData('text/plain', p.fix.id)}
                className={`cursor-grab rounded-lg border bg-panel p-3 shadow-sm active:cursor-grabbing ${p.newFails.length ? 'wobble border-marginal/50' : 'border-line'} ${preview?.fix.id === p.fix.id ? 'ring-2 ring-accent' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold">{p.fix.label}</h3>
                  {p.solves ? <span className="shrink-0 rounded bg-pass-soft px-1.5 py-0.5 text-[11px] font-semibold text-pass">✓ solves</span> : <span className="shrink-0 rounded bg-canvas px-1.5 py-0.5 text-[11px] text-muted">improves</span>}
                </div>
                <p className="mt-0.5 text-[11px] text-muted">{describePatch(ev.design, p.patch)}</p>
                <div className="mt-2 rounded bg-canvas px-2 py-1 font-mono text-xs" title="Change in the target · change in mass · change in pack cost">{p.priceTag}</div>
                {p.newFails.length > 0 && <p className="mt-1.5 text-[11px] font-medium text-marginal">! Creates a new fail: {p.newFails.join(', ')}</p>}
                <div className="mt-2 flex gap-1.5">
                  <button onClick={() => setPreview(p)} className="rounded border border-line px-2 py-1 text-[11px] hover:bg-canvas">Preview</button>
                  <button onClick={() => apply(p)} className="rounded bg-accent px-2 py-1 text-[11px] font-medium text-white hover:brightness-110">Apply as variant</button>
                </div>
              </article>
            ))}
          </div>

          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            className={`rounded-lg border-2 border-dashed p-3 ${dragOver ? 'border-accent bg-accent-soft' : 'border-line'}`}
            aria-label="Preview area: drop a fix card here"
          >
            {!preview ? (
              <p className="py-10 text-center text-xs text-muted">Drag a fix card here (or press Preview) to see a ghost of the result before you commit.</p>
            ) : (
              <GhostPreview base={ev} p={preview} target={target} onApply={() => apply(preview)} />
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function GhostPreview({ base, p, target, onApply }: { base: Evaluation; p: FixProposal; target: FixTarget; onApply: () => void }) {
  return (
    <div className="space-y-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-muted">Ghost preview</div>
      <p className="text-sm">
        {target.label.split(' ')[0]}: <span className="tnum">{fmt(base.values[target.valueId].value)}</span> → <span className="tnum font-semibold">{fmt(p.value)} {p.unit}</span>
      </p>
      <div className="grid grid-cols-4 gap-1.5">
        {p.ev.requirements.map((r) => {
          const was = base.requirements.find((x) => x.def.id === r.def.id)!.status
          const m = STATUS_META[r.status]
          const changed = was !== r.status
          return (
            <div key={r.def.id} className={`rounded border border-dashed px-1.5 py-1 text-center text-[11px] ${m.bg} ${m.text} ${changed ? 'font-bold ring-1 ring-current' : 'opacity-80'}`} title={changed ? `${r.def.id}: ${was} → ${r.status}` : r.def.id}>
              {m.icon} {r.def.id}
            </div>
          )
        })}
      </div>
      <p className="text-xs text-muted">
        {p.ev.passCount}/8 pass (was {base.passCount}/8) · {p.priceTag}
      </p>
      <button onClick={onApply} className="w-full rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white hover:brightness-110">Apply as new variant</button>
    </div>
  )
}
