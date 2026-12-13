import { fmt } from './traced'
import type { Evaluation, Status } from './types'

/**
 * E3 Mission timeline: ride → rest (swap) → BMS wait → charge → back on shelf.
 * Built from the same engine values as the scorecard, so the timeline and R4/R5/R6 always agree.
 */
export type Phase = 'ride' | 'rest' | 'blocked' | 'charge-cc' | 'charge-cv' | 'done'

export interface MissionPoint {
  t: number // minutes since start
  soc: number // %
  tAvg: number
  tHot: number
  tSensor: number
  /** Rise above ambient relative to the end-of-ride rise (0..1), used to scale the heat map */
  heatScale: number
  phase: Phase
}

export interface MissionEvent {
  t: number
  title: string
  caption: string
  severity: Status | 'info'
  requirementId?: string
}

export interface MissionTimeline {
  points: MissionPoint[]
  events: MissionEvent[]
  totalMin: number
  marks: { rideEnd: number; chargeRequest: number; chargeStart: number; cvStart: number; done: number }
}

export const PHASE_LABEL: Record<Phase, string> = {
  ride: 'Discharging (riding)',
  rest: 'Resting after swap',
  blocked: 'Charge blocked by BMS',
  'charge-cc': 'Charging (constant current)',
  'charge-cv': 'Charging (constant voltage taper)',
  done: 'Full: back on the shelf',
}

const SOC_START = 95
const SOC_FLOOR = 5
const SOC_FULL = 90

