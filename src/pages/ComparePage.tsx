import { useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import { Num } from '../components/Num'
import { Panel, STATUS_META } from '../components/ui'
import { RECOMMENDED_ID } from '../data/designs'
import { REQUIREMENTS } from '../data/requirements'
import type { Evaluation } from '../engine/types'
import { CompareGauges } from '../features/compare/CompareGauges'
import { designColor } from '../features/compare/designColors'
import { AMBIENT_MAX, SWEEP_MIN, useDesignStore } from '../store/designStore'
import { getEvaluation, useEvalContext } from '../store/useEvaluation'

interface Row {
  key: string
  label: string
  short: string
  reqId?: string
  valueId: string
  /** higher is better? */
  higherBetter: boolean
}

const ROWS: Row[] = [
  ...REQUIREMENTS.map((r) => ({ key: r.id, reqId: r.id, label: `${r.id} ${r.title}`, short: `${r.id} ${r.short}`, valueId: r.valueId, higherBetter: r.comparator === '>=' })),
  { key: 'rpk', label: 'Operator cost (₹ per km or kWh)', short: 'Operator cost', valueId: 'cost.operatorMetric', higherBetter: false },
  { key: 'cost', label: 'Pack cost', short: 'Pack cost', valueId: 'cost.pack', higherBetter: false },
]

/**
 * E4 Compare: the chosen design (Option B by default) on eight speedometer dials, with the other designs as
 * coloured markers on the same dials, a side table with the other designs' numbers, and a 25–50 °C ambient sweep.
 */
export function ComparePage() {
  const order = useDesignStore((s) => s.order)
  const designs = useDesignStore((s) => s.designs)
  const ambientC = useDesignStore((s) => s.ambientC)
  const [hovered, setHovered] = useState<string | null>(null)
  const [dialId, setDialId] = useState<string>(RECOMMENDED_ID)
  const ctx = useEvalContext()

  const evs = useMemo(() => order.map((id) => getEvaluation(designs[id], ambientC, ctx)), [order, designs, ambientC, ctx])
  const winners = useMemo(() => Object.fromEntries(ROWS.map((row) => [row.key, winnerOf(evs, row)])), [evs])
  const main = evs.find((e) => e.design.id === dialId) ?? evs.find((e) => e.design.id === RECOMMENDED_ID) ?? evs[evs.length - 1]
  const others = evs.filter((e) => e !== main)

  const sweep = useMemo(() => {
    const rows: Record<string, number>[] = []
    for (let amb = SWEEP_MIN; amb <= AMBIENT_MAX; amb++) {
      const row: Record<string, number> = { amb }
      order.forEach((id) => {
        const ev = getEvaluation(designs[id], amb, ctx)
        row[id] = Number(ev.values['thermal.hotCellTemp'].value.toFixed(1))
        row[`${id}__pass`] = ev.passCount
      })
      rows.push(row)
    }
    return rows
  }, [order, designs, ctx])

  return (
    <div className="space-y-5">
      <Panel
        title={`Side by side at ${ambientC} °C`}
        right={
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted">Dials show</span>
            <div className="flex overflow-hidden rounded-md ring-1 ring-line">
              {evs.map((ev, i) => (
                <button
                  key={ev.design.id}
                  onClick={() => setDialId(ev.design.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 ${main?.design.id === ev.design.id ? 'bg-ink text-white' : 'bg-panel hover:bg-canvas'}`}
                >
                  <span className="inline-block h-2 w-2 rounded-full" style={{ background: designColor(ev.design.id, i) }} />
                  {ev.design.name}
                </button>
              ))}
            </div>
          </div>
        }
      >
        {main && (
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
            {/* speedometers for the main design */}
            <div>
              <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <span className="font-semibold" style={{ color: designColor(main.design.id, order.indexOf(main.design.id)) }}>
                  {main.design.name} · {main.passCount}/8 pass
                </span>
                <span className="flex items-center gap-1.5 text-muted"><span className="inline-block h-0.5 w-5 rounded bg-[#e0362c]" /> {main.design.name} needle</span>
                {others.map((o) => (
                  <span key={o.design.id} className="flex items-center gap-1" style={{ color: designColor(o.design.id, order.indexOf(o.design.id)) }}>▲ {o.design.name}</span>
                ))}
                <span className="flex items-center gap-1.5 text-muted"><span className="inline-block h-3 w-0.5 bg-ink" /> target</span>
              </div>
              <CompareGauges main={main} others={others} order={order} />
            </div>

            {/* side table: the other designs */}
            <aside className="rounded-lg border border-line bg-canvas/50 p-3">
              <div className="mb-2 flex items-baseline justify-between">
                <div className="text-sm font-semibold">{others.map((o) => o.design.name).join(' vs ')}</div>
                <span className="text-[11px] text-muted">best of all 3 highlighted</span>
              </div>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-muted">
                    <th className="py-1.5 pr-2 font-medium">Metric</th>
                    {others.map((ev) => (
                      <th key={ev.design.id} className="py-1.5 pl-2 text-right font-medium">
                        <span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: designColor(ev.design.id, order.indexOf(ev.design.id)) }} />
                        <span className="text-ink">{ev.design.name}</span>
                        <div className="tnum text-[11px]">{ev.passCount}/8 pass</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ROWS.map((row) => (
                    <tr
                      key={row.key}
                      onMouseEnter={() => setHovered(row.reqId ?? null)}
                      onMouseLeave={() => setHovered(null)}
                      className={`border-b border-line/70 last:border-0 ${hovered && hovered === row.reqId ? 'bg-accent-soft' : ''}`}
                      title={row.label}
                    >
                      <td className="py-1.5 pr-2">{row.short}</td>
                      {others.map((ev) => {
                        const req = row.reqId ? ev.requirements.find((r) => r.def.id === row.reqId) : undefined
                        const isWinner = winners[row.key] === ev.design.id
                        return (
                          <td key={ev.design.id} className="py-1.5 pl-2 text-right">
                            <span className={`inline-flex items-center gap-1 rounded px-1 py-0.5 ${isWinner ? 'bg-accent-soft ring-1 ring-accent/30' : ''}`}>
                              <Num v={ev.values[row.valueId]} designId={ev.design.id} requirementId={row.reqId} />
                              {req && <span className={`font-bold ${STATUS_META[req.status].text}`} aria-label={STATUS_META[req.status].label}>{STATUS_META[req.status].icon}</span>}
                            </span>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-3 border-t border-line pt-2 text-xs">
                <div className="mb-1 font-medium" style={{ color: designColor(main.design.id, order.indexOf(main.design.id)) }}>{main.design.name} money</div>
                <div className="flex justify-between">
                  <span className="text-muted">Operator cost</span>
                  <span className={`rounded px-1 ${winners.rpk === main.design.id ? 'bg-accent-soft ring-1 ring-accent/30' : ''}`}><Num v={main.values['cost.operatorMetric']} designId={main.design.id} /></span>
                </div>
                <div className="mt-1 flex justify-between">
                  <span className="text-muted">Pack cost</span>
                  <span className={`rounded px-1 ${winners.cost === main.design.id ? 'bg-accent-soft ring-1 ring-accent/30' : ''}`}><Num v={main.values['cost.pack']} designId={main.design.id} /></span>
                </div>
              </div>
            </aside>
          </div>
        )}
        <p className="mt-4 text-sm">{summarise(evs)}</p>
      </Panel>

      <Panel title="Ambient sweep, 25–50 °C">
        <div className="grid gap-5 lg:grid-cols-2">
          <div>
            <LineChart responsive style={{ width: '100%', height: 220 }} data={sweep} margin={{ top: 5, right: 10, bottom: 0, left: -15 }}>
              <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" />
              <XAxis dataKey="amb" tick={{ fontSize: 11 }} unit="°" />
              <YAxis tick={{ fontSize: 11 }} unit="°" domain={['auto', 'auto']} />
              <Tooltip formatter={(v) => `${v} °C`} labelFormatter={(l) => `Ambient ${l} °C`} contentStyle={{ fontSize: 12 }} />
              <ReferenceLine y={55} stroke="var(--color-fail)" strokeDasharray="4 4" label={{ value: 'R4 limit 55 °C', fontSize: 10, fill: 'var(--color-fail)', position: 'insideTopLeft' }} />
              <ReferenceLine x={ambientC} stroke="var(--color-muted)" />
              {evs.map((ev, i) => (
                <Line key={ev.design.id} type="monotone" dataKey={ev.design.id} name={ev.design.name} stroke={designColor(ev.design.id, i)} dot={false} strokeWidth={2} isAnimationActive={false} />
              ))}
            </LineChart>
            <div className="mt-1 text-[11px] text-muted">Hottest cell temperature at the end of a ride</div>
          </div>
          <div>
            <LineChart responsive style={{ width: '100%', height: 220 }} data={sweep} margin={{ top: 10, right: 10, bottom: 0, left: -15 }}>
              <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" />
              <XAxis dataKey="amb" tick={{ fontSize: 11 }} unit="°" />
              <YAxis tick={{ fontSize: 11 }} domain={[0, 8]} ticks={[0, 2, 4, 6, 8]} />
              <Tooltip labelFormatter={(l) => `Ambient ${l} °C`} contentStyle={{ fontSize: 12 }} />
              <ReferenceLine x={ambientC} stroke="var(--color-muted)" />
              {evs.map((ev, i) => (
                <Line key={ev.design.id} type="stepAfter" dataKey={`${ev.design.id}__pass`} name={ev.design.name} stroke={designColor(ev.design.id, i)} dot={false} strokeWidth={2} isAnimationActive={false} />
              ))}
            </LineChart>
            <div className="mt-1 text-[11px] text-muted">Requirements passing (out of 8)</div>
          </div>
        </div>
        <p className="mt-2 text-sm">{sweepSentence(evs, sweep)}</p>
      </Panel>
    </div>
  )
}

function winnerOf(evs: Evaluation[], row: Row): string | undefined {
  let best: Evaluation | undefined
  for (const ev of evs) {
    const v = ev.values[row.valueId]?.value
    if (v === undefined || !Number.isFinite(v)) continue
    if (!best) best = ev
    else {
      const b = best.values[row.valueId].value
      if (row.higherBetter ? v > b : v < b) best = ev
    }
  }
  return best?.design.id
}

function bestBy(evs: Evaluation[], id: string, higherBetter = false): Evaluation {
  return evs.reduce((a, b) => ((higherBetter ? b.values[id].value > a.values[id].value : b.values[id].value < a.values[id].value) ? b : a))
}

/** E4 polish: one sentence under the table saying what it means. */
function summarise(evs: Evaluation[]): string {
  if (evs.length < 2) return ''
  const maxPass = Math.max(...evs.map((e) => e.passCount))
  const tops = evs.filter((e) => e.passCount === maxPass).map((e) => e.design.name)
  const fastest = bestBy(evs, 'charge.turnaround')
  const lightest = bestBy(evs, 'mech.packMass')
  const cheapest = bestBy(evs, 'cost.operatorMetric')
  const worst = [...evs].sort((a, b) => a.passCount - b.passCount)[0]
  const parts = [`${joinNames(tops)} ${tops.length > 1 ? 'pass' : 'passes'} ${maxPass}/8.`]
  parts.push(`${fastest.design.name} turns around fastest, ${lightest.design.name} is lightest, and ${cheapest.design.name} costs least per km.`)
  if (worst.passCount < 8) {
    const failing = worst.requirements.filter((r) => r.status === 'fail').map((r) => r.def.id)
    parts.push(`${worst.design.name} fails ${failing.join(', ')}.`)
  }
  return parts.join(' ')
}

function sweepSentence(evs: Evaluation[], sweep: Record<string, number>[]): string {
  return evs
    .map((ev) => {
      const id = ev.design.id
      const allPass = sweep.filter((r) => r[`${id}__pass`] === 8).map((r) => r.amb)
      if (!allPass.length) return `${ev.design.name} never passes all 8 in this range.`
      return `${ev.design.name} passes all 8 up to ${Math.max(...allPass)} °C.`
    })
    .join(' ')
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

