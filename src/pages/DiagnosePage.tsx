import { lazy, Suspense } from 'react'
import { useSearchParams } from 'react-router'
import { Panel } from '../components/ui'
import { AgeingPanel } from '../features/ageing/AgeingPanel'
import { ContractsView } from '../features/contracts/ContractsView'
import { MonteCarloPanel } from '../features/montecarlo/MonteCarloPanel'
import { MissionSim } from '../features/mission/MissionSim'
import { useMissionClock } from '../features/mission/useMissionClock'
import { useTimeline } from '../features/mission/useTimeline'
import { pointAt } from '../engine/mission'
import { useEvaluation } from '../store/useEvaluation'

// the 3-D model pulls in three.js (~700 kB), so it loads only when the X-ray tab is opened
const XRayModule = lazy(() => import('../features/xray/XRayModule').then((m) => ({ default: m.XRayModule })))

const VIEWS = [
  { id: 'mission', label: 'Mission simulation', title: 'Mission simulation: ride → swap → charge' },
  { id: 'contracts', label: 'Interface contracts', title: 'Whose promise did the change break?' },
  { id: 'spread', label: 'Cell spread', title: 'Cell-variation Monte Carlo' },
  { id: 'ageing', label: 'Ageing', title: 'Ageing Time Machine' },
  { id: 'xray', label: 'X-ray 3-D', title: 'X-ray module: 3-D CAD view' },
] as const
type View = (typeof VIEWS)[number]['id']

export function DiagnosePage() {
  const [params, setParams] = useSearchParams()
  const view = (VIEWS.find((v) => v.id === params.get('view'))?.id ?? 'mission') as View
  const setView = (v: View) => {
    const next = new URLSearchParams(params)
    next.set('view', v)
    setParams(next, { replace: true })
  }
  const current = VIEWS.find((v) => v.id === view)!

  // One mission clock for the whole Diagnose page: it lives here (not in the tab), so it keeps running when you switch tabs,
  // and the heat in the X-ray model follows it once the mission has started.
  const ev = useEvaluation()
  const tl = useTimeline(ev)
  const clock = useMissionClock(tl.totalMin, 5)
  const started = clock.t > 0 || clock.playing
  const heatScale = started ? pointAt(tl, clock.t).heatScale : undefined

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Diagnose views" className="flex flex-nowrap gap-1.5 overflow-x-auto">
        {VIEWS.map((v) => (
          <button key={v.id} role="tab" aria-selected={view === v.id} onClick={() => setView(v.id)} className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium ${view === v.id ? 'bg-ink text-white' : 'bg-panel text-muted ring-1 ring-line hover:text-ink'}`}>
            {v.label}
          </button>
        ))}
      </div>
      <Panel
        title={view === 'mission' ? `Mission simulation: ${ev.design.name}, ride → swap → charge` : current.title}
        right={view !== 'mission' && started ? <MiniClock playing={clock.playing} t={clock.t} total={tl.totalMin} onToggle={clock.toggle} /> : undefined}
      >
        {view === 'mission' && <MissionSim ev={ev} clock={clock} tl={tl} />}
        {view === 'contracts' && <ContractsView />}
        {view === 'spread' && <MonteCarloPanel />}
        {view === 'ageing' && <AgeingPanel />}
        {view === 'xray' && (
          <Suspense fallback={<div className="grid h-[560px] place-items-center text-sm text-muted">Loading 3-D model…</div>}>
            <XRayModule heatScale={heatScale} />
          </Suspense>
        )}
      </Panel>
    </div>
  )
}

/** Small play/pause + clock shown on the other tabs while a mission is running (the X-ray heat follows it). */
function MiniClock({ playing, t, total, onToggle }: { playing: boolean; t: number; total: number; onToggle: () => void }) {
  return (
    <div className="flex items-center gap-2 text-xs text-muted">
      <span>Mission</span>
      <button onClick={onToggle} className="rounded-md bg-ink px-2.5 py-1 font-semibold text-white">{playing ? 'Pause' : 'Play'}</button>
      <span className="tnum">{t.toFixed(0)} / {total.toFixed(0)} min</span>
    </div>
  )
}




