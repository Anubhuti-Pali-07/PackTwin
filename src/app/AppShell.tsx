import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { MONTHS, getCity } from '../data/climate'
import { getTemplate } from '../data/templates'
import { CostMeter } from '../features/cost-meter/CostMeter'
import { JudgeMode } from '../features/judge/JudgeMode'
import { startJudgeMode } from '../features/judge/startJudge'
import { useJudgeStore } from '../features/judge/judgeStore'
import { Negotiator } from '../features/negotiator/Negotiator'
import { Onboarding } from '../features/onboarding/Onboarding'
import { ReceiptDrawer } from '../features/receipt/ReceiptDrawer'
import { AmbientControl, DesignPicker } from '../features/scorecard/DesignControls'
import { ScorecardStrip } from '../features/scorecard/Scorecard'
import { Tour } from '../features/tour/Tour'
import { useTourStore } from '../features/tour/tourStore'
import { TrustGauge } from '../features/trust/TrustGauge'
import { useDesignStore } from '../store/designStore'
import { useUrlSync } from '../store/useUrlSync'

const NAV = [
  { to: '/workbench', label: 'Workbench' },
  { to: '/diagnose', label: 'Diagnose' },
  { to: '/compare', label: 'Compare' },
  { to: '/evidence', label: 'Evidence' },
  { to: '/verdict/B', label: 'Verdict' },
]

export function AppShell() {
  useUrlSync()
  const { search, pathname } = useLocation()
  const judgeActive = useJudgeStore((s) => s.active)
  const canUndo = useDesignStore((s) => s.history.length > 0)
  const undo = useDesignStore((s) => s.undo)
  const keep = new URLSearchParams(search)
  // On the boarding pass (#12) a phone shows the pass first: header extras collapse below lg.
  const isVerdict = pathname.startsWith('/verdict')
  const navSearch = ['d', 'amb', 'lens'].filter((k) => keep.has(k)).map((k) => `${k}=${encodeURIComponent(keep.get(k)!)}`).join('&')

  return (
    <div className={`min-h-screen ${judgeActive ? 'pb-28' : ''}`}>
      <header className="no-print sticky top-0 z-40 border-b border-line bg-panel/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          <Link to="/workbench" className="flex items-center gap-2">
            <Logo />
            <span className="text-[15px] font-semibold tracking-tight">PackTwin</span>
          </Link>
          <nav className="flex flex-wrap gap-0.5" aria-label="Main" data-tour="nav">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={{ pathname: n.to, search: navSearch ? `?${navSearch}` : '' }}
                className={({ isActive }) =>
                  `rounded-md px-2.5 py-1.5 text-xs font-medium ${isActive || (n.to.startsWith('/verdict') && pathname.startsWith('/verdict')) ? 'bg-accent-soft text-accent' : 'text-muted hover:text-ink'}`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className={`ml-auto flex-wrap items-center gap-x-4 gap-y-2 ${isVerdict ? 'hidden lg:flex' : 'flex'}`}>
            <SetupChip />
            <div data-tour="designs"><DesignPicker /></div>
            <div data-tour="ambient"><AmbientControl /></div>
            <div data-tour="trust"><TrustGauge /></div>
            <CostMeter />
            <div className="flex items-center gap-1">
              <button onClick={undo} disabled={!canUndo} className="rounded-md px-2 py-1.5 text-xs text-muted hover:bg-canvas hover:text-ink disabled:opacity-30" title="Undo the last change">↶ Undo</button>
              <button onClick={() => useTourStore.getState().start()} className="rounded-md px-2 py-1.5 text-xs text-muted hover:bg-canvas hover:text-ink" title="Guided tour">? Tour</button>
              <button onClick={startJudgeMode} disabled={judgeActive} data-tour="judge" className="rounded-md bg-ink px-2.5 py-1.5 text-xs font-semibold text-white hover:brightness-125 disabled:opacity-50">Judge mode ▶</button>
            </div>
          </div>
        </div>
        <div className={`border-t border-line/70 bg-canvas/60 ${isVerdict ? 'hidden lg:block' : ''}`}>
          <div className="mx-auto max-w-[1400px] px-4 py-1.5" data-tour="scorecard">
            <ScorecardStrip />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1400px] px-4 py-5">
        <Outlet />
      </main>
      <ReceiptDrawer />
      <Negotiator />
      <JudgeMode />
      <Tour />
      <Onboarding />
    </div>
  )
}

function SetupChip() {
  const applicationId = useDesignStore((s) => s.applicationId)
  const cityId = useDesignStore((s) => s.cityId)
  const monthIndex = useDesignStore((s) => s.monthIndex)
  const city = cityId ? getCity(cityId) : undefined
  const tpl = getTemplate(applicationId)
  return (
    <Link to="/setup" className="rounded-md border border-line px-2.5 py-1 text-xs hover:bg-canvas" title="Application template, city and cell library">
      <span className="text-muted">Setup:</span> <span className="font-medium">{tpl.name.split(' (')[0]}</span>
      {city && <span className="text-muted"> · {city.name}{monthIndex !== null ? ` ${MONTHS[monthIndex]}` : ''}</span>}
    </Link>
  )
}

function Logo() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
      <rect x="2" y="6" width="18" height="12" rx="2.5" fill="none" stroke="var(--color-accent)" strokeWidth="2" />
      <rect x="20" y="10" width="2.5" height="4" rx="1" fill="var(--color-accent)" />
      <path d="M6 15V9M10 15V9M14 15V9" stroke="var(--color-accent)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

