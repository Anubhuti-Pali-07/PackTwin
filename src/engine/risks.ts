import { assumptionsBehind } from './receipt'
import type { TrustSummary } from './trust'
import type { Evaluation } from './types'

/** #12 Top risks on a likelihood × impact grid (1 = low … 3 = high). Derived from the engine, not typed by hand. */
export interface Risk {
  id: string
  title: string
  detail: string
  likelihood: 1 | 2 | 3
  impact: 1 | 2 | 3
}

const IMPACT: Record<string, 1 | 2 | 3> = { R1: 2, R2: 2, R3: 3, R4: 3, R5: 2, R6: 3, R7: 2, R8: 2 }

export function computeRisks(ev: Evaluation, trust: TrustSummary, allPassUpToC: number | null): Risk[] {
  const risks: Risk[] = []
  for (const r of ev.requirements) {
    const likelihood: 1 | 2 | 3 = r.margin < 0.05 ? 3 : r.margin < 0.15 ? 2 : 1
    const pct = Math.abs(r.margin * 100).toFixed(0)
    risks.push({
      id: r.def.id,
      title: r.status === 'fail' ? `${r.def.id} ${r.def.title} fails` : `${r.def.id} ${r.def.title}: ${pct} % headroom`,
      detail: r.status === 'fail' ? `Misses its target by ${pct} % at ${ev.ambientC} °C.` : `Only ${pct} % below the limit at ${ev.ambientC} °C.`,
      likelihood,
      impact: IMPACT[r.def.id] ?? 2,
    })
  }
  if (allPassUpToC !== null && allPassUpToC < 50) {
    risks.push({
      id: 'climate',
      title: `Hot cities: fails above ${allPassUpToC} °C`,
      detail: `Passes every requirement only up to ${allPassUpToC} °C ambient (Delhi and Nagpur exceed 40 °C in May).`,
      likelihood: allPassUpToC < 40 ? 3 : 2,
      impact: 3,
    })
  }
  if (trust.measuredPct < 30) {
    const counts = new Map<string, number>()
    for (const r of ev.requirements) for (const a of assumptionsBehind(ev.values, r.value.id)) counts.set(a.id, (counts.get(a.id) ?? 0) + 1)
    const top = [...counts.entries()].sort((x, y) => y[1] - x[1]).slice(0, 2).map(([id]) => id)
    risks.push({
      id: 'evidence',
      title: `Only ${trust.measuredPct.toFixed(0)} % measured evidence`,
      detail: `Key results rest on assumptions (${top.join(', ')}). A bench test would confirm them.`,
      likelihood: 2,
      impact: 3,
    })
  }
  return risks.sort((a, b) => b.likelihood * b.impact - a.likelihood * a.impact || b.impact - a.impact).slice(0, 3)
}

/** The single most useful next step, from the weakest evidence behind the results. */
export function nextStep(ev: Evaluation, trust: TrustSummary): string {
  const failing = ev.requirements.filter((r) => r.status === 'fail')
  if (failing.length) return `Fix ${failing.map((r) => r.def.id).join(', ')} with the Conflict Negotiator, then re-check the verdict.`
  if (trust.measuredPct < 30) return 'Run the single-cell bench test and upload it in Bench-to-Twin, so the thermal numbers become measured.'
  return 'Build one prototype module and log a real delivery block to confirm the mission profile (M1–M7).'
}
