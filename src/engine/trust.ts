import { leaves } from './traced'
import type { Evaluation } from './types'

export interface TrustSummary {
  measured: number
  datasheet: number
  assumed: number
  total: number
  /** Share of evidence-bearing inputs behind R1–R8 that are measured, 0–100 */
  measuredPct: number
  datasheetPct: number
  assumedPct: number
}

/**
 * Trust Meter (#4): what share of the inputs behind the eight requirement results is measured.
 * Design choices are excluded (they are decisions, not evidence). Starts at 0 % until bench data (#5) arrives.
 */
export function trustSummary(ev: Evaluation): TrustSummary {
  const seen = new Map<string, string>()
  for (const r of ev.requirements) {
    for (const leaf of leaves(ev.values, r.value.id)) {
      if (leaf.evidence === 'design' || leaf.evidence === 'calculated') continue
      seen.set(leaf.id, leaf.evidence)
    }
  }
  let measured = 0, datasheet = 0, assumed = 0
  for (const e of seen.values()) {
    if (e === 'measured') measured++
    else if (e === 'datasheet') datasheet++
    else assumed++
  }
  const total = measured + datasheet + assumed
  const pct = (n: number) => (total ? (n / total) * 100 : 0)
  return { measured, datasheet, assumed, total, measuredPct: pct(measured), datasheetPct: pct(datasheet), assumedPct: pct(assumed) }
}
