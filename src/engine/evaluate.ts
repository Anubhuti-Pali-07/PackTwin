import { APPLICATION } from '../data/application'
import { getCell } from '../data/cells'
import { requirementsFor } from '../data/requirements'
import { applicationModel } from './models/application'
import { cellModel } from './models/cell'
import { chargingModel } from './models/charging'
import { costModel } from './models/cost'
import { electricalModel } from './models/electrical'
import { mechanicalModel } from './models/mechanical'
import { protectionModel } from './models/protection'
import { sensingModel } from './models/sensing'
import { thermalModel } from './models/thermal'
import { Trace, type TracedValue } from './traced'
import type { Comparator, Design, EvalOptions, Evaluation, RequirementDef, RequirementResult, Status, SubCheck } from './types'

export const ENGINE_VERSION = '0.2.0'
export const MARGINAL_BAND = 0.05

export function margin(value: number, target: number, comparator: Comparator): number {
  const denom = Math.abs(target) || 1
  return comparator === '<=' ? (target - value) / denom : (value - target) / denom
}

export function statusFromMargin(m: number): Status {
  if (m < 0) return 'fail'
  if (m < MARGINAL_BAND) return 'marginal'
  return 'pass'
}

const STATUS_RANK: Record<Status, number> = { pass: 0, marginal: 1, fail: 2 }
export const worstStatus = (a: Status, b: Status): Status => (STATUS_RANK[a] >= STATUS_RANK[b] ? a : b)

function evaluateRequirement(def: RequirementDef, value: TracedValue, subChecks?: SubCheck[]): RequirementResult {
  const m = margin(value.value, def.target, def.comparator)
  let status = statusFromMargin(m)
  if (subChecks) for (const s of subChecks) status = worstStatus(status, s.status)
  return { def, value, status, margin: m, subChecks }
}

function subCheck(label: string, value: TracedValue, limit: TracedValue): SubCheck {
  return { label, value, limit, comparator: '<=', status: statusFromMargin(margin(value.value, limit.value, '<=')) }
}

/** Run every subsystem model for one design. Pure function: same input, same output. */
export function evaluate(design: Design, ambientC: number, opts: EvalOptions = {}): Evaluation {
  const app = opts.app ?? APPLICATION
  const calibration = opts.calibration ?? null
  const ageYears = opts.ageYears ?? 0
  const t = new Trace()
  const cellSpec = getCell(design.cellId)

  const appOut = applicationModel(t, app, ambientC)
  const cell = cellModel(t, cellSpec, appOut, calibration, ageYears)
  const elec = electricalModel(t, design, cell, appOut)
  const thermal = thermalModel(t, design, cell, elec, appOut, calibration)
  const sensing = sensingModel(t, design, thermal, elec, appOut)
  const prot = protectionModel(t, design, elec)
  const charging = chargingModel(t, design, cell, elec, thermal, sensing, prot, appOut)
  const mech = mechanicalModel(t, design, cell, elec)
  const cost = costModel(t, design, cell, elec, thermal, sensing, appOut, charging.eff, app.kind)

  const requirements = requirementsFor(app).map((def) => {
    const value = t.values[def.valueId]
    if (!value) throw new Error(`Requirement ${def.id} points to missing value ${def.valueId}`)
    if (def.id === 'R3') {
      return evaluateRequirement(def, value, [
        subCheck('Peak current vs pulse rating', elec.peakCellCurrent, elec.peakLimit),
        subCheck('RMS current vs continuous rating', elec.rmsCellCurrent, cell.continuousCurrent),
      ])
    }
    return evaluateRequirement(def, value)
  })

  return {
    design,
    ambientC,
    app,
    calibration,
    ageYears,
    values: t.values,
    requirements,
    passCount: requirements.filter((r) => r.status !== 'fail').length,
    massBreakdown: mech.breakdown,
    costBreakdown: cost.breakdown,
  }
}
