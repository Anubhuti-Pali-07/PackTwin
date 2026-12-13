import type { Trace } from '../traced'
import type { Calibration, Cell } from '../types'
import type { AppOut } from './application'
import { assumed, design } from './helpers'

/**
 * Cell model: datasheet values, Bench-to-Twin overrides (#5) and ageing (#6).
 * Downstream models use `capacity` and `resistance`, which already include ageing.
 */
export function cellModel(t: Trace, cell: Cell, app: AppOut, calibration: Calibration | null, ageYears: number) {
  const ds = (id: string, label: string, value: number, unit: string) =>
    t.input(`cell.${id}`, { label, value, unit, subsystem: 'cell', evidence: 'datasheet', source: cell.source })
  const cal = calibration && calibration.cellId === cell.id ? calibration : null
  const measured = (id: string, label: string, value: number, unit: string) =>
    t.input(`cell.${id}`, { label, value, unit, subsystem: 'cell', evidence: 'measured', source: cal!.source })

  const capacityNew = ds('capacityNew', 'Cell capacity (new)', cell.capacityAh, 'Ah')
  const nominalV = ds('nominalV', 'Cell nominal voltage', cell.nominalV, 'V')
  const mass = ds('mass', 'Cell mass', cell.massG, 'g')
  const resistanceNew = cal
    ? measured('resistanceNew', 'Cell DC resistance (new, bench)', cal.rCellMOhm, 'mΩ')
    : ds('resistanceNew', 'Cell DC resistance (new)', cell.resistanceMOhm, 'mΩ')
  const pulseCurrent = ds('pulseCurrent', 'Pulse current rating', cell.pulseCurrentA, 'A')
  const pulseDuration = ds('pulseDuration', 'Pulse duration rating', cell.pulseDurationS, 's')
  const continuousCurrent = ds('continuousCurrent', 'Continuous current rating', cell.continuousCurrentA, 'A')
  const maxChargeCurrent = ds('maxChargeCurrent', 'Max charge current', cell.maxChargeCurrentA, 'A')
  const cycleLife = ds('cycleLife', 'Cycle life (to 80 %)', cell.cycleLife, 'cycles')
  const price = ds('price', 'Cell price', cell.priceUSD, '$')
  const diameter = ds('diameter', 'Cell diameter', cell.diameterMm, 'mm')
  const height = ds('height', 'Cell height', cell.heightMm, 'mm')
  const cp = cal ? measured('cp', 'Cell specific heat (bench)', cal.cp, 'J/kgK') : assumed(t, 'cell.cp', 'A9', 'cell')

  const area = t.calc(
    'cell.area',
    { label: 'Cell surface area', unit: 'm²', subsystem: 'cell', formula: 'A = (π × D × H + π × D² / 2) / 10⁶', vars: { D: diameter, H: height } },
    (v) => (Math.PI * v.D * v.H + (Math.PI * v.D ** 2) / 2) / 1e6,
  )

  // Ageing (#6). At year 0 the ageing chain is left out entirely, so its assumptions
  // (A20, A33–A35) never show up behind a fresh-pack result.
  let capacity, resistance, retention, rGrowth
  if (ageYears <= 0) {
    retention = t.input('age.retention', { label: 'Capacity retention', value: 1, unit: '–', subsystem: 'cell', evidence: 'design', source: 'New pack (year 0)' })
    rGrowth = t.input('age.rGrowth', { label: 'Resistance growth factor', value: 1, unit: '×', subsystem: 'cell', evidence: 'design', source: 'New pack (year 0)' })
    capacity = t.calc('cell.capacity', { label: 'Cell capacity', unit: 'Ah', subsystem: 'cell', formula: 'Ah_cell = Ah_new', vars: { Ah_new: capacityNew }, note: 'New cell (year 0): no ageing applied.' }, (v) => v.Ah_new)
    resistance = t.calc('cell.resistance', { label: 'Cell DC resistance', unit: 'mΩ', subsystem: 'cell', formula: 'R_cell = R_new', vars: { R_new: resistanceNew }, note: 'New cell (year 0): no ageing applied.' }, (v) => v.R_new)
  } else {
    const years = design(t, 'age.years', 'Years in service', ageYears, 'years', 'cell')
    const cyclesPerDay = assumed(t, 'age.cyclesPerDay', 'A33', 'cell')
    const lifeRise = assumed(t, 'age.lifeRise', 'A34', 'cell')
    const halving = assumed(t, 'age.halving', 'A20', 'cell')
    const rGrowthEol = assumed(t, 'age.rGrowthEol', 'A35', 'cell')
    const lifeUsed = t.calc(
      'age.lifeUsed',
      {
        label: 'Share of cycle life used',
        unit: '–',
        subsystem: 'cell',
        formula: 'u = years × 365 × n_day / (N_cyc × 2^(−max(0, T_amb − ΔT_season − 25) / ΔT_½))',
        vars: { years, n_day: cyclesPerDay, N_cyc: cycleLife, T_amb: app.ambient, ΔT_season: lifeRise, 'ΔT_½': halving },
      },
      (v) => (v.years * 365 * v.n_day) / (v.N_cyc * 2 ** (-Math.max(0, v.T_amb - v.ΔT_season - 25) / v['ΔT_½'])),
    )
    retention = t.calc(
      'age.retention',
      { label: 'Capacity retention', unit: '–', subsystem: 'cell', formula: 'r = max(0.4, 1 − 0.2 × u)', vars: { u: lifeUsed }, note: 'Linear fade to 80 % at end of rated life.' },
      (v) => Math.max(0.4, 1 - 0.2 * v.u),
    )
    rGrowth = t.calc(
      'age.rGrowth',
      { label: 'Resistance growth factor', unit: '×', subsystem: 'cell', formula: 'g = 1 + g_EOL × u', vars: { g_EOL: rGrowthEol, u: lifeUsed } },
      (v) => 1 + v.g_EOL * v.u,
    )
    capacity = t.calc('cell.capacity', { label: 'Cell capacity', unit: 'Ah', subsystem: 'cell', formula: 'Ah_cell = Ah_new × r', vars: { Ah_new: capacityNew, r: retention } }, (v) => v.Ah_new * v.r)
    resistance = t.calc('cell.resistance', { label: 'Cell DC resistance', unit: 'mΩ', subsystem: 'cell', formula: 'R_cell = R_new × g', vars: { R_new: resistanceNew, g: rGrowth } }, (v) => v.R_new * v.g)
  }

  return { capacity, nominalV, mass, resistance, pulseCurrent, pulseDuration, continuousCurrent, maxChargeCurrent, cycleLife, price, cp, area, retention, rGrowth }
}

export type CellOut = ReturnType<typeof cellModel>
