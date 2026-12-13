import { useEffect, useLayoutEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useTourStore } from './tourStore'

const STEPS: { selector: string; title: string; text: string; path?: string }[] = [
  { selector: '[data-tour="scorecard"]', title: 'Am I passing?', text: 'R1–R8 for the selected design, always at the top. Click one to see how it was worked out.', path: '/workbench' },
  { selector: '[data-tour="designs"]', title: 'Three designs', text: 'Baseline, Option A and the recommended Option B (★). Variants you create appear here too.' },
  { selector: '[data-tour="ambient"]', title: 'Where it runs', text: 'Drag the ambient temperature, or pick a city and month on the Setup page.' },
  { selector: '.num', title: 'Every number has a receipt', text: 'Click any underlined number. Dashed underline = rests on an assumption; solid = measured.' },
  { selector: '[data-tour="ripple"]', title: 'Why did that turn red?', text: 'After any change, the Impact Ripple traces the chain from your input to the requirement it moved.' },
  { selector: '[data-tour="trust"]', title: 'How sure are we?', text: 'The share of inputs that is measured. It only rises when real bench data is uploaded.' },
  { selector: '[data-tour="nav"]', title: 'More views', text: 'Diagnose (mission simulation, contracts, spread, ageing, X-ray), Compare, Evidence and the Verdict.' },
  { selector: '[data-tour="judge"]', title: 'In a hurry?', text: 'Judge Mode runs a 3-minute guided flight through all seven criteria.' },
]

export function Tour() {
  const { open, step, go, close } = useTourStore()
  const navigate = useNavigate()
  const location = useLocation()
  const [rect, setRect] = useState<DOMRect | null>(null)
  const s = STEPS[step]

  useEffect(() => {
    if (open && s.path && location.pathname !== s.path) navigate(s.path)
  }, [open, s, location.pathname, navigate])

  useLayoutEffect(() => {
    if (!open) return
    const find = () => {
      const el = document.querySelector(s.selector)
      if (el) {
        el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior })
        setRect(el.getBoundingClientRect())
      } else setRect(null)
    }
    const t = window.setTimeout(find, 120)
    window.addEventListener('resize', find)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('resize', find)
    }
  }, [open, s, location.pathname])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, close])

  if (!open) return null
  const pad = 6
  const box = rect ? { left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 } : null
  const popTop = box ? Math.min(window.innerHeight - 190, box.top + box.height + 10) : window.innerHeight / 2 - 80
  const popLeft = box ? Math.max(12, Math.min(window.innerWidth - 332, box.left)) : window.innerWidth / 2 - 160

  return (
    <div className="fixed inset-0 z-[65]" role="dialog" aria-label="Guided tour">
      {box ? (
        <div className="pointer-events-none fixed rounded-lg ring-2 ring-accent" style={{ ...box, boxShadow: '0 0 0 9999px rgba(19,32,46,0.45)' }} />
      ) : (
        <div className="fixed inset-0 bg-ink/45" />
      )}
      <div className="fixed w-[320px] rounded-xl bg-panel p-4 shadow-2xl" style={{ top: popTop, left: popLeft }}>
        <div className="text-[11px] text-muted">Step {step + 1} of {STEPS.length}</div>
        <h3 className="mt-0.5 text-sm font-semibold">{s.title}</h3>
        <p className="mt-1 text-sm">{s.text}</p>
        <div className="mt-3 flex items-center justify-between">
          <button onClick={close} className="text-xs text-muted underline">Close</button>
          <div className="flex gap-1.5">
            <button disabled={step === 0} onClick={() => go(step - 1)} className="rounded border border-line px-2.5 py-1 text-xs disabled:opacity-40">Back</button>
            {step < STEPS.length - 1 ? (
              <button onClick={() => go(step + 1)} className="rounded bg-accent px-2.5 py-1 text-xs font-medium text-white">Next</button>
            ) : (
              <button onClick={close} className="rounded bg-accent px-2.5 py-1 text-xs font-medium text-white">Done</button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

