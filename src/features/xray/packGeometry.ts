import type { Design } from '../../engine/types'

/**
 * Parametric geometry of the pack for the 3-D CAD view (#14 X-ray).
 * All sizes are in millimetres. The 3-D scene scales them by MM (1 scene unit = 100 mm).
 * PLACEHOLDER layout: cell pitch, wall thickness, BMS size, fan size are typical values,
 * replace them with your real CAD numbers if they differ.
 */
export const MM = 0.01

export type PartKey = 'lid' | 'bms' | 'sensors' | 'cells' | 'cooling' | 'base'

export interface PackDims {
  nx: number // cells along X (one column per series group)
  ny: number // cells along Z (parallel cells per group)
  D: number // cell diameter
  H: number // cell height
  pitch: number // centre-to-centre spacing
  margin: number // gap between the cell block and the inner wall
  wall: number // wall thickness
  floor: number // floor thickness
  spreader: number // Al plate thickness (0 when not fitted)
  W: number // outer length (X)
  L: number // outer width (Z)
  cellY0: number // height of the cell bottoms above the floor underside
  wallH: number // wall height
  lid: number // lid thickness
  fan: number // fan frame size (0 when not fitted)
}

export function packDims(d: Pick<Design, 'series' | 'parallel' | 'cooling'>, cell: { diameterMm: number; heightMm: number }): PackDims {
  const D = cell.diameterMm
  const H = cell.heightMm
  const pitch = D + 1.5
  const margin = 6
  const wall = 3
  const floor = 3
  const spreader = d.cooling === 'al-spreader' ? 4 : 0
  const nx = d.series
  const ny = d.parallel
  const W = nx * pitch + 2 * (margin + wall)
  const L = ny * pitch + 2 * (margin + wall)
  const cellY0 = floor + (spreader > 0 ? spreader : 1)
  const wallH = cellY0 + H + 14 // 14 mm head-room for busbars, sensors and the BMS
  const fan = d.cooling === 'forced-air' ? Math.min(60, Math.max(30, wallH - 10)) : 0
  return { nx, ny, D, H, pitch, margin, wall, floor, spreader, W, L, cellY0, wallH, lid: 4, fan }
}

/** Centre of cell (x, y) in the XZ plane. x runs along the series columns, y along the parallel rows. */
export function cellXZ(x: number, y: number, k: PackDims): [number, number] {
  return [(x - (k.nx - 1) / 2) * k.pitch, (y - (k.ny - 1) / 2) * k.pitch]
}

/** BMS board: sits over the cell block near one corner. */
export function bmsBox(k: PackDims) {
  const w = Math.min(70, k.W - 2 * k.wall - 8)
  const l = Math.min(45, k.L - 2 * k.wall - 8)
  const x = k.W / 2 - k.wall - 4 - w / 2
  const z = -k.L / 2 + k.wall + 4 + l / 2
  const y = k.cellY0 + k.H + 7
  return { w, l, t: 1.6, x, y, z }
}

/** How far each part travels (mm) when the Explode slider is at 1. */
export function explodeOffset(key: PartKey, k: PackDims, cooling: Design['cooling']): [number, number, number] {
  const h = k.wallH // travel scales with the pack height so parts always clear the walls
  const cells = 1.5 * h
  const sensors = cells + 0.45 * h
  const bms = sensors + 0.4 * h
  const lid = bms + 0.6 * h
  switch (key) {
    case 'lid':
      return [0, lid, 0]
    case 'bms':
      return [0, bms, 0]
    case 'sensors':
      return [0, sensors, 0]
    case 'cells':
      return [0, cells, 0]
    case 'cooling':
      return cooling === 'forced-air' ? [-Math.max(60, k.fan * 1.8), 0, 0] : [0, 1.02 * h, 0]
    case 'base':
      return [0, 0, 0]
  }
}

export interface PartMeta {
  key: PartKey
  label: string
  valueId: string
  what: string
}

export function partList(d: Pick<Design, 'series' | 'parallel' | 'cooling' | 'sensorCount'>): PartMeta[] {
  const list: PartMeta[] = [
    { key: 'lid', label: 'Enclosure lid', valueId: 'mech.enclosureMass', what: 'Top cover. Its mass is part of the enclosure + holders mass.' },
    { key: 'bms', label: 'BMS board', valueId: 'prot.chargeStartLimit', what: 'Battery management board. Holds the current limit and the charge-start temperature limit.' },
    { key: 'sensors', label: `NTC sensors (${d.sensorCount})`, valueId: 'sense.blindSpot', what: 'Temperature sensors glued on cell tops. Their position sets the blind spot.' },
    { key: 'cells', label: `Cells (${d.series}S${d.parallel}P) + busbars`, valueId: 'thermal.hotCellTemp', what: 'Cylindrical cells, coloured by end-of-ride temperature, joined by nickel busbars.' },
  ]
  if (d.cooling === 'al-spreader') list.push({ key: 'cooling', label: 'Al heat spreader', valueId: 'thermal.h', what: 'Aluminium plate under the cells. Raises the effective heat-transfer coefficient h.' })
  if (d.cooling === 'forced-air') list.push({ key: 'cooling', label: 'Fan + duct', valueId: 'thermal.h', what: 'Axial fan on the end wall. Forced air raises the effective heat-transfer coefficient h.' })
  list.push({ key: 'base', label: 'Enclosure base', valueId: 'mech.packMass', what: 'Tray with floor and walls that carries everything. Click through for total pack mass.' })
  return list
}
