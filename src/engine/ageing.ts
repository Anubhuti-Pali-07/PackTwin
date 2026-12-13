import { evaluate } from './evaluate'
import type { Design, EvalOptions } from './types'

/** #6 Ageing Time Machine: the year (0–5) at which each requirement first fails ("tombstones"). */
export interface Tombstone {
  requirementId: string
  year: number
}

export function ageingTombstones(design: Design, ambientC: number, opts: EvalOptions = {}, maxYears = 5, step = 0.1): Tombstone[] {
  const out: Tombstone[] = []
  const dead = new Set<string>()
  for (let i = 0; i <= Math.round(maxYears / step); i++) {
    const year = Math.round(i * step * 10) / 10
    const ev = evaluate(design, ambientC, { ...opts, ageYears: year })
    for (const r of ev.requirements) {
      if (r.status === 'fail' && !dead.has(r.def.id)) {
        dead.add(r.def.id)
        out.push({ requirementId: r.def.id, year })
      }
    }
  }
  return out
}

/** Highest ambient (°C, integer) at which every requirement still passes, or null if none in range. */
export function allPassUpTo(design: Design, opts: EvalOptions = {}, from = 25, to = 50): number | null {
  let best: number | null = null
  for (let amb = from; amb <= to; amb++) {
    const ev = evaluate(design, amb, opts)
    if (ev.requirements.every((r) => r.status !== 'fail')) best = amb
    else if (best !== null) break
  }
  return best
}
