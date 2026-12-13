import type { Evidence } from '../engine/traced'
import type { Status } from '../engine/types'

export const STATUS_META: Record<Status, { icon: string; label: string; text: string; bg: string; border: string }> = {
  pass: { icon: '✓', label: 'Pass', text: 'text-pass', bg: 'bg-pass-soft', border: 'border-pass/30' },
  marginal: { icon: '!', label: 'Marginal', text: 'text-marginal', bg: 'bg-marginal-soft', border: 'border-marginal/30' },
  fail: { icon: '✗', label: 'Fail', text: 'text-fail', bg: 'bg-fail-soft', border: 'border-fail/30' },
}

export const EVIDENCE_META: Record<Evidence, { label: string; color: string; hint: string }> = {
  measured: { label: 'Measured', color: 'var(--color-ev-measured)', hint: 'From our own bench test' },
  datasheet: { label: 'Datasheet', color: 'var(--color-ev-datasheet)', hint: 'From a supplier datasheet' },
  calculated: { label: 'Calculated', color: 'var(--color-ev-calculated)', hint: 'Computed by the model from other values' },
  assumed: { label: 'Assumed', color: 'var(--color-ev-assumed)', hint: 'An engineering estimate, not yet verified' },
  design: { label: 'Design choice', color: 'var(--color-ev-design)', hint: 'Set on the workbench' },
}

