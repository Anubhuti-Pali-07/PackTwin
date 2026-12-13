import { weakestEvidenceCached } from '../engine/receipt'
import { fmt, type TracedValue } from '../engine/traced'
import { useDesignStore } from '../store/designStore'
import { useEvaluation } from '../store/useEvaluation'

interface NumProps {
  v: TracedValue
  /** Which design this number belongs to (defaults to the selected design) */
  designId?: string
  requirementId?: string
  /** For aged values (Ageing Time Machine) */
  ageYears?: number
  showUnit?: boolean
  className?: string
  format?: (n: number) => string
}

/**
 * The ONLY way the UI draws an engine number.
 * Click → receipt (#3). Underline style → evidence (#4): dashed = assumed upstream, solid = measured.
 */
export function Num({ v, designId, requirementId, ageYears, showUnit = true, className = '', format = fmt }: NumProps) {
  const ev = useEvaluation(designId, { ageYears })
  const openReceipt = useDesignStore((s) => s.openReceipt)
  const evidence = ev.values[v.id] ? weakestEvidenceCached(ev.values, v.id) : v.evidence
  return (
    <button
      type="button"
      className={`num ${className}`}
      data-evidence={evidence}
      title={`${v.label}: click to see how it was worked out`}
      onClick={(e) => {
        e.stopPropagation()
        openReceipt(v.id, { designId: designId ?? ev.design.id, requirementId, ageYears })
      }}
    >
      {format(v.value)}
      {showUnit && v.unit && v.unit !== '–' && <span className="ml-0.5 text-[0.85em] text-muted">{v.unit}</span>}
    </button>
  )
}
