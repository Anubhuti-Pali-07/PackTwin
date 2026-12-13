import { mulberry32 } from './montecarlo'
import type { Cell } from './types'

/**
 * SYNTHETIC bench data generator, used only by tests and to make a sample file that checks
 * the upload works. Never present its output as a measurement ("Never fake it", #5).
 */
export function syntheticBenchCsv(cell: Cell, o: { rMOhm: number; h: number; cp: number; current: number; ambient: number; seconds: number; noise?: number }): string {
  const rand = mulberry32(7)
  const area = (Math.PI * cell.diameterMm * cell.heightMm + (Math.PI * cell.diameterMm ** 2) / 2) / 1e6
  const m = cell.massG / 1000
  const Q = o.current ** 2 * (o.rMOhm / 1000)
  const dTss = Q / (o.h * area)
  const tau = (m * o.cp) / (o.h * area)
  const lines = ['# SYNTHETIC DATA: generated for testing the upload only. Not a measurement.', 'time_s,current_A,voltage_V,temp_C']
  const ocv = 3.9
  for (let t = 0; t <= o.seconds; t += 10) {
    const loaded = t >= 60
    const tt = Math.max(0, t - 60)
    const noise = (o.noise ?? 0.1) * (rand() * 2 - 1)
    const T = o.ambient + (loaded ? dTss * (1 - Math.exp(-tt / tau)) : 0) + noise
    const I = loaded ? o.current : 0
    const V = ocv - (loaded ? I * (o.rMOhm / 1000) + 0.00002 * tt : 0)
    lines.push(`${t},${I.toFixed(2)},${V.toFixed(4)},${T.toFixed(2)}`)
  }
  return lines.join('\n')
}
