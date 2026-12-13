import { CONTRACTS } from '../../engine/contracts'
import { targetForRequirement, type FixTarget } from '../../engine/fixes'
import type { Evaluation } from '../../engine/types'

/** Negotiator target from a key: a requirement (R1..R8) or a contract (C1..C12). */
export function targetFromKey(ev: Evaluation, key: string): FixTarget {
  if (key.startsWith('C')) {
    const c = CONTRACTS.find((x) => x.id === key)
    if (c) return c.target(ev)
  }
  return targetForRequirement(ev, key)
}
