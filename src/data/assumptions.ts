import { APPLICATION } from './application'

/**
 * Assumptions register (E7). Every "assumed" number in the engine points to one of these ids.
 * `upgrade` is what the Trust Meter shows on hover: what evidence would turn it into "Measured".
 * PLACEHOLDER values: replace with your team's register.
 */
export interface Assumption {
  id: string
  text: string
  value: number
  unit: string
  basis: string
  upgrade: string
}

export const ASSUMPTIONS: Assumption[] = [
  { id: 'A1', text: 'Usable depth of discharge window', value: 0.9, unit: '–', basis: 'Typical BMS window (5–95 % SoC)', upgrade: 'BMS SoC limits from supplier' },
  { id: 'A2', text: 'Interconnect resistance per series group', value: 0.3, unit: 'mΩ', basis: 'Nickel strip estimate', upgrade: 'Bench: 4-wire resistance of welded module' },
  { id: 'A3', text: 'Effective h, natural convection', value: 9, unit: 'W/m²K', basis: 'Textbook range for enclosed packs', upgrade: 'Bench test of h → Measured (single-cell heating test)' },
  { id: 'A4', text: 'Effective h, with Al heat spreader', value: 16, unit: 'W/m²K', basis: 'Spreader adds conduction path to case', upgrade: 'Bench test of h with spreader' },
  { id: 'A5', text: 'Effective h, forced air', value: 30, unit: 'W/m²K', basis: 'Small fan, 1–2 m/s', upgrade: 'Bench test of h with fan' },
  { id: 'A6', text: 'Hot-spot factor, natural convection', value: 1.35, unit: '×', basis: 'Centre cells see neighbours on all sides', upgrade: 'Thermocouple map of a module' },
  { id: 'A7', text: 'Hot-spot factor, Al spreader', value: 1.12, unit: '×', basis: 'Spreader evens out temperature', upgrade: 'Thermocouple map of a module' },
  { id: 'A8', text: 'Hot-spot factor, forced air', value: 1.22, unit: '×', basis: 'Downstream cells run hotter', upgrade: 'Thermocouple map of a module' },
  { id: 'A9', text: 'Cell specific heat', value: 900, unit: 'J/kgK', basis: 'Literature for 21700 NMC', upgrade: 'Calorimetry' },
  { id: 'A12', text: 'Charger efficiency', value: 0.93, unit: '–', basis: 'Typical off-board charger', upgrade: 'Charger datasheet' },
  { id: 'A13', text: 'CV tail time (10→90 %)', value: 10, unit: 'min', basis: 'Typical CC-CV taper', upgrade: 'Bench charge curve' },
  { id: 'A14', text: 'Busbar + weld mass per cell', value: 4, unit: 'g', basis: 'Nickel strip 0.15 mm', upgrade: 'Weigh a built module' },
  { id: 'A15', text: 'Enclosure mass, fixed part', value: 0.9, unit: 'kg', basis: 'ABS/Al swap-pack shell', upgrade: 'CAD mass property / weigh prototype' },
  { id: 'A16', text: 'Enclosure mass per cell', value: 6, unit: 'g', basis: 'Cell holders + potting', upgrade: 'CAD mass property' },
  { id: 'A17', text: 'Wiring + connector mass', value: 0.3, unit: 'kg', basis: 'Swap connector + harness', upgrade: 'Weigh harness' },
  { id: 'A18', text: 'USD → INR exchange rate', value: 84, unit: '₹/$', basis: 'Planning rate', upgrade: 'Use current rate' },
  { id: 'A19', text: 'Electricity tariff for operator', value: 8, unit: '₹/kWh', basis: 'Commercial tariff estimate', upgrade: 'Operator electricity bill' },
  { id: 'A20', text: 'Cycle life halves every +10 °C above 25 °C', value: 10, unit: '°C', basis: 'Arrhenius rule of thumb', upgrade: 'Ageing test at two temperatures' },
  { id: 'A21', text: 'Al heat-spreader mass', value: 0.6, unit: 'kg', basis: 'CAD estimate, 1 mm Al plates', upgrade: 'Weigh prototype spreader' },
  { id: 'A22', text: 'Fan + duct mass', value: 0.35, unit: 'kg', basis: '60 mm fan + ABS duct', upgrade: 'Weigh prototype' },
  { id: 'A23', text: 'Al heat-spreader cost', value: 4, unit: '$', basis: 'Supplier quote estimate', upgrade: 'Supplier quote' },
  { id: 'A24', text: 'Fan + duct cost', value: 9, unit: '$', basis: 'Catalogue price', upgrade: 'Supplier quote' },
  { id: 'A25', text: 'BMS board mass', value: 0.35, unit: 'kg', basis: '16S BMS with heatsink', upgrade: 'BMS datasheet' },
  { id: 'A26', text: 'BMS cost', value: 40, unit: '$', basis: '16S smart BMS, volume price', upgrade: 'Supplier quote' },
  { id: 'A27', text: 'Enclosure + holders cost', value: 22, unit: '$', basis: 'Injection-moulded shell estimate', upgrade: 'Supplier quote' },
  { id: 'A28', text: 'Busbar + welding cost per cell', value: 0.12, unit: '$', basis: 'Nickel strip + spot weld', upgrade: 'Assembler quote' },
  { id: 'A29', text: 'NTC sensor cost (each, fitted)', value: 0.8, unit: '$', basis: 'NTC + lead + fitting', upgrade: 'Supplier quote' },
  { id: 'A30', text: 'Assembly + test cost', value: 10, unit: '$', basis: 'Labour estimate per pack', upgrade: 'Assembler quote' },
  { id: 'A31', text: 'h enhancement, Al spreader vs natural', value: 1.78, unit: '×', basis: 'Ratio of A4 to A3', upgrade: 'Bench test with and without spreader' },
  { id: 'A32', text: 'h enhancement, forced air vs natural', value: 3.33, unit: '×', basis: 'Ratio of A5 to A3', upgrade: 'Bench test with fan' },
  { id: 'A33', text: 'Full-equivalent cycles per day in service', value: 1, unit: 'cycles/day', basis: 'Two delivery blocks at partial depth', upgrade: 'Operator fleet logs' },
  { id: 'A34', text: 'Year-round mean cell temperature below design ambient', value: 8, unit: 'K', basis: 'Design ambient is a hot-day value; nights and winters are cooler', upgrade: 'Logged pack temperatures over a year' },
  { id: 'A35', text: 'Resistance growth at end of life', value: 0.5, unit: '× (+50 %)', basis: 'Typical NMC ageing data', upgrade: 'Ageing test (resistance vs cycles)' },
  { id: 'A36', text: 'Cell capacity spread (1σ)', value: 2, unit: '%', basis: 'Typical incoming-inspection spread', upgrade: 'Measure capacity of a batch of cells' },
]

