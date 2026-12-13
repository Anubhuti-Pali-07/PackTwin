import { useEffect, useState } from 'react'
import { ENGINE_VERSION } from '../../engine/evaluate'
import { assumptionsBehind, citation, evidenceMix, formatValue, weakestEvidence } from '../../engine/receipt'
import { fmt } from '../../engine/traced'
import { useDesignStore } from '../../store/designStore'
import { useEvaluation } from '../../store/useEvaluation'
import { EvidenceBadge, StatusBadge, EVIDENCE_META } from '../../components/ui'
import { CurrentCheckBars } from '../workbench/CurrentCheckBars'

/** #3 "Why this number?" receipt: inputs → equation with values → assumptions → source → evidence. */
export function ReceiptDrawer() {
  const receipt = useDesignStore((s) => s.receipt)
  const close = useDesignStore((s) => s.closeReceipt)
  const back = useDesignStore((s) => s.backReceipt)
  const canGoBack = useDesignStore((s) => s.receiptHistory.length > 0)

  useEffect(() => {
    if (!receipt) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [receipt, close])

  if (!receipt) return null
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Receipt">
      <button className="absolute inset-0 bg-ink/20" aria-label="Close receipt" onClick={close} />
      <aside className="relative flex h-full w-full max-w-[460px] flex-col overflow-y-auto border-l border-line bg-panel shadow-2xl">
        <ReceiptBody designId={receipt.designId} valueId={receipt.valueId} requirementId={receipt.requirementId} ageYears={receipt.ageYears} onBack={canGoBack ? back : undefined} onClose={close} />
      </aside>
    </div>
  )
}

