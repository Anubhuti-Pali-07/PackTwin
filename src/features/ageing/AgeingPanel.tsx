import { useMemo, useState } from 'react'
import { Num } from '../../components/Num'
import { STATUS_META } from '../../components/ui'
import { ageingTombstones } from '../../engine/ageing'
import { fmt } from '../../engine/traced'
import { useDesignStore } from '../../store/designStore'
import { useEvalContext, useEvaluation } from '../../store/useEvaluation'
import { designColor } from '../compare/designColors'
import { PackView } from '../pack/PackView'

const MAX_YEARS = 5

/** #6 Ageing Time Machine: year slider, fading capacity, warmer heat map, tombstones on a timeline. */
export function AgeingPanel() {
  const order = useDesignStore((s) => s.order)
  const designs = useDesignStore((s) => s.designs)
  const selectedId = useDesignStore((s) => s.selectedId)
  const [year, setYear] = useState(0)
  const [otherId, setOtherId] = useState<string>(() => (selectedId === 'baseline' ? 'B' : 'baseline'))
  const ids = [selectedId, ...(otherId && otherId !== selectedId && designs[otherId] ? [otherId] : [])]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm">
          <span className="font-medium">Year in service</span>
          <input type="range" min={0} max={MAX_YEARS} step={0.1} value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-56 accent-[var(--color-accent)]" aria-label="Year in service" />
          <span className="tnum w-16 font-semibold">{year.toFixed(1)} yr</span>
        </label>
        <label className="flex items-center gap-2 text-xs">
          <span className="text-muted">Compare with</span>
          <select value={otherId} onChange={(e) => setOtherId(e.target.value)} className="h-7 rounded border border-line bg-panel px-1.5">
            <option value="">(none)</option>
            {order.filter((id) => id !== selectedId).map((id) => <option key={id} value={id}>{designs[id].name}</option>)}
          </select>
        </label>
      </div>

      <Timeline ids={ids} year={year} />

      <div className={`grid gap-5 ${ids.length > 1 ? 'xl:grid-cols-2' : ''}`}>
        {ids.map((id) => <AgedDesign key={id} designId={id} year={year} />)}
      </div>
    </div>
  )
}

function Timeline({ ids, year }: { ids: string[]; year: number }) {
  const designs = useDesignStore((s) => s.designs)
  const order = useDesignStore((s) => s.order)
  const ambientC = useDesignStore((s) => s.ambientC)
  const ctx = useEvalContext()
  const stones = useMemo(() => ids.map((id) => ({ id, stones: ageingTombstones(designs[id], ambientC, ctx, MAX_YEARS) })), [ids, designs, ambientC, ctx])
  const x = (y: number) => `calc(${(y / MAX_YEARS) * 100}% * 0.96 + 2%)`
  return (
    <div className="rounded-lg border border-line p-3">
      {stones.map(({ id, stones: list }) => {
        // group requirements that die in the same year into one tombstone
        const groups = new Map<number, string[]>()
        for (const t of list) groups.set(t.year, [...(groups.get(t.year) ?? []), t.requirementId])
        const entries = [...groups.entries()].sort((p, q) => p[0] - q[0])
        return (
          <div key={id} className="mb-3 grid grid-cols-[96px_minmax(0,1fr)] items-center gap-2 last:mb-0">
            <div className="text-[11px] font-semibold" style={{ color: designColor(id, order.indexOf(id)) }}>{designs[id].name}</div>
            <div className="relative h-12">
              <div className="absolute inset-x-0 top-1/2 h-0.5 bg-line" />
              {entries.length === 0 && <div className="absolute right-0 top-3 text-[11px] text-pass">✓ survives 5 years</div>}
              {entries.map(([yr, ids], i) => (
                <div key={yr} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: x(yr), top: i % 2 ? 26 : 2 }} title={`${ids.join(', ')} first fail${ids.length > 1 ? '' : 's'} at year ${yr}`}>
                  <div className={`rounded px-1 text-[10px] font-semibold ${yr <= year ? 'bg-fail text-white' : 'bg-fail-soft text-fail'}`}>{ids.join(' ')} † {yr === 0 ? 'day 1' : `yr ${yr}`}</div>
                </div>
              ))}
            </div>
          </div>
        )
      })}
      <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-2">
        <span className="text-[10px] text-muted">years</span>
        <div className="relative mt-1 h-4 text-[10px] text-muted">
          {Array.from({ length: MAX_YEARS + 1 }, (_, i) => <span key={i} className="absolute -translate-x-1/2" style={{ left: x(i) }}>{i}</span>)}
          <span className="absolute -top-2 h-3 border-l-2 border-accent" style={{ left: x(year) }} title={`Year ${year}`} />
        </div>
      </div>
    </div>
  )
}

function AgedDesign({ designId, year }: { designId: string; year: number }) {
  const ev = useEvaluation(designId, { ageYears: year })
  const lens = useDesignStore((s) => s.lens)
  const v = ev.values
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs">
        <span className="text-sm font-semibold">{ev.design.name}</span>
        <span>Capacity <Num v={v['age.retention']} designId={designId} ageYears={year} format={(n) => `${fmt(n * 100)} %`} showUnit={false} /></span>
        <span>Resistance <Num v={v['age.rGrowth']} designId={designId} ageYears={year} format={(n) => `×${n.toFixed(2)}`} showUnit={false} /></span>
        <span>Usable <Num v={v['elec.usableEnergy']} designId={designId} ageYears={year} /></span>
        <span>Hottest <Num v={v['thermal.hotCellTemp']} designId={designId} ageYears={year} /></span>
      </div>
      <div className="flex flex-wrap gap-1">
        {ev.requirements.map((r) => {
          const m = STATUS_META[r.status]
          return <span key={r.def.id} className={`rounded border px-1.5 py-0.5 text-[11px] font-medium ${m.bg} ${m.border} ${m.text}`}>{m.icon} {r.def.id}</span>
        })}
      </div>
      <PackView ev={ev} lens={lens === 'mechanical' || lens === 'cost' ? 'thermal' : lens} dim={Math.max(0, (v['age.retention'].value - 0.6) / 0.4)} maxWidth={620} />
    </div>
  )
}
