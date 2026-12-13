import { Num } from '../../components/Num'
import { STATUS_META, StatusBadge } from '../../components/ui'
import { useDesignStore } from '../../store/designStore'
import { useEvaluation } from '../../store/useEvaluation'

/** E1 compact strip: always visible at the top. Click a requirement to open its receipt. */
export function ScorecardStrip() {
  const ev = useEvaluation()
  const openReceipt = useDesignStore((s) => s.openReceipt)
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label={`Requirement scorecard for ${ev.design.name}`}>
      <span className="mr-1 text-xs font-semibold text-muted">
        <span className="tnum text-ink">{ev.passCount}/8</span> pass
      </span>
      {ev.requirements.map((r) => {
        const m = STATUS_META[r.status]
        return (
          <button
            key={r.def.id}
            onClick={() => openReceipt(r.value.id, { requirementId: r.def.id })}
            title={`${r.def.id} ${r.def.title}: ${m.label}. ${r.def.why}`}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium ${m.bg} ${m.border} ${m.text} hover:brightness-95`}
          >
            <span aria-hidden className="font-bold">{m.icon}</span>
            <span className="text-ink">{r.def.id}</span>
            <span className="hidden text-muted xl:inline">{r.def.short}</span>
          </button>
        )
      })}
    </div>
  )
}

/** E1 full table with target, result, status and the "why this target" line. */
export function ScorecardTable({ designId }: { designId?: string }) {
  const ev = useEvaluation(designId)
  const openReceipt = useDesignStore((s) => s.openReceipt)
  const openNegotiator = useDesignStore((s) => s.openNegotiator)
  return (
    <table className="w-full text-left text-xs">
      <thead className="text-muted">
        <tr className="border-b border-line">
          <th className="py-1.5 pr-2 font-medium">Req.</th>
          <th className="py-1.5 pr-2 font-medium">What it checks</th>
          <th className="py-1.5 pr-2 text-right font-medium">Target</th>
          <th className="py-1.5 pr-2 text-right font-medium">Result</th>
          <th className="py-1.5 font-medium">Status</th>
        </tr>
      </thead>
      <tbody>
        {ev.requirements.map((r) => (
          <tr
            key={r.def.id}
            className="cursor-pointer border-b border-line/70 last:border-0 hover:bg-canvas"
            onClick={() => openReceipt(r.value.id, { designId: ev.design.id, requirementId: r.def.id })}
          >
            <td className="py-2 pr-2 font-semibold">{r.def.id}</td>
            <td className="py-2 pr-2">
              {r.def.title}
              <span className="ml-1 cursor-help text-muted" title={`Why this target: ${r.def.why}`} aria-label={`Why this target: ${r.def.why}`}>ⓘ</span>
            </td>
            <td className="tnum py-2 pr-2 text-right text-muted">
              {r.def.comparator === '<=' ? '≤' : '≥'} {r.def.target} {r.def.unit}
            </td>
            <td className="py-2 pr-2 text-right">
              <Num v={r.value} designId={ev.design.id} requirementId={r.def.id} />
            </td>
            <td className="py-2">
              <span className="flex items-center gap-2">
                <StatusBadge status={r.status} />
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
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
