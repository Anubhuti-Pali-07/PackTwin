import { MISSION_ASSUMPTION_ID } from '../../data/assumptions'
import type { Trace } from '../traced'
import type { Application } from '../types'
import { design } from './helpers'

export function applicationModel(t: Trace, app: Application, ambientC: number) {
  // Values come from `app` (so tests can pass a different mission); ids link to the register (M1–M7).
  const mission = (id: string, key: keyof Application, label: string, unit: string) =>
    t.input(`app.${id}`, {
      label, value: app[key] as number, unit, subsystem: 'application', evidence: 'assumed',
      assumptionId: MISSION_ASSUMPTION_ID[key], source: `Mission profile: ${app.name}`,
    })

  return {
    avgPower: mission('avgPower', 'avgPowerW', 'Average ride power', 'W'),
    peakPower: mission('peakPower', 'peakPowerW', 'Peak power (hill / launch)', 'W'),
    peakDuration: mission('peakDuration', 'peakDurationS', 'Peak power duration', 's'),
    peakFraction: mission('peakFraction', 'peakFraction', 'Share of ride time at peak', '–'),
    rideTime: mission('rideTime', 'rideMin', 'Ride time per block', 'min'),
    restTime: mission('restTime', 'restBeforeChargeMin', 'Rest before charge (swap handling)', 'min'),
    avgSpeed: mission('avgSpeed', 'avgSpeedKmh', 'Average speed', 'km/h'),
    ambient: design(t, 'app.ambient', 'Ambient temperature', ambientC, '°C', 'application'),
  }
}

export type AppOut = ReturnType<typeof applicationModel>
