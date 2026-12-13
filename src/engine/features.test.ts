import { describe, expect, test } from 'vitest'
import { getCell } from '../data/cells'
import { INITIAL_DESIGNS } from '../data/designs'
import { getTemplate } from '../data/templates'
import { ageingTombstones, allPassUpTo } from './ageing'
import { fitBench, parseBenchCsv, toCalibration } from './calibration'
import { checkCell, parseDatasheet } from './cellCheck'
import { evaluateContracts } from './contracts'
import { evaluate } from './evaluate'
import { proposeFixes, targetForRequirement } from './fixes'
import { centrality, gridOf, sensorCells } from './layout'
import { missionTimeline } from './mission'
import { parallelSweep, runMonteCarlo } from './montecarlo'
import { computeRipple } from './ripple'
import { computeRisks } from './risks'
import { syntheticBenchCsv } from './syntheticBench'
import { trustSummary } from './trust'

const byId = (id: string) => INITIAL_DESIGNS.find((d) => d.id === id)!
const B = byId('B')
const base = byId('baseline')

describe('layout and heat field (E6)', () => {
  test('centre cell has centrality 1 and corners are cooler', () => {
    const g = gridOf(B)
    const cx = Math.floor((g.nx - 1) / 2)
    const cy = Math.floor((g.ny - 1) / 2)
    expect(centrality(cx, cy, g)).toBeCloseTo(1, 9)
    expect(centrality(0, 0, g)).toBeLessThan(0.3)
  })
  test('sensors stay inside the grid and do not overlap', () => {
    const pos = sensorCells({ ...B, sensorCount: 6 })
    expect(new Set(pos.map((p) => `${p.x},${p.y}`)).size).toBe(6)
    for (const p of pos) {
      expect(p.x).toBeLessThan(B.series)
      expect(p.y).toBeLessThan(B.parallel)
    }
  })
  test('edge sensors leave a bigger blind spot than distributed ones', () => {
    const edge = evaluate({ ...B, sensorLayout: 'edge' }, 35).values['sense.blindSpot'].value
    const dist = evaluate({ ...B, sensorLayout: 'distributed' }, 35).values['sense.blindSpot'].value
    expect(edge).toBeGreaterThan(dist)
  })
})

describe('mission timeline (E3)', () => {
  test('timeline agrees with the scorecard numbers', () => {
    const ev = evaluate(base, 35)
    const tl = missionTimeline(ev)
    const rideEnd = tl.points.find((p) => Math.abs(p.t - tl.marks.rideEnd) < 1e-9)!
    expect(rideEnd.tHot).toBeCloseTo(ev.values['thermal.hotCellTemp'].value, 6)
    expect(tl.marks.done - tl.marks.rideEnd).toBeCloseTo(ev.values['app.restTime'].value + ev.values['charge.turnaround'].value, 6)
  })
  test('baseline at 35 °C has a charging problem event', () => {
    const tl = missionTimeline(evaluate(base, 35))
    expect(tl.events.some((e) => e.requirementId === 'R6' && e.severity === 'fail')).toBe(true)
  })
})

describe('Monte Carlo (E5)', () => {
  test('is repeatable with a seed and loss grows with spread', () => {
    const inp = { series: 14, parallel: 4, cellAh: 4.5, cellV: 3.6, dod: 0.9, samples: 2000, seed: 1 }
    const a = runMonteCarlo({ ...inp, spreadPct: 2 })
    expect(runMonteCarlo({ ...inp, spreadPct: 2 }).p95).toBe(a.p95)
    expect(runMonteCarlo({ ...inp, spreadPct: 4 }).lossP95).toBeGreaterThan(a.lossP95)
    expect(a.p95).toBeLessThan(a.ideal)
  })
  test('more parallel cells average out the spread', () => {
    const s = parallelSweep({ series: 14, cellAh: 4.5, cellV: 3.6, dod: 0.9, samples: 2000, spreadPct: 2, seed: 3 }, 8)
    expect(s[7].lossPct).toBeLessThan(s[0].lossPct)
  })
})

describe('Bench-to-Twin (#5)', () => {
  const cell = getCell('hp-21700-45')
  const csv = syntheticBenchCsv(cell, { rMOhm: 17, h: 11, cp: 1000, current: 10, ambient: 27, seconds: 3600, noise: 0.05 })

  test('fit recovers R, h and c_p from synthetic data', () => {
    const fit = fitBench(parseBenchCsv(csv), cell)
    expect(fit.rMeasured).toBeCloseTo(17, 0)
    expect(fit.hMeasured).toBeGreaterThan(10)
    expect(fit.hMeasured).toBeLessThan(12)
    expect(fit.cpMeasured).toBeGreaterThan(900)
    expect(fit.cpMeasured).toBeLessThan(1100)
    expect(fit.errorAfterPct).toBeLessThan(fit.errorBeforePct)
  })

  test('calibration turns inputs into measured evidence and raises trust', () => {
    const cal = toCalibration(fitBench(parseBenchCsv(csv), cell), cell, 'test.csv')
    const before = trustSummary(evaluate(B, 35))
    const ev = evaluate(B, 35, { calibration: cal })
    expect(ev.values['cell.resistanceNew'].evidence).toBe('measured')
    expect(trustSummary(ev).measuredPct).toBeGreaterThan(before.measuredPct)
  })

  test('rejects files without the needed columns', () => {
    expect(() => parseBenchCsv('a,b\n1,2\n'.repeat(12))).toThrow()
  })
})

