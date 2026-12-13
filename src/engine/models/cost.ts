import type { Trace, TracedValue } from '../traced'
import type { Design } from '../types'
import type { AppOut } from './application'
import type { CellOut } from './cell'
import type { ElecOut } from './electrical'
import { assumed } from './helpers'
import type { SensingOut } from './sensing'
import type { ThermalOut } from './thermal'

export function costModel(
  t: Trace, d: Design, cell: CellOut, elec: ElecOut, thermal: ThermalOut, sensing: SensingOut, app: AppOut, chargeEff: TracedValue, kind: 'vehicle' | 'stationary',
) {
  const sub = 'cost' as const

  const cellsCost = t.calc('cost.cells', { label: 'Cells cost', unit: '$', subsystem: sub, formula: 'C_cells = N × c_cell', vars: { N: elec.cellCount, c_cell: cell.price } }, (v) => v.N * v.c_cell)
  const bms = assumed(t, 'cost.bms', 'A26', sub)
  let thermalParts: TracedValue
  if (d.cooling === 'al-spreader') thermalParts = assumed(t, 'cost.thermalParts', 'A23', sub, 'Thermal parts cost (Al spreader)')
  else if (d.cooling === 'forced-air') thermalParts = assumed(t, 'cost.thermalParts', 'A24', sub, 'Thermal parts cost (fan + duct)')
  else thermalParts = t.input('cost.thermalParts', { label: 'Thermal parts cost (none)', value: 0, unit: '$', subsystem: sub, evidence: 'design', source: 'Natural convection: no parts' })
  const ntcCost = assumed(t, 'cost.ntcEach', 'A29', sub)
  const sensors = t.calc('cost.sensors', { label: 'Sensors cost', unit: '$', subsystem: sub, formula: 'C_sens = n × c_NTC', vars: { n: sensing.n, c_NTC: ntcCost } }, (v) => v.n * v.c_NTC)
  const busbarPerCell = assumed(t, 'cost.busbarPerCell', 'A28', sub)
  const busbars = t.calc('cost.busbars', { label: 'Busbars + welding cost', unit: '$', subsystem: sub, formula: 'C_bus = N × c_b', vars: { N: elec.cellCount, c_b: busbarPerCell } }, (v) => v.N * v.c_b)
  const enclosure = assumed(t, 'cost.enclosure', 'A27', sub)
  const assembly = assumed(t, 'cost.assembly', 'A30', sub)

  const packCost = t.calc(
    'cost.pack',
    { label: 'Pack cost', unit: '$', subsystem: sub, formula: 'C = C_cells + C_BMS + C_th + C_sens + C_bus + C_enc + C_asm', vars: { C_cells: cellsCost, C_BMS: bms, C_th: thermalParts, C_sens: sensors, C_bus: busbars, C_enc: enclosure, C_asm: assembly } },
    (v) => v.C_cells + v.C_BMS + v.C_th + v.C_sens + v.C_bus + v.C_enc + v.C_asm,
  )
  const perKWh = t.calc('cost.perKWh', { label: 'Pack cost per kWh', unit: '$/kWh', subsystem: sub, formula: 'c = C / (E_nom / 1000)', vars: { C: packCost, E_nom: elec.nominalEnergy } }, (v) => v.C / (v.E_nom / 1000))

  // #21 ₹ per km meter (operator's language)
  const fx = assumed(t, 'cost.fx', 'A18', sub)
  const tariff = assumed(t, 'cost.tariff', 'A19', sub)
  const lifeHalving = assumed(t, 'cost.lifeHalving', 'A20', sub)
  const operatingTemp = t.calc('cost.operatingTemp', { label: 'Typical operating cell temperature', unit: '°C', subsystem: sub, formula: 'T_op = (T_amb + T_avg) / 2', vars: { T_amb: app.ambient, T_avg: thermal.avgCellTemp } }, (v) => (v.T_amb + v.T_avg) / 2)
  const effectiveCycles = t.calc(
    'cost.effectiveCycles',
    { label: 'Cycle life at operating temperature', unit: 'cycles', subsystem: sub, formula: 'N_eff = N_cyc × 2^(−max(0, T_op − 25) / ΔT_½)', vars: { N_cyc: cell.cycleLife, T_op: operatingTemp, 'ΔT_½': lifeHalving } },
    (v) => v.N_cyc * 2 ** (-Math.max(0, v.T_op - 25) / v['ΔT_½']),
  )

  // #21 operator metric: ₹ per km for vehicles, ₹ per kWh delivered for stationary storage.
  let operatorMetric
  if (kind === 'vehicle') {
    const whPerKm = t.calc('cost.whPerKm', { label: 'Energy use per km', unit: 'Wh/km', subsystem: sub, formula: 'w = P_avg / v', vars: { P_avg: app.avgPower, v: app.avgSpeed } }, (v) => v.P_avg / v.v)
    const kmPerCycle = t.calc('cost.kmPerCycle', { label: 'Range per full cycle', unit: 'km', subsystem: sub, formula: 'km_c = E_use / w', vars: { E_use: elec.usableEnergy, w: whPerKm } }, (v) => v.E_use / v.w)
    const batteryPart = t.calc('cost.batteryPart', { label: 'Battery wear cost per km', unit: '₹/km', subsystem: sub, formula: 'c_bat = C × FX / (N_eff × km_c)', vars: { C: packCost, FX: fx, N_eff: effectiveCycles, km_c: kmPerCycle } }, (v) => (v.C * v.FX) / (v.N_eff * v.km_c))
    const energyPart = t.calc('cost.energyPart', { label: 'Charging energy cost per km', unit: '₹/km', subsystem: sub, formula: 'c_en = w / 1000 × tariff / η', vars: { w: whPerKm, tariff, η: chargeEff } }, (v) => (v.w / 1000) * v.tariff / v.η)
    operatorMetric = t.calc('cost.operatorMetric', { label: 'Operator cost per km', unit: '₹/km', subsystem: sub, formula: 'c_km = c_bat + c_en', vars: { c_bat: batteryPart, c_en: energyPart } }, (v) => v.c_bat + v.c_en)
  } else {
    const batteryPart = t.calc('cost.batteryPart', { label: 'Battery wear cost per kWh delivered', unit: '₹/kWh', subsystem: sub, formula: 'c_bat = C × FX / (N_eff × E_use / 1000)', vars: { C: packCost, FX: fx, N_eff: effectiveCycles, E_use: elec.usableEnergy } }, (v) => (v.C * v.FX) / ((v.N_eff * v.E_use) / 1000))
    const energyPart = t.calc('cost.energyPart', { label: 'Charging energy cost per kWh delivered', unit: '₹/kWh', subsystem: sub, formula: 'c_en = tariff / η', vars: { tariff, η: chargeEff } }, (v) => v.tariff / v.η)
    operatorMetric = t.calc('cost.operatorMetric', { label: 'Operator cost per kWh delivered', unit: '₹/kWh', subsystem: sub, formula: 'c_kWh = c_bat + c_en', vars: { c_bat: batteryPart, c_en: energyPart } }, (v) => v.c_bat + v.c_en)
  }

  const breakdown = [
    { key: 'cells', label: 'Cells', value: cellsCost },
    { key: 'bms', label: 'BMS', value: bms },
    { key: 'thermal', label: 'Thermal', value: thermalParts },
    { key: 'sensors', label: 'Sensors', value: sensors },
    { key: 'busbars', label: 'Busbars', value: busbars },
    { key: 'enclosure', label: 'Enclosure', value: enclosure },
    { key: 'assembly', label: 'Assembly', value: assembly },
  ]

  return { packCost, perKWh, operatorMetric, effectiveCycles, breakdown }
}

export type CostOut = ReturnType<typeof costModel>
