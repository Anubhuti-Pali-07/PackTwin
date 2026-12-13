import { describe, expect, test } from 'vitest'
import { APPLICATION } from '../data/application'
import { INITIAL_DESIGNS, RECOMMENDED_ID } from '../data/designs'
import { REQUIREMENTS } from '../data/requirements'
import { fromDesignRecord, toDesignRecord } from './designRecord'
import { evaluate } from './evaluate'
import { assumptionsBehind, citation } from './receipt'
import { Trace, upstream } from './traced'
import { trustSummary } from './trust'

const B = INITIAL_DESIGNS.find((d) => d.id === RECOMMENDED_ID)!

describe('Trace', () => {
  test('calc substitutes real values into the formula and records inputs', () => {
    const t = new Trace()
    const I = t.input('I', { label: 'I', value: 4.7, unit: 'A', subsystem: 'electrical', evidence: 'design' })
    const R = t.input('R', { label: 'R', value: 20, unit: 'mΩ', subsystem: 'cell', evidence: 'datasheet' })
    const Q = t.calc('Q', { label: 'Q', unit: 'W', subsystem: 'thermal', formula: 'Q = I² × R / 1000', vars: { I, R } }, (v) => (v.I ** 2 * v.R) / 1000)
    expect(Q.value).toBeCloseTo(0.4418, 4)
    expect(Q.substituted).toBe('Q = 4.70² × 20.0 / 1000')
    expect(Q.inputs.sort()).toEqual(['I', 'R'])
  })

  test('duplicate ids are rejected', () => {
    const t = new Trace()
    t.input('x', { label: 'x', value: 1, unit: '', subsystem: 'cell', evidence: 'design' })
    expect(() => t.input('x', { label: 'x', value: 1, unit: '', subsystem: 'cell', evidence: 'design' })).toThrow()
  })
})

describe('evaluate', () => {
  test('returns all eight requirements for every design', () => {
    for (const d of INITIAL_DESIGNS) {
      const ev = evaluate(d, 35)
      expect(ev.requirements.map((r) => r.def.id)).toEqual(REQUIREMENTS.map((r) => r.id))
    }
  })

  test('is deterministic', () => {
    expect(evaluate(B, 35).values).toEqual(evaluate(B, 35).values)
  })

  test('every calculated value only points to values that exist (graph is closed)', () => {
    const ev = evaluate(B, 35)
    for (const v of Object.values(ev.values)) {
      for (const id of v.inputs) expect(ev.values[id], `${v.id} -> ${id}`).toBeDefined()
      if (v.evidence === 'calculated') expect(v.formula).toBeTruthy()
    }
  })

  test('the recommended design passes its own rules at 35 °C (F0)', () => {
    const ev = evaluate(B, 35)
    const failing = ev.requirements.filter((r) => r.status === 'fail').map((r) => r.def.id)
    expect(failing).toEqual([])
  })

  test('mass breakdown adds up to pack mass', () => {
    const ev = evaluate(B, 35)
    const sum = ev.massBreakdown.reduce((s, b) => s + b.value.value, 0)
    expect(sum).toBeCloseTo(ev.values['mech.packMass'].value, 6)
  })

  test('R3 uses the pulse rating only when the peak is shorter than the rated pulse', () => {
    const short = evaluate(B, 35, { app: { ...APPLICATION, peakDurationS: 5 } })
    const long = evaluate(B, 35, { app: { ...APPLICATION, peakDurationS: 30 } })
    expect(short.values['elec.peakLimit'].value).toBe(45)
    expect(long.values['elec.peakLimit'].value).toBe(20)
    const r3 = long.requirements.find((r) => r.def.id === 'R3')!
    expect(r3.subChecks).toHaveLength(2)
    expect(r3.status).toBe('fail')
  })

  test('hotter ambient never makes the hottest cell cooler', () => {
    let prev = -Infinity
    for (let amb = 25; amb <= 50; amb += 5) {
      const v = evaluate(B, amb).values['thermal.hotCellTemp'].value
      expect(v).toBeGreaterThanOrEqual(prev)
      prev = v
    }
  })
})

describe('receipts and trust', () => {
  test('pack mass receipt lists the mass assumptions', () => {
    const ev = evaluate(B, 35)
    const ids = assumptionsBehind(ev.values, 'mech.packMass').map((a) => a.id)
    expect(ids).toEqual(expect.arrayContaining(['A14', 'A15', 'A16', 'A17', 'A25']))
    expect(upstream(ev.values, 'mech.packMass').length).toBeGreaterThan(5)
  })

  test('citation mentions value, design and evidence', () => {
    const ev = evaluate(B, 35)
    const c = citation(ev.values, 'thermal.hotCellTemp', 'Option B', '0.2.0')
    expect(c).toContain('Option B')
    expect(c).toContain('Evidence: assumed')
  })

  test('trust meter is 0 % measured until bench data exists (never fake it)', () => {
    const t = trustSummary(evaluate(B, 35))
    expect(t.measured).toBe(0)
    expect(t.total).toBeGreaterThan(0)
    expect(t.datasheetPct + t.assumedPct).toBeCloseTo(100, 6)
  })
})

describe('design record (E8)', () => {
  test('round-trips: export -> JSON -> import gives the same results', () => {
    const ev = evaluate(B, 38)
    const json = JSON.parse(JSON.stringify(toDesignRecord(ev)))
    const back = fromDesignRecord(json)
    const ev2 = evaluate(back.design, back.ambientC)
    expect(ev2.requirements.map((r) => [r.def.id, r.value.value, r.status])).toEqual(
      ev.requirements.map((r) => [r.def.id, r.value.value, r.status]),
    )
  })

  test('rejects files that are not design records', () => {
    expect(() => fromDesignRecord({ hello: 1 })).toThrow()
    expect(() => fromDesignRecord(null)).toThrow()
  })
})
