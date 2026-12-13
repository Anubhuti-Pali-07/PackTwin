import { describe, expect, it } from 'vitest'
import { INITIAL_DESIGNS } from '../../data/designs'
import { evaluate } from '../../engine/evaluate'
import { missionTimeline } from '../../engine/mission'
import { elecAt, elecSeries } from './missionElectrical'

describe('mission electrical model', () => {
  const d = INITIAL_DESIGNS.find((x) => x.id === 'B')!
  const ev = evaluate(d, 35)
  const tl = missionTimeline(ev)

  it('discharges while riding, is idle while resting, charges after', () => {
    expect(elecAt(ev, tl, 1).current).toBeGreaterThan(0)
    const rest = (tl.marks.rideEnd + tl.marks.chargeRequest) / 2
    if (tl.marks.chargeRequest > tl.marks.rideEnd + 0.5) expect(Math.abs(elecAt(ev, tl, rest).current)).toBeLessThan(1e-6)
    expect(elecAt(ev, tl, tl.marks.chargeStart + 1).current).toBeLessThan(0)
  })

  it('keeps the pack voltage in a sane band around nominal', () => {
    const vNom = ev.values['elec.packVoltage'].value
    for (const p of elecSeries(ev, tl, 1)) {
      expect(p.voltage).toBeGreaterThan(vNom * 0.75)
      expect(p.voltage).toBeLessThan(vNom * 1.25)
    }
  })

  it('power equals voltage × current', () => {
    const p = elecAt(ev, tl, 2)
    expect(p.power).toBeCloseTo((p.voltage * p.current) / 1000, 6)
  })
})