function ReceiptBody({ designId, valueId, requirementId, ageYears, onBack, onClose }: {
  designId: string; valueId: string; requirementId?: string; ageYears?: number; onBack?: () => void; onClose: () => void
}) {
  const ev = useEvaluation(designId, { ageYears })
  const openReceipt = useDesignStore((s) => s.openReceipt)
  const openNegotiator = useDesignStore((s) => s.openNegotiator)
  const learnMode = useDesignStore((s) => s.learnMode)
  const setLearnMode = useDesignStore((s) => s.setLearnMode)
  const [copied, setCopied] = useState(false)
  const v = ev.values[valueId]
  if (!v) return <div className="p-6 text-muted">This value no longer exists for {ev.design.name}.</div>

  const req = requirementId ? ev.requirements.find((r) => r.def.id === requirementId) : undefined
  const assumptions = assumptionsBehind(ev.values, valueId)
  const weakest = weakestEvidence(ev.values, valueId)
  const mix = evidenceMix(ev.values, valueId)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(citation(ev.values, valueId, ev.design.name, ENGINE_VERSION))
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* clipboard can be blocked; ignore */
    }
  }

  return (
    <div className="flex flex-col gap-5 p-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-muted">
            Receipt · {ev.design.name} · {ev.ambientC} °C ambient{ev.ageYears > 0 ? ` · year ${ev.ageYears}` : ''}
          </div>
          <h2 className="mt-1 text-lg font-semibold leading-tight">{v.label}</h2>
        </div>
        <div className="flex shrink-0 gap-1">
          {onBack && <button onClick={onBack} className="rounded px-2 py-1 text-xs text-muted hover:bg-canvas hover:text-ink">← Back</button>}
          <button onClick={onClose} className="rounded px-2 py-1 text-xs text-muted hover:bg-canvas hover:text-ink" aria-label="Close">Esc ✕</button>
        </div>
      </header>

      <div className="flex items-baseline gap-3">
        <span className="tnum text-3xl font-semibold">{fmt(v.value)}</span>
        <span className="text-muted">{v.unit}</span>
        <EvidenceBadge evidence={v.evidence} />
      </div>

      {learnMode && <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm leading-snug" data-testid="learn-line">{plainEnglish(ev.values, valueId, req?.def.title, req?.status)}</p>}

      {req && (
        <section className="rounded-lg border border-line bg-canvas p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-semibold">
              {req.def.id} · {req.def.title} {req.def.comparator === '<=' ? '≤' : '≥'} {req.def.target} {req.def.unit}
            </div>
            <StatusBadge status={req.status} />
          </div>
          <p className="mt-1.5 text-xs text-muted"><span className="font-medium text-ink">Why this target: </span>{req.def.why}</p>
          {req.subChecks && <div className="mt-3"><CurrentCheckBars subChecks={req.subChecks} designId={designId} /></div>}
          {req.status !== 'pass' && ev.ageYears === 0 && (
            <button onClick={() => openNegotiator(req.def.id, designId)} className="mt-3 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white hover:brightness-110">
              Show fixes for {req.def.id} →
            </button>
          )}
        </section>
      )}

      {v.formula && (
        <section>
          <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Equation</h3>
          <div className="rounded-lg border border-line p-3 font-mono text-[13px] leading-relaxed">
            <div>{v.formula}</div>
            <div className="text-accent">{v.substituted}</div>
            <div className="font-semibold">= {formatValue(v)}</div>
          </div>
          {v.note && <p className="mt-1.5 text-xs text-muted">{v.note}</p>}
        </section>
      )}

      {v.inputs.length > 0 && (
        <section>
          <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Inputs</h3>
          <ul className="divide-y divide-line rounded-lg border border-line">
            {Object.entries(v.vars ?? {}).map(([sym, id]) => {
              const iv = ev.values[id]
              if (!iv) return null
              return (
                <li key={sym}>
                  <button
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-canvas"
                    onClick={() => openReceipt(id, { designId })}
                    title="Open this input's receipt"
                  >
                    <span className="min-w-0">
                      <span className="font-mono text-xs text-accent">{sym}</span>
                      <span className="ml-2 text-xs">{iv.label}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="tnum text-xs font-medium">{formatValue(iv)}</span>
                      <EvidenceBadge evidence={iv.evidence} />
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {assumptions.length > 0 && (
        <section>
          <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Assumptions behind this number</h3>
          <ul className="space-y-1.5">
            {assumptions.map((a) => (
              <li key={a.id} className="rounded-lg border border-dashed px-3 py-2 text-xs" style={{ borderColor: 'color-mix(in oklab, var(--color-ev-assumed) 50%, transparent)' }}>
                <div className="flex justify-between gap-2">
                  <span><span className="font-semibold">{a.id}</span> {a.text}</span>
                  <span className="tnum shrink-0 font-medium">{a.value} {a.unit}</span>
                </div>
                <div className="mt-0.5 text-muted">Basis: {a.basis}</div>
                <div className="mt-0.5" style={{ color: 'var(--color-ev-measured)' }}>Upgrade: {a.upgrade}</div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Evidence status</h3>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span>Weakest link:</span>
          <EvidenceBadge evidence={weakest} />
          <span className="text-muted">
            · behind it: {mix.measured} measured, {mix.datasheet} datasheet, {mix.assumed} assumed, {mix.design} design choices
          </span>
        </div>
        {v.source && <p className="mt-1.5 text-xs text-muted">Source: {v.source}</p>}
        {weakest === 'assumed' && (
          <p className="mt-1.5 text-xs text-muted">{EVIDENCE_META.assumed.hint}. Bench data (Bench-to-Twin) would upgrade it.</p>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <label className="mr-auto flex items-center gap-1.5 text-xs text-muted">
          <input type="checkbox" checked={learnMode} onChange={(e) => setLearnMode(e.target.checked)} />
          Plain-English line (Learn mode)
        </label>
        <button onClick={copy} className="rounded-md border border-line px-3 py-1.5 text-xs font-medium hover:bg-canvas">
          {copied ? 'Copied ✓' : 'Copy as citation'}
        </button>
      </div>
    </div>
  )
}

/** Learn mode: one plain-English sentence on top of the receipt. */
function plainEnglish(values: Record<string, { label: string; value: number; unit: string; inputs: string[]; evidence: string }>, id: string, reqTitle?: string, status?: string): string {
  const v = values[id]
  const lower = (x: string) => x.replace(/\s*\([^)]*\)\s*$/, '').toLowerCase()
  const what = `The ${lower(v.label)} is ${fmt(v.value)} ${v.unit === '–' ? '' : v.unit}.`.replace(' .', '.')
  let how = ''
  if (v.evidence === 'calculated' && v.inputs.length) {
    const names = v.inputs.map((i) => lower(values[i].label))
    how = ` It is worked out from the ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]}.`
  } else if (v.evidence === 'assumed') how = ' This is an engineering estimate that has not been measured yet.'
  else if (v.evidence === 'datasheet') how = ' It comes from the supplier datasheet.'
  else if (v.evidence === 'measured') how = ' It was measured on our own bench.'
  else how = ' It is a choice you set on the workbench.'
  const verdict = reqTitle && status ? ` For "${reqTitle}" that is a ${status === 'pass' ? 'pass' : status === 'marginal' ? 'near miss (marginal)' : 'fail'}.` : ''
  return what + how + verdict
}
