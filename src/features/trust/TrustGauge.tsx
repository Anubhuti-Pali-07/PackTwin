import { useTrust } from '../../store/useEvaluation'

/** #4 Trust Meter header gauge: share of inputs behind R1–R8 that are measured. Fills as bench data arrives. */
export function TrustGauge() {
  const t = useTrust()
  const title =
    `Evidence behind R1–R8: ${t.measured} measured, ${t.datasheet} datasheet, ${t.assumed} assumed (of ${t.total} inputs). ` +
    'Upload bench data (Bench-to-Twin) to turn assumed values into measured ones.'
  return (
    <div className="flex items-center gap-2" title={title}>
      <div className="text-right leading-tight">
        <div className="text-[10px] font-medium uppercase tracking-wide text-muted">Measured evidence</div>
        <div className="tnum text-sm font-semibold">{t.measuredPct.toFixed(0)} %</div>
      </div>
      <div className="flex h-2.5 w-24 overflow-hidden rounded-full bg-canvas ring-1 ring-line" aria-hidden>
        <div style={{ width: `${t.measuredPct}%`, background: 'var(--color-ev-measured)' }} />
        <div style={{ width: `${t.datasheetPct}%`, background: 'color-mix(in oklab, var(--color-ev-datasheet) 45%, transparent)' }} />
        <div
          style={{
            width: `${t.assumedPct}%`,
            background: 'repeating-linear-gradient(135deg, color-mix(in oklab, var(--color-ev-assumed) 35%, transparent) 0 3px, transparent 3px 6px)',
          }}
        />
      </div>
    </div>
  )
}
