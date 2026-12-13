import { byAssumptionId } from '../data/assumptions'
import { getCell } from '../data/cells'
import { ENGINE_VERSION } from './evaluate'
import { assumptionsBehind } from './receipt'
import type { Application, Calibration, Design, Evaluation } from './types'

export const RECORD_SCHEMA = 'packtwin.design-record'
export const RECORD_SCHEMA_VERSION = 1

export interface DesignRecord {
  schema: typeof RECORD_SCHEMA
  schemaVersion: number
  engineVersion: string
  exportedAt: string
  ambientC: number
  design: Design
  cell: ReturnType<typeof getCell>
  application: Application
  calibration: Calibration | null
  ageYears: number
  assumptions: { id: string; text: string; value: number; unit: string }[]
  results: {
    requirements: { id: string; title: string; value: number; unit: string; target: number; status: string }[]
    values: Record<string, { label: string; value: number; unit: string; evidence: string; formula?: string; inputs: string[] }>
  }
}

/** E8: the whole design as one machine-readable file. */
export function toDesignRecord(ev: Evaluation): DesignRecord {
  const assumptionMap = new Map<string, { id: string; text: string; value: number; unit: string }>()
  for (const r of ev.requirements) {
    for (const a of assumptionsBehind(ev.values, r.value.id)) assumptionMap.set(a.id, { id: a.id, text: a.text, value: a.value, unit: a.unit })
  }
  return {
    schema: RECORD_SCHEMA,
    schemaVersion: RECORD_SCHEMA_VERSION,
    engineVersion: ENGINE_VERSION,
    exportedAt: new Date().toISOString(),
    ambientC: ev.ambientC,
    design: ev.design,
    cell: getCell(ev.design.cellId),
    application: ev.app,
    calibration: ev.calibration,
    ageYears: ev.ageYears,
    assumptions: [...assumptionMap.values()].sort(byAssumptionId),
    results: {
      requirements: ev.requirements.map((r) => ({ id: r.def.id, title: r.def.title, value: r.value.value, unit: r.def.unit, target: r.def.target, status: r.status })),
      values: Object.fromEntries(
        Object.values(ev.values).map((v) => [v.id, { label: v.label, value: v.value, unit: v.unit, evidence: v.evidence, formula: v.formula, inputs: v.inputs }]),
      ),
    },
  }
}

export class DesignRecordError extends Error {}

/** Read a design record back. Only the design and ambient are trusted; results are recomputed. */
export function fromDesignRecord(json: unknown): { design: Design; ambientC: number; applicationId?: string; cell?: ReturnType<typeof getCell> } {
  if (!json || typeof json !== 'object') throw new DesignRecordError('Not a JSON object')
  const r = json as Partial<DesignRecord>
  if (r.schema !== RECORD_SCHEMA) throw new DesignRecordError('Not a PackTwin design record')
  if (typeof r.schemaVersion !== 'number' || r.schemaVersion > RECORD_SCHEMA_VERSION) throw new DesignRecordError('Unsupported record version')
  const d = r.design
  if (!d || typeof d.id !== 'string' || typeof d.series !== 'number' || typeof d.parallel !== 'number') throw new DesignRecordError('Design is missing or invalid')
  // A BYO cell travels inside the record, so the importer can register it before evaluating.
  let cell: ReturnType<typeof getCell> | undefined
  try {
    getCell(d.cellId)
  } catch {
    if (!r.cell || r.cell.id !== d.cellId) throw new DesignRecordError(`Unknown cell "${d.cellId}" and no cell data in the file`)
    cell = r.cell
  }
  return { design: d, ambientC: typeof r.ambientC === 'number' ? r.ambientC : 35, applicationId: r.application?.id, cell }
}
