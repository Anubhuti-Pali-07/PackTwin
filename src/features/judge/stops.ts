import { RECOMMENDED_ID } from '../../data/designs'
import { useDesignStore } from '../../store/designStore'
import { PLAY_MISSION_EVENT } from '../mission/useMissionClock'

/**
 * #13 Judge Mode "flight": 7 live stops, one per judging criterion, ending on the boarding pass.
 * Each action runs at `at` seconds into its stop. Total ≈ 3 min 06 s.
 */
export type Criterion = 'PU' | 'TF' | 'EQ' | 'I' | 'PE' | 'D' | 'BV'

export const CRITERIA: Record<Criterion, string> = {
  PU: 'Problem understanding',
  TF: 'Technical feasibility',
  EQ: 'Engineering quality',
  I: 'Innovation',
  PE: 'Prototype & evidence',
  D: 'Desirability',
  BV: 'Business viability',
}

export interface StopAction {
  at: number
  caption?: string
  run?: (navigate: (to: string) => void) => void
}

export interface Stop {
  criterion: Criterion
  duration: number
  actions: StopAction[]
}

const S = () => useDesignStore.getState()
/** Navigate first, then change the store a moment later, so the URL sync never races the navigation. */
const go = (nav: (to: string) => void, to: string, then?: () => void) => {
  nav(to)
  if (then) setTimeout(then, 120)
}

export const STOPS: Stop[] = [
  {
    criterion: 'PU',
    duration: 22,
    actions: [
      { at: 0, caption: 'The problem: a basic swap pack (Baseline) checked against R1–R8 at 35 °C. The strip at the top answers "does it work?" in one glance.', run: (nav) => { S().closeReceipt(); S().closeNegotiator(); go(nav, '/workbench?d=baseline&amb=35', () => { S().select('baseline'); S().setAmbient(35) }) } },
      { at: 8, caption: 'Every target has a reason. Here is R4, the hottest-cell limit, with its "why this target" line and the equation behind the result.', run: () => { const ev = S(); ev.openReceipt('thermal.hotCellTemp', { designId: 'baseline', requirementId: 'R4' }) } },
      { at: 19, run: () => S().closeReceipt() },
    ],
  },
  {
    criterion: 'TF',
    duration: 26,
    actions: [
      { at: 0, caption: `Now the recommended design. All six subsystem models re-run in about a millisecond from one shared design record.`, run: (nav) => go(nav, `/workbench?d=${RECOMMENDED_ID}`, () => S().select(RECOMMENDED_ID)) },
      { at: 5, caption: 'Live change: the city heats from 35 °C to 45 °C. The Impact Ripple traces the chain from air temperature to the requirements that fall.', run: () => { S().setAmbient(45) } },
      { at: 19, caption: 'And back to 35 °C: everything recovers. One record, six models, one answer.', run: () => { useDesignStore.setState({ lastEditAt: 0 }); S().setAmbient(35) } },
    ],
  },
  {
    criterion: 'EQ',
    duration: 28,
    actions: [
      { at: 0, caption: 'Thermal meets sensing: the Baseline runs a real day in the mission simulation. Watch the hottest cell climb above the hottest sensor, so the BMS cannot see the hot spot.', run: (nav) => go(nav, '/diagnose?view=mission&d=baseline', () => { S().select('baseline'); window.dispatchEvent(new Event(PLAY_MISSION_EVENT)) }) },
      { at: 10, caption: 'Interface contracts turn that into a team question: which subsystem broke its promise to which?', run: (nav) => nav('/diagnose?view=contracts&d=baseline') },
      { at: 19, caption: 'And the fix: priced options from the Conflict Negotiator, with mass and cost for each.', run: () => S().openNegotiator('R4', 'baseline') },
    ],
  },
  {
    criterion: 'I',
    duration: 30,
    actions: [
      { at: 0, caption: '5,000 simulated packs: cell-to-cell spread costs energy, and the headline says whether R1 still holds at p95.', run: (nav) => { S().closeNegotiator(); go(nav, `/diagnose?view=spread&d=${RECOMMENDED_ID}`, () => S().select(RECOMMENDED_ID)) } },
      { at: 13, caption: 'Ageing Time Machine: the same pack after years of use, and the first requirement to fail as the cells fade.', run: (nav) => nav(`/diagnose?view=ageing&d=${RECOMMENDED_ID}`) },
    ],
  },
  {
    criterion: 'PE',
    duration: 26,
    actions: [
      { at: 0, caption: 'Evidence, stated honestly: the Trust Meter shows how much is measured. Planned bench tests are drawn dashed, never faked.', run: (nav) => nav(`/evidence?d=${RECOMMENDED_ID}`) },
      { at: 13, caption: 'Traceability: any result leads back to its components, assumptions and model. Here is the pack mass, built bottom-up.', run: () => S().openReceipt('mech.packMass', { designId: RECOMMENDED_ID, requirementId: 'R7' }) },
    ],
  },
  {
    criterion: 'D',
    duration: 24,
    actions: [
      { at: 0, caption: 'Every discipline on one set of dials: energy, sag, current, temperature, charging, mass and cost for all three designs side by side.', run: (nav) => { S().closeReceipt(); nav('/compare') } },
      { at: 12, caption: 'And the pack itself as a 3-D CAD model: explode it and click any part to isolate it.', run: (nav) => go(nav, `/diagnose?view=xray&d=${RECOMMENDED_ID}`, () => S().select(RECOMMENDED_ID)) },
    ],
  },
  {
    criterion: 'BV',
    duration: 30,
    actions: [
      { at: 0, caption: 'The verdict: one boarding pass with the x/8 stamp, ₹ per km for the operator, the top three risks and a QR code to share.', run: (nav) => go(nav, `/verdict/${RECOMMENDED_ID}`, () => S().setLens('thermal')) },
      { at: 18, caption: 'Every number on the pass still opens its receipt. That is the end of the flight. Thank you.' },
    ],
  },
]

export const TOTAL_SECONDS = STOPS.reduce((s, x) => s + x.duration, 0)

