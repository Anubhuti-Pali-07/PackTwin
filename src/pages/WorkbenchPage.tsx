import { Num } from '../components/Num'
import { Panel, StatusBadge } from '../components/ui'
import type { TracedValue } from '../engine/traced'
import { DesignRecordButtons } from '../features/export/DesignRecordButtons'
import { Breakdown } from '../features/workbench/Breakdown'
import { CurrentCheckBars } from '../features/workbench/CurrentCheckBars'
import { sanityWarnings } from '../features/workbench/sanity'
import { WorkbenchControls } from '../features/workbench/WorkbenchControls'
import { PackRequirementMap } from '../features/workbench/PackRequirementMap'
import { isVariant, useDesignStore } from '../store/designStore'
import { runTimeMs, useEvaluation } from '../store/useEvaluation'

const KEY_NUMBERS: { title: string; ids: string[] }[] = [
  { title: 'Electrical', ids: ['elec.packVoltage', 'elec.nominalEnergy', 'elec.usableEnergy', 'elec.packResistance', 'elec.peakPackCurrent', 'elec.sagPct'] },
  { title: 'Thermal', ids: ['thermal.heatPerCell', 'thermal.tau', 'thermal.avgCellTemp', 'thermal.hotCellTemp'] },
  { title: 'Sensing', ids: ['sense.sensorMax', 'sense.blindSpot'] },
  { title: 'Charging', ids: ['charge.cellCurrent', 'charge.chargeTime', 'charge.blockedWait', 'charge.turnaround'] },
  { title: 'Mechanical', ids: ['mech.packMass', 'mech.specificEnergy'] },
  { title: 'Cost', ids: ['cost.pack', 'cost.perKWh', 'cost.operatorMetric'] },
]

export function WorkbenchPage() {
  const ev = useEvaluation()
  const runMs = runTimeMs(ev)

  const warnings = sanityWarnings(ev)
  const removeDesign = useDesignStore((s) => s.removeDesign)
  const r3 = ev.requirements.find((r) => r.def.id === 'R3')!
  const r7 = ev.requirements.find((r) => r.def.id === 'R7')!
  const r8 = ev.requirements.find((r) => r.def.id === 'R8')!
  const gap = ev.values['sense.blindSpot']

  return (
    <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
      <div className="space-y-4 lg:sticky lg:top-[132px] lg:self-start">
        <Panel title={`Design inputs · ${ev.design.name}`} right={<span className="tnum text-[11px] text-muted" title="Time the engine took for the last change (target < 300 ms)">re-run {runMs.toFixed(1)} ms</span>}>
          <p className="mb-3 text-xs text-muted">{ev.design.description}</p>
          {isVariant(ev.design.id) && (
            <button onClick={() => removeDesign(ev.design.id)} className="mb-3 text-[11px] text-muted underline hover:text-fail">Remove this variant</button>
          )}
          <WorkbenchControls />
        </Panel>
        {warnings.length > 0 && (
          <div className="space-y-1.5" role="status">
            {warnings.map((w) => (
              <div key={w.id} className="rounded-lg border border-marginal/30 bg-marginal-soft px-3 py-2 text-xs text-marginal">
                <span className="font-bold" aria-hidden>! </span>{w.text}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="min-w-0 space-y-5">
        {/* Pack photo with R1–R8 around it (target, result, pass/fail) + radar of your change */}
        <Panel
          title={<span>Your pack &amp; requirements <span className="font-normal text-muted">· {ev.passCount}/8 pass at {ev.ambientC} °C</span></span>}
          right={<span className="text-xs text-muted">Click any box for its receipt</span>}
        >
          <div data-tour="ripple"><PackRequirementMap /></div>
        </Panel>

        <div className="grid gap-5 xl:grid-cols-2">
          <Panel title="Mass breakdown (bottom-up)" right={<StatusBadge status={r7.status} />}>
            <Breakdown
              items={ev.massBreakdown}
              total={ev.values['mech.packMass'].value}
              limit={r7.def.target}
              limitLabel={`R7 limit ${r7.def.target} kg`}
              status={r7.status}
            />
          </Panel>
          <Panel title="Cell current vs ratings" right={<StatusBadge status={r3.status} />}>
            <CurrentCheckBars subChecks={r3.subChecks ?? []} />
            <p className="mt-3 text-[11px] text-muted">
              The pulse rating only applies when the peak lasts no longer than the datasheet pulse. Otherwise the continuous rating is used.
            </p>
          </Panel>
        </div>

        <div className="grid gap-5 xl:grid-cols-2">
          <Panel title="Cost breakdown" right={<StatusBadge status={r8.status} />}>
            <Breakdown items={ev.costBreakdown} total={ev.values['cost.pack'].value} />
            <p className="mt-2 text-xs text-muted">
              <Num v={ev.values['cost.perKWh']} /> against the R8 target of {r8.def.target} {r8.def.unit}.
            </p>
          </Panel>
          <Panel title="Sensor blind spot">
            <p className="text-sm">
              The hottest cell runs <Num v={gap} className="font-semibold" /> above the hottest sensor.
            </p>
            <p className="mt-1.5 text-xs text-muted">
              The BMS only sees its sensors. A large gap means it can allow charging while the hottest cell is still above the limit.
              More sensors or a distributed layout shrink the gap.
            </p>
          </Panel>
        </div>

        <Panel title="Key numbers by discipline">
          <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
            {KEY_NUMBERS.map((g) => (
              <div key={g.title}>
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{g.title}</h3>
                <dl className="space-y-1">
                  {g.ids.map((id) => <Row key={id} v={ev.values[id]} />)}
                </dl>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Design record">
          <DesignRecordButtons />
        </Panel>
      </div>
    </div>
  )
}

function Row({ v }: { v: TracedValue }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-xs">
      <dt className="text-muted">{v.label}</dt>
      <dd><Num v={v} /></dd>
    </div>
  )
}


