import type { Application } from '../engine/types'

/**
 * #11 Application templates. PLACEHOLDER duty cycles: replace with your own.
 * `requirementOverrides` changes R-targets that depend on the application.
 */
export const TEMPLATES: Application[] = [
  {
    id: 'delivery-swap',
    name: 'Delivery e-scooter (battery swap)',
    kind: 'vehicle',
    description: 'Food / parcel delivery scooter, packs swapped at a station between blocks.',
    avgPowerW: 1000,
    peakPowerW: 5000,
    peakDurationS: 8,
    peakFraction: 0.08,
    rideMin: 45,
    restBeforeChargeMin: 15,
    avgSpeedKmh: 25,
  },
  {
    id: 'e-rickshaw',
    name: 'E-rickshaw (passenger)',
    kind: 'vehicle',
    description: 'Shared passenger e-rickshaw, long slow shifts, heavier pack carried on a trolley.',
    avgPowerW: 1500,
    peakPowerW: 4500,
    peakDurationS: 10,
    peakFraction: 0.1,
    rideMin: 90,
    restBeforeChargeMin: 20,
    avgSpeedKmh: 15,
    requirementOverrides: { R1: 2500, R7: 25, R5: 180 },
  },
  {
    id: 'solar-storage',
    name: 'Solar home storage',
    kind: 'stationary',
    description: 'Evening backup for a small shop: slow discharge, occasional motor start-up peaks.',
    avgPowerW: 300,
    peakPowerW: 1500,
    peakDurationS: 5,
    peakFraction: 0.02,
    rideMin: 240,
    restBeforeChargeMin: 60,
    avgSpeedKmh: 0,
    requirementOverrides: { R1: 1300, R7: 30, R5: 480 },
  },
]

export const DEFAULT_TEMPLATE_ID = 'delivery-swap'

export function getTemplate(id: string): Application {
  return TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0]
}
