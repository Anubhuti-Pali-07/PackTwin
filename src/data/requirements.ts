import type { Application, RequirementDef } from '../engine/types'

/**
 * R1–R8. PLACEHOLDER targets: replace with the targets in your Round 1 / Round 2 brief.
 * `valueId` must match an id produced by the engine.
 */
export const REQUIREMENTS: RequirementDef[] = [
  { id: 'R1', title: 'Usable energy', short: 'Energy', comparator: '>=', target: 750, unit: 'Wh', valueId: 'elec.usableEnergy',
    why: 'One 45-min delivery block at ~1 kW average plus a reserve so the rider is never stranded.' },
  { id: 'R2', title: 'Voltage sag at peak power', short: 'Sag', comparator: '<=', target: 12, unit: '%', valueId: 'elec.sagPct',
    why: 'Above ~12 % sag the motor controller hits under-voltage and cuts power on hills.' },
  { id: 'R3', title: 'Cell current within rating', short: 'Current', comparator: '<=', target: 100, unit: '% of rating', valueId: 'elec.currentUtilisation',
    why: 'Running a cell above its rated current shortens life and can trigger venting. Checked against both pulse and continuous ratings.' },
  { id: 'R4', title: 'Peak cell temperature (ride)', short: 'Temp', comparator: '<=', target: 55, unit: '°C', valueId: 'thermal.hotCellTemp',
    why: '≤ 55 °C keeps NMC ageing acceptable and leaves margin to the 60 °C BMS cut-off.' },
  { id: 'R5', title: 'Swap turnaround (wait + charge)', short: 'Turnaround', comparator: '<=', target: 90, unit: 'min', valueId: 'charge.turnaround',
    why: 'A swap station needs each pack back on the shelf within 90 min to keep stock low.' },
  { id: 'R6', title: 'Hottest cell at charge start', short: 'Charge temp', comparator: '<=', target: 45, unit: '°C', valueId: 'charge.hotCellAtCharge',
    why: 'Charging NMC above 45 °C accelerates lithium plating and ageing.' },
  { id: 'R7', title: 'Pack mass', short: 'Mass', comparator: '<=', target: 12, unit: 'kg', valueId: 'mech.packMass',
    why: 'A swap pack is lifted by hand many times a day; 12 kg is the ergonomic limit.' },
  { id: 'R8', title: 'Pack cost', short: 'Cost', comparator: '<=', target: 380, unit: '$/kWh', valueId: 'cost.perKWh',
    why: 'Above this the operator\'s cost per km beats petrol only after too many years.' },
]

/** Requirement targets for an application template (overrides applied). */
export function requirementsFor(app: Application): RequirementDef[] {
  const o = app.requirementOverrides ?? {}
  return REQUIREMENTS.map((r) => (o[r.id] !== undefined ? { ...r, target: o[r.id]!, why: `${r.why} (Target set for: ${app.name}.)` } : r))
}
