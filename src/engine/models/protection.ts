import type { Trace } from '../traced'
import type { Design } from '../types'
import type { ElecOut } from './electrical'
import { design } from './helpers'

export function protectionModel(t: Trace, d: Design, elec: ElecOut) {
  const sub = 'protection' as const
  const bmsLimit = design(t, 'prot.bmsCurrentLimit', 'BMS discharge current limit', d.bmsCurrentLimitA, 'A', sub)
  const chargeStartLimit = design(t, 'prot.chargeStartLimit', 'BMS charge-start temperature limit', d.chargeStartLimitC, '°C', sub)
  const currentHeadroom = t.calc(
    'prot.currentHeadroom',
    { label: 'BMS headroom at peak current', unit: '%', subsystem: sub, formula: 'H = (I_BMS − I_peak) / I_BMS × 100', vars: { I_BMS: bmsLimit, I_peak: elec.peakPackCurrent } },
    (v) => ((v.I_BMS - v.I_peak) / v.I_BMS) * 100,
  )
  return { bmsLimit, chargeStartLimit, currentHeadroom }
}

export type ProtectionOut = ReturnType<typeof protectionModel>
