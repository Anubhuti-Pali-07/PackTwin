import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { RECOMMENDED_ID } from '../../data/designs'
import { useDesignStore, type Persona } from '../../store/designStore'
import { startJudgeMode } from '../judge/startJudge'
import { useTourStore } from '../tour/tourStore'

const KEY = 'packtwin-onboarded'
type Goal = 'learn' | 'design' | 'evaluate'

const PERSONAS: { id: Persona; label: string; hint: string }[] = [
  { id: 'student', label: 'Student', hint: 'I want to understand how a pack works' },
  { id: 'engineer', label: 'Engineer', hint: 'I design or review packs' },
  { id: 'decision', label: 'Manager / operator', hint: 'I need the answer and its cost' },
  { id: 'judge', label: 'Judge', hint: 'I have a few minutes to score this' },
]
const GOALS: { id: Goal; label: string }[] = [
  { id: 'learn', label: 'Learn' },
  { id: 'design', label: 'Design' },
  { id: 'evaluate', label: 'Evaluate' },
]

function seen(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return true
  }
}

/** #23 60-second onboarding: who are you and what do you want to do, then open the right path. */
export function Onboarding() {
  const location = useLocation()
  const navigate = useNavigate()
  const setPersona = useDesignStore((s) => s.setPersona)
  const [open, setOpen] = useState(() => !seen() && !location.search && !/^\/(verdict|judge)/.test(location.pathname))
  const [persona, setP] = useState<Persona | null>(null)
  const [goal, setGoal] = useState<Goal | null>(null)

  if (!open) return null
  const finish = () => {
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      /* ignore */
    }
    setOpen(false)
  }
  const go = () => {
    if (!persona || !goal) return
    setPersona(persona)
    finish()
    if (persona === 'judge') {
      startJudgeMode()
      return
    }
    if (persona === 'decision' || goal === 'evaluate') navigate(`/verdict/${RECOMMENDED_ID}`)
    else if (goal === 'learn') {
      navigate('/diagnose?view=mission')
      setTimeout(() => useTourStore.getState().start(), 300)
    } else navigate('/workbench')
  }

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-ink/40 p-4" role="dialog" aria-modal="true" aria-label="Welcome">
      <div className="w-full max-w-lg rounded-2xl bg-panel p-6 shadow-2xl">
        <h2 className="text-xl font-semibold">Welcome to PackTwin</h2>
        <p className="mt-1 text-sm text-muted">A digital twin of a battery pack. Two quick questions so we open the right page for you.</p>

        <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted">I am a…</h3>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {PERSONAS.map((p) => (
            <button key={p.id} onClick={() => { setP(p.id); if (p.id === 'judge') setGoal('evaluate') }} aria-pressed={persona === p.id}
              className={`rounded-lg border p-3 text-left ${persona === p.id ? 'border-accent bg-accent-soft ring-1 ring-accent' : 'border-line hover:bg-canvas'}`}>
              <div className="text-sm font-semibold">{p.label}</div>
              <div className="text-xs text-muted">{p.hint}</div>
            </button>
          ))}
        </div>

        <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted">I want to…</h3>
        <div className="mt-2 flex gap-2">
          {GOALS.map((g) => (
            <button key={g.id} onClick={() => setGoal(g.id)} aria-pressed={goal === g.id}
              className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium ${goal === g.id ? 'border-accent bg-accent-soft text-accent' : 'border-line hover:bg-canvas'}`}>
              {g.label}
            </button>
          ))}
        </div>

        <div className="mt-6 flex items-center justify-between">
          <button onClick={finish} className="text-xs text-muted underline">Skip, take me to the workbench</button>
          <button disabled={!persona || !goal} onClick={go} className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
            {persona === 'judge' ? 'Start the 3-minute flight' : 'Open my path →'}
          </button>
        </div>
      </div>
    </div>
  )
}


