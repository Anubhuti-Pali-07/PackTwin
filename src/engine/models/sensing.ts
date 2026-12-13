import { maxCentralityAtSensors } from '../layout'
import type { Trace } from '../traced'
import type { Design } from '../types'
import type { AppOut } from './application'
import type { ElecOut } from './electrical'
import { design } from './helpers'
import type { ThermalOut } from './thermal'

/** Sensing uses the same temperature field as the heat map (E6), so the blind spot matches what you see. */
export function sensingModel(t: Trace, d: Design, thermal: ThermalOut, elec: ElecOut, app: AppOut) {
  const sub = 'sensing' as const
  const n = design(t, 'sense.count', 'NTC sensor count', d.sensorCount, '–', sub)

  const cS = t.calc(
    'sense.centrality',
    {
      label: 'Sensor closeness to hot spot',
      unit: '–',
      subsystem: sub,
      formula: `c_s = max centrality at sensor cells (${d.sensorLayout} layout)`,
      vars: { n, S: elec.S, P: elec.P },
      note: 'Centrality is 1 at the hottest (centre) cell and near 0 at the corners. See the heat map.',
    },
    (v) => maxCentralityAtSensors({ series: v.S, parallel: v.P, sensorCount: v.n, sensorLayout: d.sensorLayout }),
  )
  const sensorMax = t.calc(
    'sense.sensorMax',
    { label: 'Hottest sensor reading (end of ride)', unit: '°C', subsystem: sub, formula: 'T_sens = T_amb + ΔT × (e + (k_hot − e) × c_s)', vars: { T_amb: app.ambient, ΔT: thermal.rideRise, e: thermal.edgeFactor, k_hot: thermal.hotspot, c_s: cS } },
    (v) => v.T_amb + v.ΔT * (v.e + (v.k_hot - v.e) * v.c_s),
  )
  const blindSpot = t.calc('sense.blindSpot', { label: 'Blind spot: hottest cell above hottest sensor', unit: 'K', subsystem: sub, formula: 'Gap = T_hot − T_sens', vars: { T_hot: thermal.hotCellTemp, T_sens: sensorMax } }, (v) => v.T_hot - v.T_sens)

  return { n, cS, sensorMax, blindSpot }
}

export type SensingOut = ReturnType<typeof sensingModel>
