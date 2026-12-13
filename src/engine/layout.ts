import type { Design } from './types'

/**
 * Physical layout used by the heat map (E6), Discipline Lenses (#15), X-ray (#14) and the sensing model.
 * Cells sit in a grid: one column per series group (S columns), P cells per column.
 * PLACEHOLDER geometry: replace with your real module layout if it differs.
 */
export interface Grid {
  nx: number
  ny: number
}

export const gridOf = (d: Pick<Design, 'series' | 'parallel'>): Grid => ({ nx: d.series, ny: d.parallel })

function rawCentrality(x: number, y: number, g: Grid): number {
  return Math.sin((Math.PI * (x + 0.5)) / g.nx) * Math.sin((Math.PI * (y + 0.5)) / g.ny)
}

/** 0 at the cool corners, 1 at the hottest (centre) cell. */
export function centrality(x: number, y: number, g: Grid): number {
  const cx = Math.floor((g.nx - 1) / 2)
  const cy = Math.floor((g.ny - 1) / 2)
  const max = rawCentrality(cx, cy, g)
  return max > 0 ? rawCentrality(x, y, g) / max : 1
}

export interface CellPos {
  x: number
  y: number
}

/** Where the NTC sensors sit. Edge = along the first row; distributed = spread through the middle rows. */
export function sensorCells(d: Pick<Design, 'series' | 'parallel' | 'sensorCount' | 'sensorLayout'>): CellPos[] {
  const g = gridOf(d)
  const n = Math.max(1, Math.min(d.sensorCount, g.nx * g.ny))
  const out: CellPos[] = []
  const seen = new Set<string>()
  for (let k = 0; k < n; k++) {
    let x = Math.min(g.nx - 1, Math.round(((k + 0.5) * g.nx) / n - 0.5))
    let y: number
    if (d.sensorLayout === 'edge') y = 0
    else {
      const mid = Math.floor((g.ny - 1) / 2)
      y = g.ny === 1 ? 0 : k % 2 === 0 ? mid : Math.min(g.ny - 1, mid + 1)
    }
    // avoid two sensors on one cell
    while (seen.has(`${x},${y}`) && x < g.nx - 1) x++
    while (seen.has(`${x},${y}`) && y < g.ny - 1) y++
    seen.add(`${x},${y}`)
    out.push({ x, y })
  }
  return out
}

/** Highest centrality any sensor sees: 1 means a sensor sits on the hot spot. */
export function maxCentralityAtSensors(d: Pick<Design, 'series' | 'parallel' | 'sensorCount' | 'sensorLayout'>): number {
  const g = gridOf(d)
  return Math.max(...sensorCells(d).map((p) => centrality(p.x, p.y, g)))
}

/**
 * Temperature field: T = T_amb + ΔT × (e + (k_hot − e) × c), with e = 2 − k_hot.
 * The centre cell is exactly the engine's hottest cell; edge cells run cooler than the average.
 */
export function cellTemperature(ambient: number, rise: number, kHot: number, c: number): number {
  const e = 2 - kHot
  return ambient + rise * (e + (kHot - e) * c)
}
