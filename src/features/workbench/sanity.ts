import type { Evaluation } from '../../engine/types'

export interface SanityWarning {
  id: string
  text: string
}

/** E2 polish: warn on odd inputs before they become confusing results. */
export function sanityWarnings(ev: Evaluation): SanityWarning[] {
  const v = ev.values
  const d = ev.design
  const out: SanityWarning[] = []
  if (v['elec.packVoltage'].value > 60) out.push({ id: 'selv', text: 'Pack is above 60 V DC: no longer extra-low voltage, so stricter insulation and handling rules apply.' })
  if (d.parallel === 1) out.push({ id: 'single', text: 'Single string (P = 1): one weak cell limits the whole pack.' })
  if (d.sensorCount < 2) out.push({ id: 'onesensor', text: 'One sensor cannot see a hot spot. Use at least two.' })
  if (d.sensorCount > v['elec.cellCount'].value / 2) out.push({ id: 'sensors', text: 'More than one sensor per two cells is unusual and adds cost and wiring.' })
  if (d.bmsCurrentLimitA < v['elec.peakPackCurrent'].value) out.push({ id: 'bms', text: 'BMS current limit is below the peak current: the BMS will cut power during peaks.' })
  if (d.chargeStartLimitC > 45) out.push({ id: 'chargelim', text: 'Charge-start limit above 45 °C speeds up ageing of NMC cells.' })
  if (v['charge.requestedCellCurrent'].value > v['cell.maxChargeCurrent'].value * 1.05)
    out.push({ id: 'charger', text: 'Charger is bigger than the cells can accept: the BMS limits current, so the extra charger power is wasted.' })
  if (v['charge.blockedWait'].value >= 600) out.push({ id: 'neverCool', text: 'At this ambient the pack never cools below the charge-start limit without active cooling.' })
  return out
}
