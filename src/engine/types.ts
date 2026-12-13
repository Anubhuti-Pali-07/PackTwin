import type { TracedValue, ValueMap } from './traced'

export interface Cell {
  id: string
  name: string
  chemistry: 'NMC' | 'NCA' | 'LFP'
  format: string
  capacityAh: number
  nominalV: number
  massG: number
  resistanceMOhm: number
  pulseCurrentA: number
  pulseDurationS: number
  continuousCurrentA: number
  maxChargeCurrentA: number
  cycleLife: number
  priceUSD: number
  diameterMm: number
  heightMm: number
  /** Where the numbers came from. Replace with your real datasheet reference. */
  source: string
}

export type Cooling = 'natural' | 'al-spreader' | 'forced-air'
export type SensorLayout = 'edge' | 'distributed'

/** The single shared design record (E2, E8). Everything is computed from this. */
export interface Design {
  id: string
  name: string
  description: string
  cellId: string
  series: number
  parallel: number
  cooling: Cooling
  sensorCount: number
  sensorLayout: SensorLayout
  bmsCurrentLimitA: number
  chargeStartLimitC: number
  chargerPowerW: number
}

/** The duty the pack has to do. Templates live in data/templates.ts (#11). */
export interface Application {
  id: string
  name: string
  kind: 'vehicle' | 'stationary'
  description: string
  avgPowerW: number
  peakPowerW: number
  peakDurationS: number
  peakFraction: number
  rideMin: number
  restBeforeChargeMin: number
  avgSpeedKmh: number
  /** Template-specific requirement targets, e.g. { R1: 2500 } */
  requirementOverrides?: Partial<Record<string, number>>
}

/** Result of the Bench-to-Twin fit (#5). These values become "measured" evidence. */
export interface Calibration {
  cellId: string
  hNatural: number
  rCellMOhm: number
  cp: number
  source: string
  date: string
  errorBeforePct: number
  errorAfterPct: number
}

export interface EvalOptions {
  app?: Application
  calibration?: Calibration | null
  /** Ageing Time Machine (#6): years in service */
  ageYears?: number
}

export type Comparator = '<=' | '>='
export type Status = 'pass' | 'marginal' | 'fail'

export interface RequirementDef {
  id: string
  title: string
  short: string
  comparator: Comparator
  target: number
  unit: string
  /** "Why this target" tooltip (Priya's pain J1-2) */
  why: string
  /** Id of the traced value this requirement checks */
  valueId: string
}

export interface SubCheck {
  label: string
  value: TracedValue
  limit: TracedValue
  comparator: Comparator
  status: Status
}

export interface RequirementResult {
  def: RequirementDef
  value: TracedValue
  status: Status
  /** Positive = headroom, negative = how far it misses, as a fraction of the target */
  margin: number
  subChecks?: SubCheck[]
}

export interface Evaluation {
  design: Design
  ambientC: number
  app: Application
  calibration: Calibration | null
  ageYears: number
  values: ValueMap
  requirements: RequirementResult[]
  passCount: number
  massBreakdown: BreakdownItem[]
  costBreakdown: BreakdownItem[]
}

export interface BreakdownItem {
  key: string
  label: string
  value: TracedValue
}
