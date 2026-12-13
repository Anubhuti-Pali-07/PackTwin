import type { Trace, TracedValue } from '../traced'
import type { Design } from '../types'
import type { CellOut } from './cell'
import type { ElecOut } from './electrical'
import { assumed } from './helpers'

/**
 * F0: bottom-up mass breakdown (cells, busbars, thermal parts, BMS, enclosure, wiring).
 * Replaces the old single "assumed module mass" so R7 can be checked part by part.
 */
export function mechanicalModel(t: Trace, d: Design, cell: CellOut, elec: ElecOut) {
  const sub = 'mechanical' as const

  const cells = t.calc('mech.cellsMass', { label: 'Cells', unit: 'kg', subsystem: sub, formula: 'm_cells = N × m_cell / 1000', vars: { N: elec.cellCount, m_cell: cell.mass } }, (v) => (v.N * v.m_cell) / 1000)
  const busbarPerCell = assumed(t, 'mech.busbarPerCell', 'A14', sub)
  const busbars = t.calc('mech.busbarMass', { label: 'Busbars + welds', unit: 'kg', subsystem: sub, formula: 'm_bus = N × m_b / 1000', vars: { N: elec.cellCount, m_b: busbarPerCell } }, (v) => (v.N * v.m_b) / 1000)

  let thermalParts: TracedValue
  if (d.cooling === 'al-spreader') thermalParts = assumed(t, 'mech.thermalParts', 'A21', sub, 'Thermal parts (Al spreader)')
  else if (d.cooling === 'forced-air') thermalParts = assumed(t, 'mech.thermalParts', 'A22', sub, 'Thermal parts (fan + duct)')
  else thermalParts = t.input('mech.thermalParts', { label: 'Thermal parts (none)', value: 0, unit: 'kg', subsystem: sub, evidence: 'design', source: 'Natural convection: no parts' })

  const bms = assumed(t, 'mech.bmsMass', 'A25', sub)
  const encFixed = assumed(t, 'mech.enclosureFixed', 'A15', sub)
  const encPerCell = assumed(t, 'mech.enclosurePerCell', 'A16', sub)
  const enclosure = t.calc('mech.enclosureMass', { label: 'Enclosure + holders', unit: 'kg', subsystem: sub, formula: 'm_enc = m_0 + N × m_c / 1000', vars: { m_0: encFixed, N: elec.cellCount, m_c: encPerCell } }, (v) => v.m_0 + (v.N * v.m_c) / 1000)
  const wiring = assumed(t, 'mech.wiringMass', 'A17', sub)

  const packMass = t.calc(
    'mech.packMass',
    { label: 'Pack mass', unit: 'kg', subsystem: sub, formula: 'm = m_cells + m_bus + m_th + m_BMS + m_enc + m_wire', vars: { m_cells: cells, m_bus: busbars, m_th: thermalParts, m_BMS: bms, m_enc: enclosure, m_wire: wiring } },
    (v) => v.m_cells + v.m_bus + v.m_th + v.m_BMS + v.m_enc + v.m_wire,
  )
  const specificEnergy = t.calc('mech.specificEnergy', { label: 'Pack specific energy', unit: 'Wh/kg', subsystem: sub, formula: 'e = E_nom / m', vars: { E_nom: elec.nominalEnergy, m: packMass } }, (v) => v.E_nom / v.m)

  const breakdown = [
    { key: 'cells', label: 'Cells', value: cells },
    { key: 'busbars', label: 'Busbars', value: busbars },
    { key: 'thermal', label: 'Thermal', value: thermalParts },
    { key: 'bms', label: 'BMS', value: bms },
    { key: 'enclosure', label: 'Enclosure', value: enclosure },
    { key: 'wiring', label: 'Wiring', value: wiring },
  ]

  return { cells, busbars, thermalParts, bms, enclosure, wiring, packMass, specificEnergy, breakdown }
}

export type MechOut = ReturnType<typeof mechanicalModel>
