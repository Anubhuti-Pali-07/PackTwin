import type { Design } from '../engine/types'

/** PLACEHOLDER designs: replace with your team's baseline, Option A and Option B. */
export const INITIAL_DESIGNS: Design[] = [
  {
    id: 'baseline',
    name: 'Baseline',
    description: 'Basic starting design: high-energy cells, no thermal path, two edge sensors.',
    cellId: 'he-21700-50',
    series: 13,
    parallel: 4,
    cooling: 'natural',
    sensorCount: 2,
    sensorLayout: 'edge',
    bmsCurrentLimitA: 120,
    chargeStartLimitC: 45,
    chargerPowerW: 800,
  },
  {
    id: 'A',
    name: 'Option A',
    description: 'More parallel high-energy cells, Al spreader and a bigger charger.',
    cellId: 'he-21700-50',
    series: 14,
    parallel: 7,
    cooling: 'al-spreader',
    sensorCount: 3,
    sensorLayout: 'distributed',
    bmsCurrentLimitA: 150,
    chargeStartLimitC: 45,
    chargerPowerW: 1200,
  },
  {
    id: 'B',
    name: 'Option B',
    description: 'Recommended: high-power cells, fewer in parallel, Al spreader, distributed sensors.',
    cellId: 'hp-21700-45',
    series: 14,
    parallel: 4,
    cooling: 'al-spreader',
    sensorCount: 4,
    sensorLayout: 'distributed',
    bmsCurrentLimitA: 150,
    chargeStartLimitC: 45,
    chargerPowerW: 1000,
  },
]

export const RECOMMENDED_ID = 'B'
