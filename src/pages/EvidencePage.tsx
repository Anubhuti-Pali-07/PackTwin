import { useState } from 'react'
import { EvidenceBadge, Panel } from '../components/ui'
import { ASSUMPTIONS, MISSION_ASSUMPTION_ID } from '../data/assumptions'
import { BenchToTwin } from '../features/calibration/BenchToTwin'
import { AssumptionBoard, type BoardItem } from '../features/evidence/AssumptionBoard'
import { TraceMap } from '../features/evidence/TraceMap'
import { assumptionsBehind } from '../engine/receipt'
import { useEvaluation, useTrust } from '../store/useEvaluation'

/** E7 traceability (flow cards) + assumptions register (card board) + Trust Meter breakdown (#4). */
export function EvidencePage() {
  const ev = useEvaluation()
  const trust = useTrust()
  // assumption being hovered (lights it up in both views) and the one clicked from a flow card
  const [hot, setHot] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const pick = (id: string) => {
    setPicked(id)
    document.getElementById(`assumption-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    window.setTimeout(() => setPicked((p) => (p === id ? null : p)), 2500)
  }

  const usedBy = new Map<string, string[]>()
  for (const r of ev.requirements) {
    for (const a of assumptionsBehind(ev.values, r.value.id)) usedBy.set(a.id, [...(usedBy.get(a.id) ?? []), r.def.id])
  }

  const items: BoardItem[] = ASSUMPTIONS.map((a0) => {
    const missionKey = Object.entries(MISSION_ASSUMPTION_ID).find(([, id]) => id === a0.id)?.[0] as keyof typeof ev.app | undefined
    const a = missionKey ? { ...a0, value: ev.app[missionKey] as number, basis: `Mission profile: ${ev.app.name}` } : a0
    return { ...a, used: usedBy.get(a.id) ?? [] }
  })

  return (
    <div className="space-y-5">
      <Panel title="Bench-to-Twin calibration" right={<span className="text-xs text-muted">The only measured evidence on the site</span>}>
        <div data-tour="bench"><BenchToTwin /></div>
      </Panel>

      <Panel title={`Trust: how sure are we about ${ev.design.name}?`}>
        <div className="grid gap-4 sm:grid-cols-4">
          <Stat label="Measured" value={trust.measured} pct={trust.measuredPct} evidence="measured" />
          <Stat label="Datasheet" value={trust.datasheet} pct={trust.datasheetPct} evidence="datasheet" />
          <Stat label="Assumed" value={trust.assumed} pct={trust.assumedPct} evidence="assumed" />
          <div className="text-xs text-muted">
            Counts the {trust.total} evidence-bearing inputs behind R1–R8. Design choices are not counted.{' '}
            {trust.measured === 0 ? 'Measured stays at 0 % until bench data is uploaded. It is never faked.' : 'Measured values come from the Bench-to-Twin upload above.'}
          </div>
        </div>
      </Panel>

      <Panel title="Traceability map" right={<span className="text-xs text-muted">Each card reads components → assumptions → model → result. Click a card for its receipt, click an assumption to jump to it.</span>}>
        <TraceMap ev={ev} hot={hot} onHot={setHot} onPick={pick} />
      </Panel>

      <Panel title="Assumptions register" right={<span className="text-xs text-muted">Every number labelled “assumed”, with what would upgrade it</span>}>
        <AssumptionBoard items={items} designName={ev.design.name} reqIds={ev.requirements.map((r) => r.def.id)} hot={hot} onHot={setHot} picked={picked} />
      </Panel>
    </div>
  )
}

function Stat({ label, value, pct, evidence }: { label: string; value: number; pct: number; evidence: 'measured' | 'datasheet' | 'assumed' }) {
  return (
    <div>
      <EvidenceBadge evidence={evidence} title={label} />
      <div className="mt-1.5 flex items-baseline gap-2">
        <span className="tnum text-2xl font-semibold">{pct.toFixed(0)} %</span>
        <span className="text-xs text-muted">{value} inputs</span>
      </div>
    </div>
  )
}