describe('Ageing (#6)', () => {
  test('year 0 equals the fresh design and capacity fades with years', () => {
    const fresh = evaluate(B, 35)
    const y0 = evaluate(B, 35, { ageYears: 0 })
    expect(y0.values['elec.usableEnergy'].value).toBeCloseTo(fresh.values['elec.usableEnergy'].value, 9)
    const y3 = evaluate(B, 35, { ageYears: 3 })
    expect(y3.values['elec.usableEnergy'].value).toBeLessThan(fresh.values['elec.usableEnergy'].value)
    expect(y3.values['thermal.hotCellTemp'].value).toBeGreaterThan(fresh.values['thermal.hotCellTemp'].value)
  })
  test('tombstones are sorted by year', () => {
    const t = ageingTombstones(base, 35)
    for (let i = 1; i < t.length; i++) expect(t[i].year).toBeGreaterThanOrEqual(t[i - 1].year)
  })
})

describe('Negotiator, contracts, ripple, risks', () => {
  test('fix cards for a failing baseline requirement improve it', () => {
    const ev = evaluate(base, 35)
    const failing = ev.requirements.find((r) => r.status === 'fail')!
    const target = targetForRequirement(ev, failing.def.id)
    const fixes = proposeFixes(base, 35, target)
    expect(fixes.length).toBeGreaterThanOrEqual(2)
    for (const f of fixes) expect(f.priceTag).toMatch(/kg/)
  })
  test('contracts name both sides when broken', () => {
    const broken = evaluateContracts(evaluate(base, 35)).filter((c) => c.status === 'fail')
    expect(broken.length).toBeGreaterThan(0)
    expect(broken[0].sentence).toMatch(/broke its promise to/)
  })
  test('ripple explains a parallel-count change down to a requirement', () => {
    const before = evaluate(B, 35)
    const after = evaluate({ ...B, parallel: 3 }, 35)
    const r = computeRipple(before, after)
    expect(r.changedInputs.map((c) => c.id)).toContain('elec.parallel')
    expect(r.chain.length).toBeGreaterThanOrEqual(3)
    expect(r.caption).toContain('→')
  })
  test('risks are at most three and sorted by score', () => {
    const ev = evaluate(B, 35)
    const risks = computeRisks(ev, trustSummary(ev), allPassUpTo(B))
    expect(risks.length).toBe(3)
    expect(risks[0].likelihood * risks[0].impact).toBeGreaterThanOrEqual(risks[2].likelihood * risks[2].impact)
  })
})

describe('templates and BYO cell (#11)', () => {
  test('templates change requirement targets', () => {
    const ev = evaluate(B, 35, { app: getTemplate('e-rickshaw') })
    expect(ev.requirements.find((r) => r.def.id === 'R1')!.def.target).toBe(2500)
    const solar = evaluate(B, 35, { app: getTemplate('solar-storage') })
    expect(solar.values['cost.operatorMetric'].unit).toBe('₹/kWh')
  })
  test('datasheet paste is parsed with unit conversion', () => {
    const p = parseDatasheet('Nominal voltage: 3.6 V\nCapacity = 5000 mAh\nWeight: 0.07 kg\nAC impedance: 0.016 Ω\nPulse duration: 10 s')
    expect(p.nominalV).toBe(3.6)
    expect(p.capacityAh).toBe(5)
    expect(p.massG).toBe(70)
    expect(p.resistanceMOhm).toBe(16)
    expect(p.pulseDurationS).toBe(10)
  })
  test('sanity checks catch an impossible cell', () => {
    const bad = { ...getCell('hp-21700-45'), massG: 20 }
    expect(checkCell(bad).some((i) => i.level === 'error')).toBe(true)
    expect(checkCell(getCell('hp-21700-45')).filter((i) => i.level === 'error')).toEqual([])
  })
})

describe('traceability stays honest', () => {
  test('a fresh pack shows no ageing assumptions behind its results', async () => {
    const { assumptionsBehind } = await import('./receipt')
    const ev = evaluate(B, 35)
    const ids = ev.requirements.flatMap((r) => assumptionsBehind(ev.values, r.value.id).map((a) => a.id))
    for (const a of ['A33', 'A34', 'A35']) expect(ids).not.toContain(a)
    const aged = evaluate(B, 35, { ageYears: 2 })
    expect(assumptionsBehind(aged.values, 'elec.usableEnergy').map((a) => a.id)).toContain('A33')
  })
})