export function missionTimeline(ev: Evaluation, stepMin = 0.5): MissionTimeline {
  const v = (id: string) => ev.values[id].value
  const amb = ev.ambientC
  const tau = v('thermal.tau') / 60 // min
  const rideMin = v('app.rideTime')
  const restMin = v('app.restTime')
  const ss = v('thermal.steadyRise')
  const kHot = v('thermal.hotspotFactor')
  const e = v('thermal.edgeFactor')
  const cS = v('sense.centrality')
  const sensorFactor = e + (kHot - e) * cS
  const waitMin = v('charge.blockedWait')
  const chargeMin = v('charge.chargeTime')
  const cvMin = v('charge.cvTail')
  const limit = v('prot.chargeStartLimit')
  const eNom = v('elec.nominalEnergy')
  const pAvg = v('app.avgPower')
  const rideEndRise = v('thermal.rideRise')

  const rise = (t: number): number => {
    if (t <= rideMin) return ss * (1 - Math.exp(-t / tau))
    return rideEndRise * Math.exp(-(t - rideMin) / tau)
  }

  const socRideEnd = Math.max(SOC_FLOOR, SOC_START - ((pAvg * rideMin) / 60 / eNom) * 100)
  const emptyAt = ((SOC_START - SOC_FLOOR) / 100) * eNom / pAvg * 60 // min until floor
  const chargeRequest = rideMin + restMin
  const chargeStart = chargeRequest + waitMin
  const cvStart = chargeStart + Math.max(0, chargeMin - cvMin)
  const done = chargeStart + chargeMin
  const socCvStart = SOC_FULL - 5

  const soc = (t: number): number => {
    if (t <= rideMin) return Math.max(SOC_FLOOR, SOC_START - ((pAvg * t) / 60 / eNom) * 100)
    if (t <= chargeStart) return socRideEnd
    if (t <= cvStart) return socRideEnd + ((socCvStart - socRideEnd) * (t - chargeStart)) / Math.max(1e-6, cvStart - chargeStart)
    if (t <= done) return socCvStart + ((SOC_FULL - socCvStart) * (t - cvStart)) / Math.max(1e-6, done - cvStart)
    return SOC_FULL
  }
  const phaseAt = (t: number): Phase => {
    if (t < rideMin) return 'ride'
    if (t < chargeRequest) return 'rest'
    if (t < chargeStart) return 'blocked'
    if (t < cvStart) return 'charge-cc'
    if (t < done) return 'charge-cv'
    return 'done'
  }

  const totalMin = done + 5
  const points: MissionPoint[] = []
  for (let t = 0; t <= totalMin + 1e-9; t += stepMin) {
    const r = rise(t)
    points.push({ t, soc: soc(t), tAvg: amb + r, tHot: amb + r * kHot, tSensor: amb + r * sensorFactor, heatScale: rideEndRise > 0 ? r / rideEndRise : 0, phase: phaseAt(t) })
  }

  const status = (id: string): Status => ev.requirements.find((r) => r.def.id === id)?.status ?? 'pass'
  const hotEnd = amb + rideEndRise * kHot
  const sensEnd = amb + rideEndRise * sensorFactor
  const hotAtCharge = v('charge.hotCellAtCharge')
  const sensAtCharge = v('charge.sensorAtCharge')

  const events: MissionEvent[] = [
    { t: 0, title: 'Ride starts', caption: `The rider leaves with a full pack (${SOC_START} %) at ${amb} °C ambient.`, severity: 'info' },
  ]
  if (emptyAt < rideMin) {
    events.push({ t: emptyAt, title: 'Pack empty', caption: `The pack hits its ${SOC_FLOOR} % floor after ${fmt(emptyAt)} min, before the ${fmt(rideMin)}-min block ends.`, severity: 'fail', requirementId: 'R1' })
  }
  events.push({
    t: rideMin,
    title: 'Ride ends',
    caption: `After ${fmt(rideMin)} min the hottest cell is ${fmt(hotEnd)} °C, but the sensors read only ${fmt(sensEnd)} °C.`,
    severity: status('R4'),
    requirementId: 'R4',
  })
  events.push({ t: rideMin + 0.01, title: 'Pack swapped out', caption: `The pack rests for ${fmt(restMin)} min while it is carried to the charger.`, severity: 'info' })
  if (waitMin > 0) {
    events.push({
      t: chargeRequest,
      title: 'Charging blocked',
      caption: `Plugged in, but the hottest sensor reads ${fmt(sensAtCharge)} °C, above the ${fmt(limit)} °C limit. The BMS refuses to charge.`,
      severity: 'fail',
      requirementId: 'R6',
    })
    events.push({
      t: chargeStart,
      title: 'Charging starts',
      caption: waitMin >= 600 ? 'The pack never cools below the limit at this ambient without active cooling.' : `The sensors finally drop below ${fmt(limit)} °C after ${fmt(waitMin)} min of waiting.`,
      severity: waitMin >= 600 ? 'fail' : 'marginal',
      requirementId: 'R5',
    })
  } else if (hotAtCharge > limit) {
    events.push({
      t: chargeRequest,
      title: 'Blind spot',
      caption: `The BMS allows charging (sensors at ${fmt(sensAtCharge)} °C), but the hottest cell is still ${fmt(hotAtCharge)} °C, above the ${fmt(limit)} °C limit.`,
      severity: 'fail',
      requirementId: 'R6',
    })
  } else {
    events.push({ t: chargeRequest, title: 'Charging starts', caption: `Every cell is below ${fmt(limit)} °C (hottest ${fmt(hotAtCharge)} °C), so charging starts at once.`, severity: status('R6'), requirementId: 'R6' })
  }
  events.push({ t: cvStart, title: 'Taper', caption: 'The cells are nearly full, so the charger tapers the current (constant voltage).', severity: 'info' })
  events.push({
    t: done,
    title: 'Back on the shelf',
    caption: `Charged to ${SOC_FULL} % and ready ${fmt(done - rideMin)} min after the ride ended (wait ${fmt(waitMin)} + charge ${fmt(chargeMin)} min).`,
    severity: status('R5'),
    requirementId: 'R5',
  })

  return { points, events: events.sort((a, b) => a.t - b.t), totalMin, marks: { rideEnd: rideMin, chargeRequest, chargeStart, cvStart, done } }
}

/** Point at time t (linear between samples). */
export function pointAt(tl: MissionTimeline, t: number): MissionPoint {
  const pts = tl.points
  if (t <= pts[0].t) return pts[0]
  if (t >= pts[pts.length - 1].t) return pts[pts.length - 1]
  const step = pts[1].t - pts[0].t
  const i = Math.min(pts.length - 2, Math.floor(t / step))
  const a = pts[i]
  const b = pts[i + 1]
  const f = (t - a.t) / (b.t - a.t)
  const lerp = (x: number, y: number) => x + (y - x) * f
  return { t, soc: lerp(a.soc, b.soc), tAvg: lerp(a.tAvg, b.tAvg), tHot: lerp(a.tHot, b.tHot), tSensor: lerp(a.tSensor, b.tSensor), heatScale: lerp(a.heatScale, b.heatScale), phase: f < 0.5 ? a.phase : b.phase }
}
