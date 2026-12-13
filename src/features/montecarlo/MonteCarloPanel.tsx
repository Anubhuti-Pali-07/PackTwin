import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import { getAssumption } from '../../data/assumptions'
import { fmt } from '../../engine/traced'
import { useEvaluation } from '../../store/useEvaluation'
import { useMonteCarlo } from './useMonteCarlo'

/** E5 Cell-variation Monte Carlo: 5,000 packs, spread slider, histogram with p95, and the effect of P. */
export function MonteCarloPanel() {
  const ev = useEvaluation()
  const [spread, setSpread] = useState(getAssumption('A36').value)
  const v = (id: string) => ev.values[id].value
  const r1 = ev.requirements.find((r) => r.def.id === 'R1')!
  const { data, running } = useMonteCarlo({
    series: ev.design.series,
    parallel: ev.design.parallel,
    cellAh: v('cell.capacity'),
    cellV: v('cell.nominalV'),
    dod: v('elec.dod'),
    spreadPct: spread,
    samples: 5000,
    seed: 42,
  })

  const s = data?.summary
  const passesAtP95 = s ? s.p95 >= r1.def.target : false
  const headline = s
    ? `${ev.design.name} loses ~${fmt(s.lossP95)} Wh at p95; ${passesAtP95 ? 'still passes' : 'fails'} R1 at p95 (${fmt(s.p95)} Wh ${passesAtP95 ? '≥' : '<'} ${r1.def.target} Wh).`
    : 'Running 5,000 packs…'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-xs">
          <span className="font-medium">Cell capacity spread (1σ)</span>
          <input type="range" min={0} max={5} step={0.25} value={spread} onChange={(e) => setSpread(Number(e.target.value))} className="w-40 accent-[var(--color-accent)]" />
          <span className="tnum w-12 font-semibold">{spread.toFixed(2)} %</span>
        </label>
        <span className="text-xs text-muted">
          5,000 packs · {ev.design.series}S{ev.design.parallel}P · {running ? 'running…' : data ? `ran in ${data.ms.toFixed(0)} ms in a background worker` : ''}
        </span>
      </div>

      <p className={`text-base font-semibold ${s ? (passesAtP95 ? 'text-pass' : 'text-fail') : 'text-muted'}`} data-testid="mc-headline">{headline}</p>

      <div className="grid gap-5 xl:grid-cols-2">
        <div>
          <BarChart responsive style={{ width: '100%', height: 240 }} data={data?.bins.map((b) => ({ x: Number(b.mid.toFixed(1)), count: b.count })) ?? []} margin={{ top: 10, right: 10, left: -10, bottom: 0 }} barCategoryGap={1}>
            <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="x" type="number" domain={['dataMin', 'dataMax']} tick={{ fontSize: 11 }} unit=" Wh" />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip formatter={(c) => [`${c} packs`, 'Count']} labelFormatter={(l) => `≈ ${l} Wh usable`} contentStyle={{ fontSize: 12 }} />
            <Bar dataKey="count" fill="var(--color-accent)" isAnimationActive={false} />
            {s && <ReferenceLine x={s.p95} stroke="var(--color-marginal)" strokeWidth={2} label={{ value: `p95 ${fmt(s.p95)}`, fontSize: 10, fill: 'var(--color-marginal)', position: 'top' }} />}
            {s && <ReferenceLine x={s.ideal} stroke="var(--color-muted)" strokeDasharray="4 3" label={{ value: 'no spread', fontSize: 10, fill: 'var(--color-muted)', position: 'insideTopRight' }} />}
            <ReferenceLine x={r1.def.target} stroke="var(--color-fail)" strokeDasharray="4 3" label={{ value: `R1 ${r1.def.target}`, fontSize: 10, fill: 'var(--color-fail)', position: 'insideTopLeft' }} />
          </BarChart>
          <p className="text-xs text-muted">Usable energy of 5,000 simulated packs. 95 % of packs deliver at least the p95 line.</p>
        </div>
        <div>
          <LineChart responsive style={{ width: '100%', height: 240 }} data={data?.sweep ?? []} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
            <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" />
            <XAxis dataKey="parallel" tick={{ fontSize: 11 }} label={{ value: 'cells in parallel (P)', fontSize: 11, position: 'insideBottom', offset: -2 }} />
            <YAxis tick={{ fontSize: 11 }} unit=" %" />
            <Tooltip formatter={(x) => [`${Number(x).toFixed(2)} %`, 'p95 energy loss']} labelFormatter={(l) => `P = ${l}`} contentStyle={{ fontSize: 12 }} />
            <ReferenceLine x={ev.design.parallel} stroke="var(--color-accent)" label={{ value: 'this design', fontSize: 10, fill: 'var(--color-accent)', position: 'top' }} />
            <Line dataKey="lossPct" stroke="var(--color-ink)" strokeWidth={2} dot={{ r: 2.5 }} isAnimationActive={false} />
          </LineChart>
          <p className="text-xs text-muted">More cells in parallel average out the spread, so less energy is lost to the weakest group.</p>
        </div>
      </div>
      <p className="text-xs text-muted">Spread assumption A36 ({getAssumption('A36').value} %): {getAssumption('A36').upgrade}. Binning cells (sorting by capacity) shrinks the spread.</p>
    </div>
  )
}
