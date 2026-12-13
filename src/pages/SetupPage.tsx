import { Panel } from '../components/ui'
import { TEMPLATES } from '../data/templates'
import { CellEditor } from '../features/setup/CellEditor'
import { ClimateMap } from '../features/setup/ClimateMap'
import { resetAllState, useDesignStore } from '../store/designStore'

/** Setup: application template (#11), India Climate Map (#18) and BYO cell (#11). */
export function SetupPage() {
  const applicationId = useDesignStore((s) => s.applicationId)
  const setApplication = useDesignStore((s) => s.setApplication)
  return (
    <div className="space-y-5">
      <Panel title="Application template" right={<span className="text-xs text-muted">Duty cycle and some targets change with the template</span>}>
        <div className="grid gap-3 md:grid-cols-3">
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              onClick={() => setApplication(t.id)}
              aria-pressed={applicationId === t.id}
              className={`rounded-lg border p-3 text-left ${applicationId === t.id ? 'border-accent bg-accent-soft ring-1 ring-accent' : 'border-line hover:bg-canvas'}`}
            >
              <div className="text-sm font-semibold">{t.name}</div>
              <div className="mt-0.5 text-xs text-muted">{t.description}</div>
              <div className="mt-2 text-[11px] text-muted">
                {t.avgPowerW} W avg · {t.peakPowerW} W peak · {t.rideMin} min {t.kind === 'vehicle' ? 'ride' : 'discharge'}
                {t.requirementOverrides && ` · targets: ${Object.entries(t.requirementOverrides).map(([k, v]) => `${k} ${v}`).join(', ')}`}
              </div>
            </button>
          ))}
        </div>
      </Panel>

      <Panel title="India Climate Map: where does the pack run?">
        <ClimateMap />
      </Panel>

      <Panel title="Bring your own cell">
        <CellEditor />
      </Panel>

      <div className="text-right">
        <button onClick={() => confirm('Clear everything saved in this browser (variants, BYO cells, calibration)?') && resetAllState()} className="text-xs text-muted underline hover:text-fail">
          Reset all saved data in this browser
        </button>
      </div>
    </div>
  )
}
