import type { Trace } from '../traced'
import type { Design } from '../types'
import type { AppOut } from './application'
import type { CellOut } from './cell'
import { assumed, design } from './helpers'

export function electricalModel(t: Trace, d: Design, cell: CellOut, app: AppOut) {
  const S = design(t, 'elec.series', 'Cells in series (S)', d.series, '–', 'electrical')
  const P = design(t, 'elec.parallel', 'Cells in parallel (P)', d.parallel, '–', 'electrical')
  const sub = 'electrical' as const

  const cellCount = t.calc('elec.cellCount', { label: 'Cell count', unit: 'cells', subsystem: sub, formula: 'N = S × P', vars: { S, P } }, (v) => v.S * v.P)
  const packVoltage = t.calc('elec.packVoltage', { label: 'Pack nominal voltage', unit: 'V', subsystem: sub, formula: 'V_pack = S × V_cell', vars: { S, V_cell: cell.nominalV } }, (v) => v.S * v.V_cell)
  const packCapacity = t.calc('elec.packCapacity', { label: 'Pack capacity', unit: 'Ah', subsystem: sub, formula: 'Ah_pack = P × Ah_cell', vars: { P, Ah_cell: cell.capacity } }, (v) => v.P * v.Ah_cell)
  const nominalEnergy = t.calc('elec.nominalEnergy', { label: 'Nominal energy', unit: 'Wh', subsystem: sub, formula: 'E_nom = V_pack × Ah_pack', vars: { V_pack: packVoltage, Ah_pack: packCapacity } }, (v) => v.V_pack * v.Ah_pack)
  const dod = assumed(t, 'elec.dod', 'A1', sub)
  const usableEnergy = t.calc('elec.usableEnergy', { label: 'Usable energy', unit: 'Wh', subsystem: sub, formula: 'E_use = E_nom × DoD', vars: { E_nom: nominalEnergy, DoD: dod } }, (v) => v.E_nom * v.DoD)

  const rInterconnect = assumed(t, 'elec.rInterconnect', 'A2', sub)
  const packResistance = t.calc(
    'elec.packResistance',
    { label: 'Pack resistance', unit: 'mΩ', subsystem: sub, formula: 'R_pack = S × (R_cell / P + R_ic)', vars: { S, P, R_cell: cell.resistance, R_ic: rInterconnect } },
    (v) => v.S * (v.R_cell / v.P + v.R_ic),
  )

  const peakPackCurrent = t.calc('elec.peakPackCurrent', { label: 'Peak pack current', unit: 'A', subsystem: sub, formula: 'I_peak = P_peak / V_pack', vars: { P_peak: app.peakPower, V_pack: packVoltage } }, (v) => v.P_peak / v.V_pack)
  const peakCellCurrent = t.calc('elec.peakCellCurrent', { label: 'Peak cell current', unit: 'A', subsystem: sub, formula: 'I_cell,peak = I_peak / P', vars: { I_peak: peakPackCurrent, P } }, (v) => v.I_peak / v.P)

  const basePower = t.calc(
    'elec.basePower',
    { label: 'Cruise power (outside peaks)', unit: 'W', subsystem: sub, formula: 'P_base = (P_avg − f × P_peak) / (1 − f)', vars: { P_avg: app.avgPower, f: app.peakFraction, P_peak: app.peakPower } },
    (v) => Math.max(0, (v.P_avg - v.f * v.P_peak) / (1 - v.f)),
  )
  const rmsPackCurrent = t.calc(
    'elec.rmsPackCurrent',
    { label: 'RMS pack current over a ride', unit: 'A', subsystem: sub, formula: 'I_rms = √((1 − f) × (P_base / V_pack)² + f × I_peak²)', vars: { f: app.peakFraction, P_base: basePower, V_pack: packVoltage, I_peak: peakPackCurrent } },
    (v) => Math.sqrt((1 - v.f) * (v.P_base / v.V_pack) ** 2 + v.f * v.I_peak ** 2),
  )
  const rmsCellCurrent = t.calc('elec.rmsCellCurrent', { label: 'RMS cell current', unit: 'A', subsystem: sub, formula: 'I_cell,rms = I_rms / P', vars: { I_rms: rmsPackCurrent, P } }, (v) => v.I_rms / v.P)

  const sagPct = t.calc(
    'elec.sagPct',
    { label: 'Voltage sag at peak power', unit: '%', subsystem: sub, formula: 'Sag = I_peak × R_pack / 1000 / V_pack × 100', vars: { I_peak: peakPackCurrent, R_pack: packResistance, V_pack: packVoltage } },
    (v) => ((v.I_peak * v.R_pack) / 1000 / v.V_pack) * 100,
  )

  // F0 / R3: check against BOTH ratings. The pulse rating only applies if the peak is shorter than the rated pulse.
  const peakLimit = t.calc(
    'elec.peakLimit',
    {
      label: 'Applicable peak current limit',
      unit: 'A',
      subsystem: sub,
      formula: 'I_lim = I_pulse if t_peak ≤ t_pulse, else I_cont',
      vars: { I_pulse: cell.pulseCurrent, t_peak: app.peakDuration, t_pulse: cell.pulseDuration, I_cont: cell.continuousCurrent },
      note: 'The pulse rating is only valid for pulses no longer than the datasheet pulse duration.',
    },
    (v) => (v.t_peak <= v.t_pulse ? v.I_pulse : v.I_cont),
  )
  const pulseUtilisation = t.calc('elec.pulseUtilisation', { label: 'Peak current vs applicable rating', unit: '%', subsystem: sub, formula: 'U_peak = I_cell,peak / I_lim × 100', vars: { 'I_cell,peak': peakCellCurrent, I_lim: peakLimit } }, (v) => (v['I_cell,peak'] / v.I_lim) * 100)
  const continuousUtilisation = t.calc('elec.continuousUtilisation', { label: 'RMS current vs continuous rating', unit: '%', subsystem: sub, formula: 'U_cont = I_cell,rms / I_cont × 100', vars: { 'I_cell,rms': rmsCellCurrent, I_cont: cell.continuousCurrent } }, (v) => (v['I_cell,rms'] / v.I_cont) * 100)
  const currentUtilisation = t.calc('elec.currentUtilisation', { label: 'Worst current utilisation', unit: '%', subsystem: sub, formula: 'U = max(U_peak, U_cont)', vars: { U_peak: pulseUtilisation, U_cont: continuousUtilisation } }, (v) => Math.max(v.U_peak, v.U_cont))

  return {
    S, P, cellCount, packVoltage, packCapacity, nominalEnergy, usableEnergy, packResistance,
    peakPackCurrent, peakCellCurrent, rmsPackCurrent, rmsCellCurrent, sagPct,
    peakLimit, pulseUtilisation, continuousUtilisation, currentUtilisation,
  }
}

export type ElecOut = ReturnType<typeof electricalModel>
