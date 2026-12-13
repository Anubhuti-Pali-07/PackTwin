import { getAssumption } from '../data/assumptions'
import type { Calibration, Cell } from './types'

/**
 * #5 Bench-to-Twin. Reads a single-cell bench CSV (rest, then a constant-current heating run),
 * fits R (from the voltage step), and h and c_p (from the temperature curve), then compares
 * the model before and after the fit.
 *
 * Expected columns (header names are matched loosely): time_s, current_A, voltage_V, temp_C
 */
export interface BenchRow {
  t: number
  I: number
  V: number
  T: number
}

export class BenchCsvError extends Error {}

export function parseBenchCsv(text: string): BenchRow[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  if (lines.length < 10) throw new BenchCsvError('The file has fewer than 10 data rows.')
  const sep = lines[0].includes(';') ? ';' : lines[0].includes('\t') ? '\t' : ','
  const header = lines[0].split(sep).map((h) => h.trim().toLowerCase())
  const find = (...keys: string[]) => header.findIndex((h) => keys.some((k) => h.startsWith(k)))
  const it = find('time', 't_s', 't ')
  const iI = find('current', 'i_a', 'i ')
  const iV = find('voltage', 'v_v', 'v ')
  const iT = find('temp', 't_c', 'cell_temp')
  if ([it, iI, iV, iT].some((i) => i < 0)) throw new BenchCsvError('Need columns: time_s, current_A, voltage_V, temp_C.')
  const rows: BenchRow[] = []
  for (const line of lines.slice(1)) {
    const c = line.split(sep).map((x) => Number(x.trim()))
    const row = { t: c[it], I: c[iI], V: c[iV], T: c[iT] }
    if ([row.t, row.I, row.V, row.T].every(Number.isFinite)) rows.push(row)
  }
  if (rows.length < 10) throw new BenchCsvError('Could not read enough numeric rows.')
  return rows
}

export interface FitResult {
  ambient: number
  current: number
  rMeasured: number // mΩ
  deltaTss: number
  tauS: number
  hMeasured: number
  cpMeasured: number
  /** Heating-phase samples: time from step (s) and measured temperature */
  measured: { t: number; T: number }[]
  modelBefore: { t: number; T: number }[]
  modelAfter: { t: number; T: number }[]
  errorBeforePct: number
  errorAfterPct: number
}

function curve(ts: number[], T0: number, dTss: number, tau: number) {
  return ts.map((t) => ({ t, T: T0 + dTss * (1 - Math.exp(-t / tau)) }))
}

function rmsErrorPct(meas: { T: number }[], model: { T: number }[], T0: number): number {
  const range = Math.max(...meas.map((m) => m.T - T0)) || 1
  const mse = meas.reduce((s, m, i) => s + (m.T - model[i].T) ** 2, 0) / meas.length
  return (Math.sqrt(mse) / range) * 100
}

export function fitBench(rows: BenchRow[], cell: Cell): FitResult {
  const stepIdx = rows.findIndex((r) => Math.abs(r.I) > 0.5)
  if (stepIdx < 1) throw new BenchCsvError('Need at least one rest row (current ≈ 0) before the current step.')
  const rest = rows.slice(0, stepIdx)
  const heat = rows.slice(stepIdx).filter((r) => Math.abs(r.I) > 0.5)
  if (heat.length < 8) throw new BenchCsvError('The heating run is too short.')

  const ambient = rest.reduce((s, r) => s + r.T, 0) / rest.length
  const current = heat.reduce((s, r) => s + Math.abs(r.I), 0) / heat.length
  const vRest = rest[rest.length - 1].V
  const vLoad = heat[0].V
  const rMeasured = (Math.abs(vRest - vLoad) / current) * 1000
  if (!(rMeasured > 0.5 && rMeasured < 500)) throw new BenchCsvError(`Fitted resistance ${rMeasured.toFixed(1)} mΩ is not plausible.`)

  const t0 = rows[stepIdx].t
  const measured = heat.map((r) => ({ t: r.t - t0, T: r.T }))
  const ts = measured.map((m) => m.t)
  const ys = measured.map((m) => m.T - ambient)

  // Grid search τ, closed-form least squares for ΔT_ss.
  let best = { tau: 600, dT: 0, sse: Infinity }
  for (let i = 0; i <= 400; i++) {
    const tau = 30 * Math.pow(20000 / 30, i / 400)
    let num = 0
    let den = 0
    for (let k = 0; k < ts.length; k++) {
      const f = 1 - Math.exp(-ts[k] / tau)
      num += ys[k] * f
      den += f * f
    }
    const dT = den > 0 ? num / den : 0
    let sse = 0
    for (let k = 0; k < ts.length; k++) sse += (ys[k] - dT * (1 - Math.exp(-ts[k] / tau))) ** 2
    if (sse < best.sse) best = { tau, dT, sse }
  }
  if (best.dT <= 0.5) throw new BenchCsvError('The cell barely heated up; use a higher current or longer run.')

  const area = (Math.PI * cell.diameterMm * cell.heightMm + (Math.PI * cell.diameterMm ** 2) / 2) / 1e6
  const massKg = cell.massG / 1000
  const Q = current ** 2 * (rMeasured / 1000)
  const hMeasured = Q / (best.dT * area)
  const cpMeasured = (best.tau * hMeasured * area) / massKg

  // Model before calibration: datasheet R, assumed h (natural) and c_p.
  const hA = getAssumption('A3').value
  const cpA = getAssumption('A9').value
  const QBefore = current ** 2 * (cell.resistanceMOhm / 1000)
  const modelBefore = curve(ts, ambient, QBefore / (hA * area), (massKg * cpA) / (hA * area))
  const modelAfter = curve(ts, ambient, best.dT, best.tau)

  return {
    ambient, current, rMeasured, deltaTss: best.dT, tauS: best.tau, hMeasured, cpMeasured, measured, modelBefore, modelAfter,
    errorBeforePct: rmsErrorPct(measured, modelBefore, ambient),
    errorAfterPct: rmsErrorPct(measured, modelAfter, ambient),
  }
}

export function toCalibration(fit: FitResult, cell: Cell, fileName: string, date = new Date()): Calibration {
  return {
    cellId: cell.id,
    hNatural: fit.hMeasured,
    rCellMOhm: fit.rMeasured,
    cp: fit.cpMeasured,
    source: `Bench test "${fileName}" (${date.toISOString().slice(0, 10)}), single cell at ${fit.current.toFixed(1)} A`,
    date: date.toISOString(),
    errorBeforePct: fit.errorBeforePct,
    errorAfterPct: fit.errorAfterPct,
  }
}
