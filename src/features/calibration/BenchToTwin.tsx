import { useEffect, useMemo, useRef, useState } from 'react'
import { CartesianGrid, Legend, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts'
import { STATUS_META } from '../../components/ui'
import { getAssumption } from '../../data/assumptions'
import { getCell, listCells } from '../../data/cells'
import { BenchCsvError, fitBench, parseBenchCsv, toCalibration, type FitResult } from '../../engine/calibration'
import { evaluate } from '../../engine/evaluate'
import { fmt } from '../../engine/traced'
import type { Calibration, Status } from '../../engine/types'
import { effectiveApp, useDesignStore } from '../../store/designStore'
import { useEvaluation } from '../../store/useEvaluation'

/**
 * #5 Bench-to-Twin: upload the single-cell bench CSV, watch the model snap onto the measurement,
 * press Calibrate, and the measured h, R and c_p flow into every design. Without data it shows "Planned".
 */
export function BenchToTwin() {
  const ev = useEvaluation()
  const calibration = useDesignStore((s) => s.calibration)
  const setCalibration = useDesignStore((s) => s.setCalibration)
  const [cellId, setCellId] = useState(ev.design.cellId)
  const [fileName, setFileName] = useState<string | null>(null)
  const [fit, setFit] = useState<FitResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [snap, setSnap] = useState(0) // 0 = model before, 1 = fitted
  const [flip, setFlip] = useState<{ before: Calibration | null; after: Calibration } | null>(null)
  const [over, setOver] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const cell = getCell(cellId)

  const onFile = async (f: File) => {
    setError(null)
    setFlip(null)
    try {
      const rows = parseBenchCsv(await f.text())
      setFit(fitBench(rows, cell))
      setFileName(f.name)
      setSnap(0)
    } catch (e) {
      setFit(null)
      setError(e instanceof BenchCsvError ? e.message : 'Could not read that file.')
    }
  }

  // Animate the model curve onto the measured curve ("twin snaps to reality").
  useEffect(() => {
    if (!fit) return
    let raf = 0
    const start = performance.now() + 400
    const step = (now: number) => {
      const k = Math.max(0, Math.min(1, (now - start) / 1400))
      setSnap(1 - (1 - k) ** 3)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [fit])

  const chart = useMemo(() => {
    if (!fit) return planned(cell)
    return fit.measured.map((m, i) => ({
      t: Number((m.t / 60).toFixed(2)),
      measured: Number(m.T.toFixed(2)),
      model: Number((fit.modelBefore[i].T + (fit.modelAfter[i].T - fit.modelBefore[i].T) * snap).toFixed(2)),
    }))
  }, [fit, snap, cell])
  const liveError = fit ? fit.errorBeforePct + (fit.errorAfterPct - fit.errorBeforePct) * snap : null

  const calibrate = () => {
    if (!fit || !fileName) return
    const cal = toCalibration(fit, cell, fileName)
    setFlip({ before: calibration, after: cal })
    setCalibration(cal)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <label className="flex items-center gap-2">
          <span className="font-medium">Cell on the bench</span>
          <select value={cellId} onChange={(e) => { setCellId(e.target.value); setFit(null) }} className="h-7 rounded border border-line bg-panel px-1.5">
            {listCells().map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        {calibration && (
          <span className="rounded bg-pass-soft px-2 py-1 font-medium text-pass">
            ✓ Calibrated with {calibration.source}
            <button onClick={() => { setCalibration(null); setFlip(null) }} className="ml-2 underline">remove</button>
          </span>
        )}
      </div>

      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f) void onFile(f) }}
        className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-dashed px-4 py-3 ${over ? 'border-accent bg-accent-soft' : 'border-line'}`}
      >
        <div className="text-sm">
          <span className="font-semibold">Drop the bench CSV here</span>
          <span className="ml-2 text-xs text-muted">columns: time_s, current_A, voltage_V, temp_C · a short rest at 0 A, then a constant-current run</span>
        </div>
        <button onClick={() => fileRef.current?.click()} className="rounded-md border border-line px-3 py-1.5 text-xs font-medium hover:bg-canvas">Choose file…</button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = '' }} />
      </div>
      {error && <p className="text-sm text-fail" role="alert">✗ {error}</p>}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div>
          <LineChart responsive style={{ width: '100%', height: 260 }} data={chart} margin={{ top: 8, right: 10, left: -14, bottom: 0 }}>
            <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" />
            <XAxis dataKey="t" type="number" domain={[0, 'dataMax']} tick={{ fontSize: 11 }} unit=" min" />
            <YAxis tick={{ fontSize: 11 }} unit="°" domain={['auto', 'auto']} />
            <Tooltip contentStyle={{ fontSize: 12 }} labelFormatter={(l) => `t = ${l} min`} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {fit && <Line dataKey="measured" name="Measured (bench)" stroke="var(--color-ev-measured)" strokeWidth={2.5} dot={false} isAnimationActive={false} />}
            <Line dataKey="model" name={fit ? 'Model' : 'Model prediction (planned test)'} stroke="var(--color-accent)" strokeWidth={2} strokeDasharray={fit ? undefined : '6 4'} dot={false} isAnimationActive={false} />
          </LineChart>
          {!fit && !calibration && (
            <p className="mt-1 rounded bg-canvas px-3 py-2 text-xs text-muted">
              <span className="font-semibold text-ink">Planned.</span> No bench data yet, so this is only the model's prediction for the planned test ({getCell(cellId).name}, 10 A for 60 min). It is drawn dashed and the Trust Meter stays at 0 % measured. Never fake it.
            </p>
          )}
        </div>
        <div className="space-y-3 text-sm">
          {fit ? (
            <>
              <div className="rounded-lg border border-line p-3">
                <div className="text-xs text-muted">Model error vs measurement</div>
                <div className="tnum text-2xl font-semibold" data-testid="cal-error">{liveError!.toFixed(1)} %</div>
                <div className="text-xs text-muted">before calibration {fit.errorBeforePct.toFixed(1)} % → after {fit.errorAfterPct.toFixed(1)} %</div>
              </div>
              <table className="w-full text-xs">
                <thead className="text-muted"><tr><th className="text-left font-medium">Fitted</th><th className="text-right font-medium">Was</th><th className="text-right font-medium">Bench</th></tr></thead>
                <tbody>
                  <tr><td>R cell</td><td className="tnum text-right">{fmt(cell.resistanceMOhm)} mΩ <span className="text-muted">ds</span></td><td className="tnum text-right font-semibold">{fmt(fit.rMeasured)} mΩ</td></tr>
                  <tr><td>h natural</td><td className="tnum text-right">{getAssumption('A3').value} W/m²K <span className="text-muted">as</span></td><td className="tnum text-right font-semibold">{fmt(fit.hMeasured)}</td></tr>
                  <tr><td>c_p</td><td className="tnum text-right">{getAssumption('A9').value} J/kgK <span className="text-muted">as</span></td><td className="tnum text-right font-semibold">{fmt(fit.cpMeasured)}</td></tr>
                </tbody>
              </table>
              <p className="text-[11px] text-muted">Test: {fit.current.toFixed(1)} A, ambient {fmt(fit.ambient)} °C, file "{fileName}".</p>
              <button onClick={calibrate} className="w-full rounded-md bg-accent px-3 py-2 text-sm font-semibold text-white hover:brightness-110">Calibrate every design</button>
            </>
          ) : (
            <p className="text-xs text-muted">After you upload a file, the model curve animates onto the measured curve. "Calibrate" then replaces the assumed h (A3) and c_p (A9) and the datasheet R with bench values in every design.</p>
          )}
        </div>
      </div>

      {flip && <ScorecardFlip before={flip.before} after={flip.after} />}
    </div>
  )
}

function planned(cell: ReturnType<typeof getCell>) {
  const area = (Math.PI * cell.diameterMm * cell.heightMm + (Math.PI * cell.diameterMm ** 2) / 2) / 1e6
  const h = getAssumption('A3').value
  const cp = getAssumption('A9').value
  const Q = 10 ** 2 * (cell.resistanceMOhm / 1000)
  const dT = Q / (h * area)
  const tau = ((cell.massG / 1000) * cp) / (h * area)
  return Array.from({ length: 61 }, (_, i) => ({ t: i, model: Number((27 + dT * (1 - Math.exp((-i * 60) / tau))).toFixed(2)) }))
}

/** Before/after scorecard flip for every design. */
function ScorecardFlip({ before, after }: { before: Calibration | null; after: Calibration }) {
  const order = useDesignStore((s) => s.order)
  const designs = useDesignStore((s) => s.designs)
  const ambientC = useDesignStore((s) => s.ambientC)
  const applicationId = useDesignStore((s) => s.applicationId)
  const cityId = useDesignStore((s) => s.cityId)
  const app = effectiveApp(applicationId, cityId)
  const rows = order.map((id) => {
    const b = evaluate(designs[id], ambientC, { app, calibration: before })
    const a = evaluate(designs[id], ambientC, { app, calibration: after })
    return { id, name: designs[id].name, cells: a.requirements.map((r, i) => ({ id: r.def.id, from: b.requirements[i].status, to: r.status })) }
  })
  const changed = rows.reduce((n, r) => n + r.cells.filter((c) => c.from !== c.to).length, 0)
  return (
    <div className="rounded-lg border border-line p-3">
      <div className="mb-2 text-sm font-semibold">Scorecard flip: {changed === 0 ? 'no requirement changed status' : `${changed} requirement result${changed > 1 ? 's' : ''} changed`} after calibration</div>
      <table className="w-full text-xs">
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-line/70 last:border-0">
              <td className="py-1.5 pr-2 font-medium">{r.name}</td>
              {r.cells.map((c) => (
                <td key={c.id} className="py-1.5 pr-1">
                  <span className={`flip inline-flex items-center gap-0.5 rounded px-1 py-0.5 ${c.from !== c.to ? 'ring-1 ring-accent' : ''}`}>
                    <Chip s={c.from} id={c.id} faded={c.from !== c.to} />
                    {c.from !== c.to && <>→<Chip s={c.to} id={c.id} /></>}
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Chip({ s, id, faded = false }: { s: Status; id: string; faded?: boolean }) {
  const m = STATUS_META[s]
  return <span className={`${m.text} ${faded ? 'opacity-50' : 'font-semibold'}`}>{m.icon}{id}</span>
}
