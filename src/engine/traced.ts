/**
 * TracedValue: every number in PackTwin carries its own "receipt".
 *
 * This one type powers the "Why this number?" receipt (#3), the Trust Meter (#4),
 * the traceability matrix (E7), the Impact Ripple (#1) and Interface Contracts (#17).
 * Never return a bare number from the engine. Wrap it with trace.input() or trace.calc().
 */

export type Evidence = 'datasheet' | 'calculated' | 'assumed' | 'measured' | 'design'

export type Subsystem =
  | 'cell'
  | 'electrical'
  | 'thermal'
  | 'sensing'
  | 'protection'
  | 'charging'
  | 'mechanical'
  | 'cost'
  | 'application'

export interface TracedValue {
  id: string
  label: string
  value: number
  unit: string
  subsystem: Subsystem
  evidence: Evidence
  /** Symbolic formula, e.g. "Q = I_rms² × R_cell" */
  formula?: string
  /** Formula with the real numbers put in, e.g. "Q = 4.70² × 0.020" */
  substituted?: string
  /** Symbol in the formula -> id of the input value */
  vars?: Record<string, string>
  /** Ids of the values this one was computed from */
  inputs: string[]
  assumptionId?: string
  source?: string
  note?: string
}

export type ValueMap = Record<string, TracedValue>

interface InputOptions {
  label: string
  value: number
  unit: string
  subsystem: Subsystem
  evidence: Exclude<Evidence, 'calculated'>
  source?: string
  assumptionId?: string
  note?: string
}

interface CalcOptions<K extends string> {
  label: string
  unit: string
  subsystem: Subsystem
  formula: string
  vars: Record<K, TracedValue>
  note?: string
}

/** Short number format used in substituted formulas and the UI. */
export function fmt(value: number, digits = 3): string {
  if (!Number.isFinite(value)) return value > 0 ? '∞' : '−∞'
  if (value === 0) return '0'
  const abs = Math.abs(value)
  if (abs >= 1000) return Math.round(value).toLocaleString('en-IN')
  if (abs >= 100) return value.toFixed(0)
  if (abs >= 10) return value.toFixed(1)
  if (abs >= 1) return value.toFixed(digits - 1)
  return value.toPrecision(digits)
}

function substitute(formula: string, vars: Record<string, TracedValue>): string {
  const eq = formula.indexOf('=')
  const lhs = eq >= 0 ? formula.slice(0, eq + 1) : ''
  let rhs = eq >= 0 ? formula.slice(eq + 1) : formula
  // Longest symbol first so "T_amb" is replaced before "T".
  const keys = Object.keys(vars).sort((a, b) => b.length - a.length)
  // Two passes with placeholders so a number never gets re-replaced.
  keys.forEach((key, i) => {
    const re = new RegExp(`(?<![\\p{L}\\p{Nd}_])${escapeRe(key)}(?![\\p{L}\\p{Nd}_])`, 'gu')
    rhs = rhs.replace(re, `\u0000${i}\u0000`)
  })
  keys.forEach((key, i) => {
    rhs = rhs.split(`\u0000${i}\u0000`).join(fmt(vars[key].value))
  })
  return lhs + rhs
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export class Trace {
  readonly values: ValueMap = {}

  input(id: string, o: InputOptions): TracedValue {
    return this.add({ id, inputs: [], ...o })
  }

  calc<K extends string>(
    id: string,
    o: CalcOptions<K>,
    fn: (v: Record<K, number>) => number,
  ): TracedValue {
    const nums = {} as Record<K, number>
    const varIds = {} as Record<string, string>
    for (const k of Object.keys(o.vars) as K[]) {
      nums[k] = o.vars[k].value
      varIds[k] = o.vars[k].id
    }
    const value = fn(nums)
    return this.add({
      id,
      label: o.label,
      value,
      unit: o.unit,
      subsystem: o.subsystem,
      evidence: 'calculated',
      formula: o.formula,
      substituted: substitute(o.formula, o.vars as Record<string, TracedValue>),
      vars: varIds,
      inputs: [...new Set(Object.values(varIds))],
      note: o.note,
    })
  }

  private add(v: TracedValue): TracedValue {
    if (this.values[v.id]) throw new Error(`Duplicate traced value id: ${v.id}`)
    this.values[v.id] = v
    return v
  }
}

/** All values upstream of `id` (inputs of inputs ...), excluding `id` itself. */
export function upstream(values: ValueMap, id: string): TracedValue[] {
  const seen = new Set<string>()
  const out: TracedValue[] = []
  const stack = [...(values[id]?.inputs ?? [])]
  while (stack.length) {
    const cur = stack.pop()!
    if (seen.has(cur)) continue
    seen.add(cur)
    const v = values[cur]
    if (!v) continue
    out.push(v)
    stack.push(...v.inputs)
  }
  return out
}

/** Leaf inputs (no further inputs) that a value depends on. */
export function leaves(values: ValueMap, id: string): TracedValue[] {
  const self = values[id]
  if (self && self.inputs.length === 0) return [self]
  return upstream(values, id).filter((v) => v.inputs.length === 0)
}
