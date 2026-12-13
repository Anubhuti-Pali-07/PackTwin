import { getAssumption } from '../../data/assumptions'
import type { Subsystem, Trace, TracedValue } from '../traced'

/** Add an assumed input whose value comes from the assumptions register. */
export function assumed(t: Trace, id: string, assumptionId: string, subsystem: Subsystem, label?: string): TracedValue {
  const a = getAssumption(assumptionId)
  return t.input(id, {
    label: label ?? a.text,
    value: a.value,
    unit: a.unit,
    subsystem,
    evidence: 'assumed',
    assumptionId,
    source: a.basis,
  })
}

/** Add a design-choice input (set by the user on the workbench). */
export function design(t: Trace, id: string, label: string, value: number, unit: string, subsystem: Subsystem): TracedValue {
  return t.input(id, { label, value, unit, subsystem, evidence: 'design', source: 'Design record' })
}
