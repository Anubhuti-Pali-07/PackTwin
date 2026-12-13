import type { Trace } from '../traced'
import type { Design } from '../types'
import type { AppOut } from './application'
import type { CellOut } from './cell'
import type { ElecOut } from './electrical'
import { assumed, design } from './helpers'
import type { ProtectionOut } from './protection'
import type { SensingOut } from './sensing'
import type { ThermalOut } from './thermal'

const MAX_WAIT_MIN = 600

export function chargingModel(
  t: Trace, d: Design, cell: CellOut, elec: ElecOut, thermal: ThermalOut, sensing: SensingOut, prot: ProtectionOut, app: AppOut,
) {
  const sub = 'charging' as const
  const chargerPower = design(t, 'charge.chargerPower', 'Charger power', d.chargerPowerW, 'W', sub)
  const eff = assumed(t, 'charge.efficiency', 'A12', sub)
  const cvTail = assumed(t, 'charge.cvTail', 'A13', sub)

  const hotCellAtCharge = t.calc(
    'charge.hotCellAtCharge',
    { label: 'Hottest cell at planned charge start', unit: '°C', subsystem: sub, formula: 'T_hot,ch = T_amb + (T_hot − T_amb) × e^(−t_rest × 60 / τ)', vars: { T_amb: app.ambient, T_hot: thermal.hotCellTemp, t_rest: app.restTime, τ: thermal.tau } },
    (v) => v.T_amb + (v.T_hot - v.T_amb) * Math.exp((-v.t_rest * 60) / v.τ),
  )
  const sensorAtCharge = t.calc(
    'charge.sensorAtCharge',
    { label: 'Hottest sensor at planned charge start', unit: '°C', subsystem: sub, formula: 'T_sens,ch = T_amb + (T_sens − T_amb) × e^(−t_rest × 60 / τ)', vars: { T_amb: app.ambient, T_sens: sensing.sensorMax, t_rest: app.restTime, τ: thermal.tau } },
    (v) => v.T_amb + (v.T_sens - v.T_amb) * Math.exp((-v.t_rest * 60) / v.τ),
  )
  const blockedWait = t.calc(
    'charge.blockedWait',
    {
      label: 'Charge blocked by BMS (waiting to cool)',
      unit: 'min',
      subsystem: sub,
      formula: 't_wait = τ / 60 × ln((T_sens,ch − T_amb) / (T_lim − T_amb))',
      vars: { τ: thermal.tau, 'T_sens,ch': sensorAtCharge, T_amb: app.ambient, T_lim: prot.chargeStartLimit },
      note: 'The BMS only sees its sensors, not the hottest cell. Zero if the sensors are already below the limit; capped at 600 min if ambient is above the limit.',
    },
    (v) => {
      if (v['T_sens,ch'] <= v.T_lim) return 0
      if (v.T_amb >= v.T_lim) return MAX_WAIT_MIN
      return Math.min(MAX_WAIT_MIN, (v.τ / 60) * Math.log((v['T_sens,ch'] - v.T_amb) / (v.T_lim - v.T_amb)))
    },
  )
  const requestedCellCurrent = t.calc(
    'charge.requestedCellCurrent',
    { label: 'Charger current per cell', unit: 'A', subsystem: sub, formula: 'I_req = P_ch × η / V_pack / P', vars: { P_ch: chargerPower, η: eff, V_pack: elec.packVoltage, P: elec.P } },
    (v) => (v.P_ch * v.η) / v.V_pack / v.P,
  )
  const chargeCellCurrent = t.calc(
    'charge.cellCurrent',
    { label: 'Actual charge current per cell', unit: 'A', subsystem: sub, formula: 'I_ch = min(I_req, I_max)', vars: { I_req: requestedCellCurrent, I_max: cell.maxChargeCurrent }, note: 'The BMS limits charge current to the cell rating.' },
    (v) => Math.min(v.I_req, v.I_max),
  )
  const chargeTime = t.calc(
    'charge.chargeTime',
    { label: 'Charge time 10→90 %', unit: 'min', subsystem: sub, formula: 't_ch = 0.8 × Ah_cell / I_ch × 60 + t_CV', vars: { Ah_cell: cell.capacity, I_ch: chargeCellCurrent, t_CV: cvTail } },
    (v) => ((0.8 * v.Ah_cell) / v.I_ch) * 60 + v.t_CV,
  )
  const turnaround = t.calc('charge.turnaround', { label: 'Swap turnaround (wait + charge)', unit: 'min', subsystem: sub, formula: 't_turn = t_wait + t_ch', vars: { t_wait: blockedWait, t_ch: chargeTime } }, (v) => v.t_wait + v.t_ch)

  return { chargerPower, eff, cvTail, hotCellAtCharge, sensorAtCharge, blockedWait, requestedCellCurrent, chargeCellCurrent, chargeTime, turnaround }
}

export type ChargingOut = ReturnType<typeof chargingModel>
