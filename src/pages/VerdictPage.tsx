import QRCode from 'qrcode'
import { useEffect, useMemo, useState } from 'react'
import { Link, type LoaderFunctionArgs } from 'react-router'
import { Num } from '../components/Num'
import { EVIDENCE_META } from '../components/ui'
import { INITIAL_DESIGNS, RECOMMENDED_ID } from '../data/designs'
import { allPassUpTo } from '../engine/ageing'
import { computeRisks, nextStep, type Risk } from '../engine/risks'
import { trustSummary } from '../engine/trust'
import { applyVerdictLink, shareUrl } from '../features/verdict/shareLink'
import { useDesignStore } from '../store/designStore'
import { getEvaluation, useEvalContext, useEvaluation } from '../store/useEvaluation'

/** Runs before the page renders, so a shared link opens the exact design. */
export function loader({ params, request }: LoaderFunctionArgs) {
  applyVerdictLink(params.id ?? RECOMMENDED_ID, new URL(request.url).searchParams)
  return null
}

/** #12 Verdict boarding pass: one compact, mobile-first card to approve or share. */
export function VerdictPage() {
  const selectedId = useDesignStore((s) => s.selectedId)
  const designs = useDesignStore((s) => s.designs)
  return <BoardingPass designId={designs[selectedId] ? selectedId : RECOMMENDED_ID} />
}

function BoardingPass({ designId }: { designId: string }) {
  const ev = useEvaluation(designId)
  const ctx = useEvalContext()
  const designs = useDesignStore((s) => s.designs)
  const applicationId = useDesignStore((s) => s.applicationId)
  const cityId = useDesignStore((s) => s.cityId)
  const monthIndex = useDesignStore((s) => s.monthIndex)
  const base = getEvaluation(designs.baseline ?? INITIAL_DESIGNS[0], ev.ambientC, ctx)
  const trust = trustSummary(ev)
  const upTo = useMemo(() => allPassUpTo(ev.design, ctx), [ev.design, ctx])
  const risks = computeRisks(ev, trust, upTo)
  const link = shareUrl(ev.design, ev.ambientC, applicationId)
  const [qr, setQr] = useState('')
  const [copied, setCopied] = useState(false)
  const [today] = useState(() => new Date())

  useEffect(() => {
    QRCode.toString(link, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#13202e', light: '#ffffff' } }).then(setQr).catch(() => setQr(''))
  }, [link])

  const rows: { id: string; label: string; better: 'higher' | 'lower' }[] = [
    { id: 'elec.usableEnergy', label: 'Usable energy', better: 'higher' },
    { id: 'thermal.hotCellTemp', label: 'Hottest cell', better: 'lower' },
    { id: 'charge.turnaround', label: 'Swap turnaround', better: 'lower' },
    { id: 'mech.packMass', label: 'Pack mass', better: 'lower' },
    { id: 'cost.operatorMetric', label: ev.app.kind === 'vehicle' ? 'Cost per km' : 'Cost per kWh', better: 'lower' },
  ]
  const isBase = ev.design.id === 'baseline'
  const stampTone = ev.passCount === 8 ? 'border-pass text-pass' : ev.passCount >= 6 ? 'border-marginal text-marginal' : 'border-fail text-fail'
  const place = cityId ? `${cityId[0].toUpperCase()}${cityId.slice(1)}${monthIndex !== null ? `, ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][monthIndex]}` : ''}` : `${ev.ambientC} °C`

  return (
    <div className="mx-auto max-w-md">
      <article className="print-area overflow-hidden rounded-2xl border border-line bg-panel shadow-lg" data-testid="boarding-pass">
        <header className="flex items-center justify-between bg-ink px-5 py-3 text-white">
          <span className="text-xs font-semibold uppercase tracking-[0.12em]">PackTwin · Verdict</span>
          <span className="text-[11px] opacity-80">{today.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
        </header>

        <section className="relative px-5 pt-4">
          <div className="text-[11px] uppercase tracking-wide text-muted">{ev.app.name} · {place}</div>
          <h1 className="mt-1 text-2xl font-semibold leading-tight">{ev.design.name}</h1>
          <p className="mt-0.5 pr-24 text-xs text-muted">{ev.design.description}</p>
          <div className={`absolute right-5 top-4 grid h-20 w-20 rotate-[-8deg] place-items-center rounded-full border-[3px] ${stampTone}`} aria-label={`${ev.passCount} of 8 requirements pass`}>
            <div className="text-center leading-none">
              <div className="tnum text-2xl font-bold">{ev.passCount}/8</div>
              <div className="mt-0.5 text-[9px] font-bold uppercase tracking-wider">{ev.passCount === 8 ? 'approved' : 'pass'}</div>
            </div>
          </div>
        </section>

        <section className="mt-4 border-t border-dashed border-line px-5 py-3">
          <h2 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">Key numbers{isBase ? '' : ' vs baseline'}</h2>
          <dl className="space-y-1.5">
            {rows.map((r) => {
              const v = ev.values[r.id]
              const b = base.values[r.id].value
              const delta = v.value - b
              const good = r.better === 'higher' ? delta > 0 : delta < 0
              return (
                <div key={r.id} className="flex items-baseline justify-between gap-2 text-sm">
                  <dt className="text-muted">{r.label}</dt>
                  <dd className="flex items-baseline gap-2">
                    <Num v={v} designId={ev.design.id} className="font-semibold" />
                    {!isBase && Math.abs(delta) > 1e-6 && (
                      <span className={`tnum text-[11px] font-medium ${good ? 'text-pass' : 'text-fail'}`}>
                        {delta > 0 ? '▲' : '▼'} {Math.abs(delta) >= 10 ? Math.abs(delta).toFixed(0) : Math.abs(delta).toFixed(1)}
                      </span>
                    )}
                  </dd>
                </div>
              )
            })}
          </dl>
        </section>

        <section className="border-t border-dashed border-line px-5 py-3">
          <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted">Top 3 risks</h2>
          <div className="flex gap-4">
            <RiskGrid risks={risks} />
            <ol className="min-w-0 flex-1 space-y-1.5 text-xs">
              {risks.map((r, i) => (
                <li key={r.id}>
                  <span className="mr-1 inline-grid h-4 w-4 place-items-center rounded-full bg-ink text-[10px] font-bold text-white">{i + 1}</span>
                  <span className="font-semibold">{r.title}</span>
                  <div className="ml-5 text-muted">{r.detail}</div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="grid grid-cols-[1fr_auto] gap-4 border-t border-dashed border-line px-5 py-3">
          <div className="space-y-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">Evidence</div>
              <div className="mt-1 flex h-2 w-full overflow-hidden rounded-full bg-canvas ring-1 ring-line">
                <div style={{ width: `${trust.measuredPct}%`, background: EVIDENCE_META.measured.color }} />
                <div style={{ width: `${trust.datasheetPct}%`, background: 'color-mix(in oklab, var(--color-ev-datasheet) 45%, transparent)' }} />
              </div>
              <div className="mt-0.5 text-[11px] text-muted">{trust.measuredPct.toFixed(0)} % measured · {trust.datasheetPct.toFixed(0)} % datasheet · {trust.assumedPct.toFixed(0)} % assumed</div>
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">Next step</div>
              <p className="text-xs">{nextStep(ev, trust)}</p>
            </div>
          </div>
          <div className="h-[96px] w-[96px]" aria-label="QR code linking to this verdict" dangerouslySetInnerHTML={{ __html: qr }} />
        </section>
      </article>

      <div className="no-print mt-4 flex flex-wrap justify-center gap-2">
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link)
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            } catch {
              window.prompt('Copy this link', link)
            }
          }}
          className="rounded-md border border-line bg-panel px-3 py-2 text-xs font-medium hover:bg-canvas"
        >
          {copied ? 'Link copied ✓' : 'Copy link'}
        </button>
        <button onClick={() => window.print()} className="rounded-md border border-line bg-panel px-3 py-2 text-xs font-medium hover:bg-canvas">Save as PDF</button>
        <Link to={`/workbench?d=${encodeURIComponent(ev.design.id)}`} className="rounded-md bg-accent px-3 py-2 text-xs font-medium text-white">Open in workbench</Link>
      </div>
    </div>
  )
}