// Mission profile values (M1–M7) are assumptions too: they come from the application template.
const MISSION: [keyof typeof APPLICATION, string, string][] = [
  ['avgPowerW', 'Average ride power', 'W'],
  ['peakPowerW', 'Peak power (hill / launch)', 'W'],
  ['peakDurationS', 'Peak power duration', 's'],
  ['peakFraction', 'Share of ride time at peak', '–'],
  ['rideMin', 'Ride time per block', 'min'],
  ['restBeforeChargeMin', 'Rest before charge (swap handling)', 'min'],
  ['avgSpeedKmh', 'Average speed', 'km/h'],
]
MISSION.forEach(([key, text, unit], i) => {
  ASSUMPTIONS.push({
    id: `M${i + 1}`,
    text,
    value: APPLICATION[key] as number,
    unit,
    basis: `Mission profile: ${APPLICATION.name}`,
    upgrade: 'Logged ride data from operator fleet (GPS + current logger)',
  })
})

export const MISSION_ASSUMPTION_ID: Partial<Record<keyof typeof APPLICATION, string>> = Object.fromEntries(
  MISSION.map(([key], i) => [key, `M${i + 1}`]),
)

export const byAssumptionId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id, undefined, { numeric: true })

export function getAssumption(id: string): Assumption {
  const a = ASSUMPTIONS.find((x) => x.id === id)
  if (!a) throw new Error(`Unknown assumption: ${id}`)
  return a
}

export const A = (id: string) => getAssumption(id).value
