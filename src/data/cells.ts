import type { Cell } from '../engine/types'

/**
 * PLACEHOLDER cell library.
 * These numbers are typical of their cell class, not one product's datasheet.
 * Replace every field (and `source`) with the datasheets your team actually used.
 */
export const CELLS: Cell[] = [
  {
    id: 'he-21700-50',
    name: '21700 High-Energy 5.0 Ah',
    chemistry: 'NMC',
    format: '21700',
    capacityAh: 5.0,
    nominalV: 3.63,
    massG: 68,
    resistanceMOhm: 22,
    pulseCurrentA: 20,
    pulseDurationS: 10,
    continuousCurrentA: 10,
    maxChargeCurrentA: 3.5,
    cycleLife: 900,
    priceUSD: 3.4,
    diameterMm: 21,
    heightMm: 70,
    source: 'PLACEHOLDER: replace with team datasheet (HE 21700 class)',
  },
  {
    id: 'hp-21700-45',
    name: '21700 High-Power 4.5 Ah',
    chemistry: 'NMC',
    format: '21700',
    capacityAh: 4.5,
    nominalV: 3.6,
    massG: 70,
    resistanceMOhm: 14,
    pulseCurrentA: 45,
    pulseDurationS: 10,
    continuousCurrentA: 20,
    maxChargeCurrentA: 4.5,
    cycleLife: 1000,
    priceUSD: 3.6,
    diameterMm: 21,
    heightMm: 70,
    source: 'PLACEHOLDER: replace with team datasheet (HP 21700 class)',
  },
  {
    id: 'lfp-26650-35',
    name: '26650 LFP 3.5 Ah',
    chemistry: 'LFP',
    format: '26650',
    capacityAh: 3.5,
    nominalV: 3.2,
    massG: 86,
    resistanceMOhm: 18,
    pulseCurrentA: 35,
    pulseDurationS: 10,
    continuousCurrentA: 10.5,
    maxChargeCurrentA: 3.5,
    cycleLife: 2500,
    priceUSD: 2.6,
    diameterMm: 26,
    heightMm: 65,
    source: 'PLACEHOLDER: replace with team datasheet (LFP 26650 class)',
  },
]

/** Registry: built-in cells plus BYO cells added on the Setup page (#11). */
const registry = new Map<string, Cell>(CELLS.map((c) => [c.id, c]))

export function registerCell(cell: Cell): void {
  registry.set(cell.id, cell)
}

export function unregisterCell(id: string): void {
  if (!CELLS.some((c) => c.id === id)) registry.delete(id)
}

export function listCells(): Cell[] {
  return [...registry.values()]
}

export function isBuiltInCell(id: string): boolean {
  return CELLS.some((c) => c.id === id)
}

export function getCell(id: string): Cell {
  const c = registry.get(id)
  if (!c) throw new Error(`Unknown cell: ${id}`)
  return c
}
