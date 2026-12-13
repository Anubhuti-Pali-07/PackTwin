import { listCells } from '../data/cells'
import { evaluate, margin, statusFromMargin } from './evaluate'
import { fmt } from './traced'
import type { Comparator, Design, EvalOptions, Evaluation, Status } from './types'

/**
 * #2 Conflict Negotiator. A "target" is anything with a limit: a requirement or an interface contract.
 * Each fix is a small change to the design record; the engine prices it (Δ value, Δ kg, Δ $).
 */
export interface FixTarget {
  key: string
  label: string
  valueId: string
  comparator: Comparator
  /** Fixed limit, or the id of a value holding the limit (e.g. the BMS charge-start limit) */
  limit: number | { valueId: string }
}

export interface Fix {
  id: string
  label: string
  apply: (d: Design) => Partial<Design> | null
}

const COOLING_NAME = { natural: 'natural convection', 'al-spreader': 'Al spreader', 'forced-air': 'forced air' } as const

export function fixCatalog(): Fix[] {
  const fixes: Fix[] = [
    { id: 'spreader', label: 'Add Al heat spreader', apply: (d) => (d.cooling === 'natural' ? { cooling: 'al-spreader' } : null) },
    { id: 'forced-air', label: 'Switch to forced air', apply: (d) => (d.cooling !== 'forced-air' ? { cooling: 'forced-air' } : null) },
    { id: 'p+1', label: 'Add a parallel cell (P + 1)', apply: (d) => (d.parallel < 12 ? { parallel: d.parallel + 1 } : null) },
    { id: 'p-1', label: 'Remove a parallel cell (P − 1)', apply: (d) => (d.parallel > 1 ? { parallel: d.parallel - 1 } : null) },
    { id: 's+1', label: 'Add a series cell (S + 1)', apply: (d) => (d.series < 20 ? { series: d.series + 1 } : null) },
    { id: 's-1', label: 'Remove a series cell (S − 1)', apply: (d) => (d.series > 10 ? { series: d.series - 1 } : null) },
    { id: 'charger+200', label: 'Bigger charger (+200 W)', apply: (d) => (d.chargerPowerW <= 2800 ? { chargerPowerW: d.chargerPowerW + 200 } : null) },
    { id: 'charger-200', label: 'Smaller charger (−200 W)', apply: (d) => (d.chargerPowerW >= 500 ? { chargerPowerW: d.chargerPowerW - 200 } : null) },
    { id: 'sensors', label: 'Add 2 sensors, distributed layout', apply: (d) => (d.sensorCount <= 10 ? { sensorCount: d.sensorCount + 2, sensorLayout: 'distributed' } : null) },
    { id: 'bms+30', label: 'Raise BMS current limit (+30 A)', apply: (d) => (d.bmsCurrentLimitA <= 220 ? { bmsCurrentLimitA: d.bmsCurrentLimitA + 30 } : null) },
  ]
  for (const c of listCells()) {
    fixes.push({ id: `cell:${c.id}`, label: `Switch to ${c.name}`, apply: (d) => (d.cellId !== c.id ? { cellId: c.id } : null) })
  }
  return fixes
}

export function describePatch(d: Design, patch: Partial<Design>): string {
  const parts: string[] = []
  if (patch.cooling) parts.push(COOLING_NAME[patch.cooling])
  if (patch.parallel !== undefined) parts.push(`${d.series}S${patch.parallel}P`)
  if (patch.series !== undefined) parts.push(`${patch.series}S${d.parallel}P`)
  if (patch.chargerPowerW !== undefined) parts.push(`${patch.chargerPowerW} W charger`)
  if (patch.sensorCount !== undefined) parts.push(`${patch.sensorCount} sensors`)
  if (patch.bmsCurrentLimitA !== undefined) parts.push(`${patch.bmsCurrentLimitA} A BMS`)
  if (patch.cellId) parts.push(listCells().find((c) => c.id === patch.cellId)?.name ?? patch.cellId)
  return parts.join(', ')
}

export function limitOf(ev: Evaluation, target: FixTarget): number {
  return typeof target.limit === 'number' ? target.limit : ev.values[target.limit.valueId].value
}

export function targetMargin(ev: Evaluation, target: FixTarget): number {
  return margin(ev.values[target.valueId].value, limitOf(ev, target), target.comparator)
}

export function targetStatus(ev: Evaluation, target: FixTarget): Status {
  return statusFromMargin(targetMargin(ev, target))
}

export interface FixProposal {
  fix: Fix
  patch: Partial<Design>
  design: Design
  ev: Evaluation
  /** New value of the target and its change */
  value: number
  delta: number
  unit: string
  solves: boolean
  newFails: string[]
  deltaMassKg: number
  deltaCostUSD: number
  priceTag: string
}

export function proposeFixes(design: Design, ambientC: number, target: FixTarget, opts: EvalOptions = {}, max = 4): FixProposal[] {
  const base = evaluate(design, ambientC, opts)
  const baseMargin = targetMargin(base, target)
  const baseFails = new Set(base.requirements.filter((r) => r.status === 'fail').map((r) => r.def.id))
  const baseValue = base.values[target.valueId].value
  const unit = base.values[target.valueId].unit
  const out: FixProposal[] = []

  for (const fix of fixCatalog()) {
    const patch = fix.apply(design)
    if (!patch) continue
    const d2 = { ...design, ...patch }
    let ev: Evaluation
    try {
      ev = evaluate(d2, ambientC, opts)
    } catch {
      continue
    }
    const m = targetMargin(ev, target)
    if (m <= baseMargin + 0.002) continue
    const value = ev.values[target.valueId].value
    const newFails = ev.requirements.filter((r) => r.status === 'fail' && !baseFails.has(r.def.id)).map((r) => r.def.id)
    const dMass = ev.values['mech.packMass'].value - base.values['mech.packMass'].value
    const dCost = ev.values['cost.pack'].value - base.values['cost.pack'].value
    const delta = value - baseValue
    out.push({
      fix, patch, design: d2, ev, value, delta, unit,
      solves: m >= 0,
      newFails,
      deltaMassKg: dMass,
      deltaCostUSD: dCost,
      priceTag: priceTag(delta, unit, dMass, dCost),
    })
  }
  out.sort((a, b) => {
    const score = (p: FixProposal) => (p.solves ? 0 : 2) + (p.newFails.length ? 1 : 0)
    return score(a) - score(b) || a.deltaCostUSD - b.deltaCostUSD || a.deltaMassKg - b.deltaMassKg
  })
  return out.slice(0, max)
}

const signed = (n: number, digits = 1) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(digits)}`

export function priceTag(delta: number, unit: string, dMass: number, dCost: number): string {
  const parts = [`${signed(delta, Math.abs(delta) < 10 ? 1 : 0)} ${unit}`]
  parts.push(`${signed(dMass, 2)} kg`)
  parts.push(`${dCost >= 0 ? '+' : '−'}$${Math.abs(dCost).toFixed(0)}`)
  return parts.join(' · ')
}

export function targetForRequirement(ev: Evaluation, reqId: string): FixTarget {
  const r = ev.requirements.find((x) => x.def.id === reqId)
  if (!r) throw new Error(`Unknown requirement ${reqId}`)
  return { key: reqId, label: `${r.def.id} ${r.def.title} ${r.def.comparator === '<=' ? '≤' : '≥'} ${fmt(r.def.target)} ${r.def.unit}`, valueId: r.def.valueId, comparator: r.def.comparator, limit: r.def.target }
}
