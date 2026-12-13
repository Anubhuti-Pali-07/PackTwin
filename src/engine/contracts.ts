import { statusFromMargin } from './evaluate'
import { limitOf, targetMargin, type FixTarget } from './fixes'
import { fmt, type Subsystem } from './traced'
import type { Evaluation, Status } from './types'

/**
 * #17 Interface Contracts: what each subsystem promises the others (and the outside world).
 * A broken contract names both sides, and opens the Negotiator (#2) on the same target.
 */
export type Party = Subsystem | 'rider' | 'operator' | 'vehicle'

export const PARTY_LABEL: Record<Party, string> = {
  cell: 'Cell', electrical: 'Electrical', thermal: 'Thermal', sensing: 'Sensing', protection: 'BMS', charging: 'Charging',
  mechanical: 'Mechanical', cost: 'Cost', application: 'Mission', rider: 'Rider', operator: 'Operator', vehicle: 'Vehicle',
}

export interface ContractDef {
  id: string
  from: Party
  to: Party
  promise: string
  target: (ev: Evaluation) => FixTarget
}

const req = (reqId: string) => (ev: Evaluation): FixTarget => {
  const r = ev.requirements.find((x) => x.def.id === reqId)!
  return { key: reqId, label: `${r.def.id} ${r.def.title}`, valueId: r.def.valueId, comparator: r.def.comparator, limit: r.def.target }
}

export const CONTRACTS: ContractDef[] = [
  { id: 'C1', from: 'thermal', to: 'protection', promise: 'Hottest cell is below the charge-start limit when charging starts',
    target: () => ({ key: 'C1', label: 'Hottest cell ≤ charge-start limit', valueId: 'charge.hotCellAtCharge', comparator: '<=', limit: { valueId: 'prot.chargeStartLimit' } }) },
  { id: 'C2', from: 'sensing', to: 'protection', promise: 'Hottest sensor reads within 3 K of the hottest cell',
    target: () => ({ key: 'C2', label: 'Sensor blind spot ≤ 3 K', valueId: 'sense.blindSpot', comparator: '<=', limit: 3 }) },
  { id: 'C3', from: 'cell', to: 'electrical', promise: 'Peak cell current stays within the applicable rating',
    target: () => ({ key: 'C3', label: 'Peak cell current ≤ rating', valueId: 'elec.peakCellCurrent', comparator: '<=', limit: { valueId: 'elec.peakLimit' } }) },
  { id: 'C4', from: 'cell', to: 'thermal', promise: 'RMS cell current stays within the continuous rating',
    target: () => ({ key: 'C4', label: 'RMS cell current ≤ continuous rating', valueId: 'elec.rmsCellCurrent', comparator: '<=', limit: { valueId: 'cell.continuousCurrent' } }) },
  { id: 'C5', from: 'electrical', to: 'protection', promise: 'Peak pack current stays within the BMS limit',
    target: () => ({ key: 'C5', label: 'Peak pack current ≤ BMS limit', valueId: 'elec.peakPackCurrent', comparator: '<=', limit: { valueId: 'prot.bmsCurrentLimit' } }) },
  { id: 'C6', from: 'thermal', to: 'cell', promise: 'Hottest cell stays at or below 55 °C during a ride', target: req('R4') },
  { id: 'C7', from: 'charging', to: 'cell', promise: 'Charger current fits the cell charge rating (no wasted charger)',
    target: () => ({ key: 'C7', label: 'Charger current ≤ cell charge rating', valueId: 'charge.requestedCellCurrent', comparator: '<=', limit: { valueId: 'cell.maxChargeCurrent' } }) },
  { id: 'C8', from: 'electrical', to: 'vehicle', promise: 'Voltage sag at peak power stays within the controller limit', target: req('R2') },
  { id: 'C9', from: 'electrical', to: 'rider', promise: 'Enough usable energy for one block plus reserve', target: req('R1') },
  { id: 'C10', from: 'mechanical', to: 'rider', promise: 'Pack is light enough to swap by hand', target: req('R7') },
  { id: 'C11', from: 'charging', to: 'operator', promise: 'Pack is back on the shelf in time', target: req('R5') },
  { id: 'C12', from: 'cost', to: 'operator', promise: 'Pack cost per kWh stays within budget', target: req('R8') },
]

export interface ContractResult {
  def: ContractDef
  target: FixTarget
  value: number
  limit: number
  unit: string
  status: Status
  /** "Thermal broke its promise to BMS: …" */
  sentence: string
}

export function evaluateContracts(ev: Evaluation): ContractResult[] {
  return CONTRACTS.map((def) => {
    const target = def.target(ev)
    const v = ev.values[target.valueId]
    const limit = limitOf(ev, target)
    const status = statusFromMargin(targetMargin(ev, target))
    const cmp = target.comparator === '<=' ? '≤' : '≥'
    const from = PARTY_LABEL[def.from]
    const to = PARTY_LABEL[def.to]
    const sentence =
      status === 'fail'
        ? `${from} broke its promise to ${to}: ${fmt(v.value)} ${v.unit} vs ${cmp} ${fmt(limit)} ${v.unit}.`
        : status === 'marginal'
          ? `${from} barely keeps its promise to ${to}: ${fmt(v.value)} ${v.unit} vs ${cmp} ${fmt(limit)} ${v.unit}.`
          : `${from} keeps its promise to ${to}.`
    return { def, target, value: v.value, limit, unit: v.unit, status, sentence }
  })
}