function RiskGrid({ risks }: { risks: Risk[] }) {
  const cell = 22
  return (
    <svg width={cell * 3 + 16} height={cell * 3 + 16} viewBox={`0 0 ${cell * 3 + 16} ${cell * 3 + 16}`} aria-label="Likelihood by impact grid" className="shrink-0">
      {[0, 1, 2].map((r) =>
        [0, 1, 2].map((c) => {
          const score = (3 - r) * (c + 1)
          const fill = score >= 6 ? 'var(--color-fail-soft)' : score >= 3 ? 'var(--color-marginal-soft)' : 'var(--color-pass-soft)'
          return <rect key={`${r}${c}`} x={14 + c * cell} y={r * cell} width={cell - 2} height={cell - 2} rx={3} fill={fill} />
        }),
      )}
      {risks.map((rk, i) => {
        const x = 14 + (rk.impact - 1) * cell + (cell - 2) / 2 + (i % 2 ? 4 : -3)
        const y = (3 - rk.likelihood) * cell + (cell - 2) / 2 + (i === 2 ? 4 : -2)
        return (
          <g key={rk.id}>
            <circle cx={x} cy={y} r={6.5} fill="#13202e" />
            <text x={x} y={y + 3.5} fontSize={9} fontWeight={700} textAnchor="middle" fill="#fff">{i + 1}</text>
          </g>
        )
      })}
      <text x={4} y={cell * 1.5} fontSize={8} fill="var(--color-muted)" transform={`rotate(-90 4 ${cell * 1.5})`} textAnchor="middle">likelihood</text>
      <text x={14 + cell * 1.5} y={cell * 3 + 12} fontSize={8} fill="var(--color-muted)" textAnchor="middle">impact →</text>
    </svg>
  )
}
