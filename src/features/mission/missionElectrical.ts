import { pointAt, type MissionTimeline } from '../../engine/mission'
import type { Evaluation } from '../../engine/types'

/**
 * Electrical side of the mission simulation: pack voltage, current and power at any moment.
 * Uses the same engine values as the scorecard (ride power, peak pulses, charger power, pack resistance).
 * PLACEHOLDER OCV curve: a straight line around the cell's nominal voltage. Replace with the datasheet OCV-SoC curve.
 * Sign convention: current > 0 = discharge, < 0 = charge.
 */
export interface ElecPoint {
  t: number
  soc: number
  voltage: number // V at the terminals
  current: number // A, + = discharge
  power: number // kW, + = discharge
}

export function cellOcv(nominalV: number, soc: number): number {
  const s = Math.max(0, Math.min(1, soc / 100))
  // LFP (≈3.2 V) is flat in the middle; NMC/NCA (≈3.6 V) slopes
  return nominalV < 3.4 ? nominalV * (0.9 + 0.12 * s + 0.06 * Math.max(0, s - 0.9) * 10) : nominalV * (0.86 + 0.28 * s)
}

export function elecAt(ev: Evaluation, tl: MissionTimeline, t: number): ElecPoint {
  const v = (id: string) => ev.values[id]?.value ?? 0
  const p = pointAt(tl, t)
  const S = ev.design.series
  const vNom = v('elec.packVoltage') / Math.max(1, S)
  const rPack = v('elec.packResistance') / 1000 // mΩ → Ω
  const ocv = S * cellOcv(vNom, p.soc)

  let powerW = 0
  if (p.phase === 'ride') {
    // square-wave ride: peak pulses of peakDuration, repeating so the peak share = peakFraction
    const avg = v('app.avgPower')
    const peak = v('app.peakPower')
    const f = Math.max(0.01, Math.min(0.9, v('app.peakFraction')))
    const durMin = Math.max(0.1, v('app.peakDuration') / 60)
    const period = durMin / f
    const base = Math.max(0, (avg - peak * f) / (1 - f))
    powerW = t % period < durMin ? peak : base
  } else if (p.phase === 'charge-cc' || p.phase === 'charge-cv') {
    const pIn = -v('charge.chargerPower') * (v('charge.efficiency') || 0.93)
    if (p.phase === 'charge-cc') powerW = pIn
    else {
      // CV taper: current falls to ~10 % over the CV tail
      const span = Math.max(1e-6, tl.marks.done - tl.marks.cvStart)
      const x = Math.min(1, (t - tl.marks.cvStart) / span)
      powerW = pIn * (1 - 0.9 * x)
    }
  }
  // V = OCV − I·R and P = V·I  →  I = (OCV − √(OCV² − 4RP)) / 2R  (discharge), same form works for charge (P < 0)
  const disc = ocv * ocv - 4 * rPack * powerW
  const current = rPack > 0 ? (ocv - Math.sqrt(Math.max(0, disc))) / (2 * rPack) : powerW / ocv
  const voltage = ocv - current * rPack
  return { t, soc: p.soc, voltage, current, power: (voltage * current) / 1000 }
}

/** Sampled series for the charts. */
export function elecSeries(ev: Evaluation, tl: MissionTimeline, step = 0.5): ElecPoint[] {
  const out: ElecPoint[] = []
  for (let t = 0; t <= tl.totalMin + 1e-9; t += step) out.push(elecAt(ev, tl, t))
  return out
}
