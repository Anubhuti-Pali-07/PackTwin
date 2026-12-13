import type { Trace, TracedValue } from '../traced'
import type { Calibration, Design } from '../types'
import type { AppOut } from './application'
import type { CellOut } from './cell'
import type { ElecOut } from './electrical'
import { assumed } from './helpers'

const H_BY_COOLING = { natural: 'A3', 'al-spreader': 'A4', 'forced-air': 'A5' } as const
const HOTSPOT_BY_COOLING = { natural: 'A6', 'al-spreader': 'A7', 'forced-air': 'A8' } as const
const RATIO_BY_COOLING = { 'al-spreader': 'A31', 'forced-air': 'A32' } as const

/**
 * Lumped single-cell model with a hot-spot factor. PLACEHOLDER physics:
 * swap in your team's thermal model, but keep the same output ids.
 */
export function thermalModel(t: Trace, d: Design, cell: CellOut, elec: ElecOut, app: AppOut, calibration: Calibration | null) {
  const sub = 'thermal' as const
  let h: TracedValue
  if (!calibration) {
    h = assumed(t, 'thermal.h', H_BY_COOLING[d.cooling], sub)
  } else {
    // Bench-to-Twin (#5): measured natural-convection h, scaled by an assumed ratio for other cooling.
    const hNat = t.input('thermal.hNatural', { label: 'Effective h, natural (bench)', value: calibration.hNatural, unit: 'W/m²K', subsystem: sub, evidence: 'measured', source: calibration.source })
    if (d.cooling === 'natural') {
      h = t.calc('thermal.h', { label: 'Effective h used', unit: 'W/m²K', subsystem: sub, formula: 'h = h_bench', vars: { h_bench: hNat } }, (v) => v.h_bench)
    } else {
      const ratio = assumed(t, 'thermal.hRatio', RATIO_BY_COOLING[d.cooling], sub)
      h = t.calc('thermal.h', { label: 'Effective h used', unit: 'W/m²K', subsystem: sub, formula: 'h = h_bench × k_cool', vars: { h_bench: hNat, k_cool: ratio } }, (v) => v.h_bench * v.k_cool)
    }
  }
  const hotspot = assumed(t, 'thermal.hotspotFactor', HOTSPOT_BY_COOLING[d.cooling], sub)

  const heatPerCell = t.calc('thermal.heatPerCell', { label: 'Heat per cell (ride average)', unit: 'W', subsystem: sub, formula: 'Q = I_rms² × R_cell / 1000', vars: { I_rms: elec.rmsCellCurrent, R_cell: cell.resistance } }, (v) => (v.I_rms ** 2 * v.R_cell) / 1000)
  const rTh = t.calc('thermal.rTh', { label: 'Cell-to-air thermal resistance', unit: 'K/W', subsystem: sub, formula: 'R_th = 1 / (h × A)', vars: { h, A: cell.area } }, (v) => 1 / (v.h * v.A))
  const tau = t.calc('thermal.tau', { label: 'Thermal time constant', unit: 's', subsystem: sub, formula: 'τ = m / 1000 × c_p × R_th', vars: { m: cell.mass, c_p: cell.cp, R_th: rTh } }, (v) => (v.m / 1000) * v.c_p * v.R_th)
  const steadyRise = t.calc('thermal.steadyRise', { label: 'Steady-state temperature rise', unit: 'K', subsystem: sub, formula: 'ΔT_ss = Q × R_th', vars: { Q: heatPerCell, R_th: rTh } }, (v) => v.Q * v.R_th)
  const rideRise = t.calc('thermal.rideRise', { label: 'Average cell rise at end of ride', unit: 'K', subsystem: sub, formula: 'ΔT = ΔT_ss × (1 − e^(−t × 60 / τ))', vars: { ΔT_ss: steadyRise, t: app.rideTime, τ: tau } }, (v) => v.ΔT_ss * (1 - Math.exp((-v.t * 60) / v.τ)))
  const avgCellTemp = t.calc('thermal.avgCellTemp', { label: 'Average cell temperature (end of ride)', unit: '°C', subsystem: sub, formula: 'T_avg = T_amb + ΔT', vars: { T_amb: app.ambient, ΔT: rideRise } }, (v) => v.T_amb + v.ΔT)
  const hotCellTemp = t.calc('thermal.hotCellTemp', { label: 'Hottest cell temperature (end of ride)', unit: '°C', subsystem: sub, formula: 'T_hot = T_amb + ΔT × k_hot', vars: { T_amb: app.ambient, ΔT: rideRise, k_hot: hotspot } }, (v) => v.T_amb + v.ΔT * v.k_hot)

  const edgeFactor = t.calc(
    'thermal.edgeFactor',
    { label: 'Edge-cell temperature factor', unit: '×', subsystem: sub, formula: 'e = 2 − k_hot', vars: { k_hot: hotspot }, note: 'Edge cells run as far below the average as the centre runs above it.' },
    (v) => 2 - v.k_hot,
  )

  return { h, hotspot, heatPerCell, rTh, tau, steadyRise, rideRise, avgCellTemp, hotCellTemp, edgeFactor }
}

export type ThermalOut = ReturnType<typeof thermalModel>
