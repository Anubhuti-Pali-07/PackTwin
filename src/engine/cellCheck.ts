import type { Cell } from './types'

/** #11 BYO cell: sanity checks on typed or pasted datasheet values. */
export interface CellIssue {
  field: keyof Cell | 'general'
  level: 'error' | 'warning'
  text: string
}

export function checkCell(c: Cell): CellIssue[] {
  const out: CellIssue[] = []
  const err = (field: CellIssue['field'], text: string) => out.push({ field, level: 'error', text })
  const warn = (field: CellIssue['field'], text: string) => out.push({ field, level: 'warning', text })
  const num: (keyof Cell)[] = ['capacityAh', 'nominalV', 'massG', 'resistanceMOhm', 'pulseCurrentA', 'pulseDurationS', 'continuousCurrentA', 'maxChargeCurrentA', 'cycleLife', 'priceUSD', 'diameterMm', 'heightMm']
  for (const f of num) if (!(typeof c[f] === 'number' && Number.isFinite(c[f] as number) && (c[f] as number) > 0)) err(f, 'Must be a positive number.')
  if (out.length) return out
  if (!c.name.trim()) err('name', 'Give the cell a name.')
  if (c.nominalV < 1.8 || c.nominalV > 4.4) err('nominalV', 'Li-ion cells are between 1.8 V and 4.4 V nominal.')
  if (c.capacityAh > 400) err('capacityAh', 'Capacity above 400 Ah is not a single cell.')
  const whPerKg = (c.capacityAh * c.nominalV) / (c.massG / 1000)
  if (whPerKg > 320) err('massG', `That is ${whPerKg.toFixed(0)} Wh/kg, above any commercial cell. Check capacity or mass.`)
  else if (whPerKg < 60) warn('massG', `Only ${whPerKg.toFixed(0)} Wh/kg. Check capacity or mass.`)
  if (c.pulseCurrentA < c.continuousCurrentA) err('pulseCurrentA', 'Pulse rating should be at least the continuous rating.')
  if (c.resistanceMOhm < 0.1 || c.resistanceMOhm > 200) err('resistanceMOhm', 'Resistance should be between 0.1 and 200 mΩ.')
  const cRate = c.continuousCurrentA / c.capacityAh
  if (cRate > 15) warn('continuousCurrentA', `Continuous rating is ${cRate.toFixed(1)}C. That is unusually high.`)
  if (c.maxChargeCurrentA > c.continuousCurrentA) warn('maxChargeCurrentA', 'Charge rating above discharge rating is unusual.')
  if (c.cycleLife < 100 || c.cycleLife > 10000) warn('cycleLife', 'Cycle life is usually 300–6000 cycles.')
  if (c.diameterMm > 100 || c.heightMm > 400) warn('general', 'Large format: the cylindrical heat model may not fit prismatic or pouch cells.')
  if (!c.source.trim()) warn('source', 'Add the datasheet name so receipts can cite it.')
  return out
}

const KEYS: [RegExp, keyof Cell][] = [
  [/capacity|ah\b/i, 'capacityAh'],
  [/nominal\s*volt|voltage/i, 'nominalV'],
  [/mass|weight/i, 'massG'],
  [/resist|impedance|ir\b|dcir/i, 'resistanceMOhm'],
  [/pulse\s*dur/i, 'pulseDurationS'],
  [/pulse/i, 'pulseCurrentA'],
  [/charge\s*(current|rate)|max\s*charge/i, 'maxChargeCurrentA'],
  [/continuous|max\s*discharge|discharge\s*current/i, 'continuousCurrentA'],
  [/cycle/i, 'cycleLife'],
  [/price|cost/i, 'priceUSD'],
  [/diameter/i, 'diameterMm'],
  [/height|length/i, 'heightMm'],
]

/** Parse pasted datasheet lines like "Nominal voltage: 3.6 V" or "Capacity = 5000 mAh". */
export function parseDatasheet(text: string): Partial<Cell> {
  const out: Partial<Record<keyof Cell, number>> = {}
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([^:=\t]+?)\s*[:=\t]\s*([-+]?\d+(?:[.,]\d+)?)\s*([a-zA-Zµμ°/%Ω]*)/)
    if (!m) continue
    const key = m[1]
    let value = Number(m[2].replace(',', '.'))
    const unit = m[3].toLowerCase()
    const hit = KEYS.find(([re]) => re.test(key))
    if (!hit) continue
    const field = hit[1]
    if (field === 'capacityAh' && unit === 'mah') value /= 1000
    if (field === 'massG' && unit === 'kg') value *= 1000
    if (field === 'resistanceMOhm' && (unit === 'ω' || unit === 'ohm')) value *= 1000
    if (out[field] === undefined) out[field] = value
  }
  return out as Partial<Cell>
}
