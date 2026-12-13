import { byAssumptionId, getAssumption, type Assumption } from '../data/assumptions'
import { fmt, leaves, upstream, type Evidence, type TracedValue, type ValueMap } from './traced'

/** Assumptions anywhere upstream of a value (what the "assumption IDs" line of a receipt shows). */
export function assumptionsBehind(values: ValueMap, id: string): Assumption[] {
  const self = values[id]
  const all = self ? [self, ...upstream(values, id)] : []
  const byId = new Map<string, Assumption>()
  for (const v of all) {
    if (!v.assumptionId || byId.has(v.assumptionId)) continue
    // The value actually used comes from the traced input (mission values depend on the template).
    byId.set(v.assumptionId, { ...getAssumption(v.assumptionId), value: v.value, unit: v.unit || getAssumption(v.assumptionId).unit, basis: v.source ?? getAssumption(v.assumptionId).basis })
  }
  return [...byId.values()].sort(byAssumptionId)
}

/** Evidence mix of the leaf inputs behind a value. */
export function evidenceMix(values: ValueMap, id: string): Record<Exclude<Evidence, 'calculated'>, number> {
  const mix = { datasheet: 0, assumed: 0, measured: 0, design: 0 }
  for (const v of leaves(values, id)) {
    if (v.evidence !== 'calculated') mix[v.evidence]++
  }
  return mix
}

/** Weakest evidence behind a value: assumed < datasheet < measured. Design choices are ignored. */
export function weakestEvidence(values: ValueMap, id: string): Evidence {
  const self = values[id]
  if (self && self.evidence !== 'calculated') return self.evidence
  const mix = evidenceMix(values, id)
  if (mix.assumed > 0) return 'assumed'
  if (mix.datasheet > 0) return 'datasheet'
  if (mix.measured > 0) return 'measured'
  return 'design'
}

export function formatValue(v: TracedValue): string {
  return `${fmt(v.value)} ${v.unit}`.trim()
}

/** "Copy as citation" text for a receipt. */
export function citation(values: ValueMap, id: string, designName: string, engineVersion: string): string {
  const v = values[id]
  if (!v) return ''
  const parts = [`${v.label} = ${formatValue(v)} (${designName}, PackTwin engine v${engineVersion}).`]
  if (v.formula) parts.push(`Model: ${v.formula}; with values: ${v.substituted}.`)
  const as = assumptionsBehind(values, id)
  if (as.length) parts.push(`Assumptions: ${as.map((a) => `${a.id} ${a.text} = ${a.value} ${a.unit}`).join('; ')}.`)
  parts.push(`Evidence: ${weakestEvidence(values, id)}.`)
  return parts.join(' ')
}

const weakestCache = new WeakMap<ValueMap, Map<string, Evidence>>()
/** Cached version of weakestEvidence for rendering many numbers. */
export function weakestEvidenceCached(values: ValueMap, id: string): Evidence {
  let m = weakestCache.get(values)
  if (!m) {
    m = new Map()
    weakestCache.set(values, m)
  }
  let e = m.get(id)
  if (!e) {
    e = weakestEvidence(values, id)
    m.set(id, e)
  }
  return e
}
