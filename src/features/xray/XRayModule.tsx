import { useMemo, useRef, useState } from 'react'
import type * as THREE from 'three'
import { Num } from '../../components/Num'
import { getCell } from '../../data/cells'
import { cellTemperature, centrality, gridOf, sensorCells } from '../../engine/layout'
import { useDesignStore } from '../../store/designStore'
import { useEvaluation } from '../../store/useEvaluation'
import { heatColor } from '../pack/colorScale'
import { downloadGLB, downloadSTL } from './exportCad'
import { packDims, partList, type PartKey } from './packGeometry'
import { PackModel3D, type CamView } from './PackModel3D'

/**
 * #14 X-ray Module: the pack as a real 3-D CAD model (WebGL) that explodes into parts.
 * Drag = orbit, scroll = zoom, right-drag = pan. Click a part to isolate it: the part gets a blue outline,
 * all other parts become see-through outlines. Click empty space (or Esc / Show all) to go back.
 */
export function XRayModule({ heatScale = 1 }: { heatScale?: number } = {}) {
  const ev = useEvaluation()
  const openReceipt = useDesignStore((s) => s.openReceipt)
  const [explode, setExplode] = useState(0.85)
  const [xray, setXray] = useState(false)
  const [selected, setSelected] = useState<PartKey | null>(null)
  const [view, setView] = useState<{ name: CamView; nonce: number }>({ name: 'iso', nonce: 0 })
  const [hover, setHover] = useState<string | null>(null)
  const exportRef = useRef<THREE.Group>(null)

  const d = ev.design
  const cellSpec = getCell(d.cellId)
  const dims = useMemo(() => packDims(d, { diameterMm: cellSpec?.diameterMm ?? 21, heightMm: cellSpec?.heightMm ?? 70 }), [d, cellSpec])
  const parts = partList(d)
  const v = (id: string) => ev.values[id].value
  const amb = ev.ambientC
  // heatScale follows the mission clock on the Diagnose page (1 = end of ride)
  const rise = v('thermal.rideRise') * heatScale
  const kHot = v('thermal.hotspotFactor')
  const g = gridOf(d)
  const tTop = Math.max(cellTemperature(amb, v('thermal.rideRise'), kHot, 1), 55)

  const cells = useMemo(() => {
    const out = []
    for (let y = 0; y < g.ny; y++)
      for (let x = 0; x < g.nx; x++) {
        const T = cellTemperature(amb, rise, kHot, centrality(x, y, g))
        out.push({ x, y, T, color: heatColor((T - amb) / Math.max(1, tTop - amb)) })
      }
    return out
  }, [g.nx, g.ny, amb, rise, kHot, tTop]) // eslint-disable-line react-hooks/exhaustive-deps

  const sensors = useMemo(() => sensorCells(d).map((s) => ({ ...s, T: cellTemperature(amb, rise, kHot, centrality(s.x, s.y, g)) })), [d, amb, rise, kHot]) // eslint-disable-line react-hooks/exhaustive-deps

  const sel = parts.find((p) => p.key === selected) ?? null
  const fileBase = `PackTwin-${d.id}-${d.series}S${d.parallel}P`

  return (
    <div className="space-y-3" onKeyDown={(e) => e.key === 'Escape' && setSelected(null)} tabIndex={-1}>
      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        <label className="flex items-center gap-2">
          <span className="font-medium">Explode</span>
          <input type="range" min={0} max={1} step={0.05} value={explode} onChange={(e) => setExplode(Number(e.target.value))} className="w-36 accent-[var(--color-accent)]" />
        </label>
        <div className="flex overflow-hidden rounded-md ring-1 ring-line">
          {(['iso', 'top', 'front', 'side'] as CamView[]).map((n) => (
            <button key={n} onClick={() => setView({ name: n, nonce: Date.now() })} className={`px-2.5 py-1 capitalize ${view.name === n ? 'bg-ink text-white' : 'bg-panel hover:bg-canvas'}`}>
              {n}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={xray} onChange={(e) => setXray(e.target.checked)} className="accent-[var(--color-accent)]" />
          X-ray enclosure
        </label>
        <button onClick={() => { setExplode(0.85); setSelected(null); setView({ name: 'iso', nonce: Date.now() }) }} className="rounded border border-line px-2 py-1 hover:bg-canvas">
          Reset view
        </button>
        <span className="ml-auto flex items-center gap-1.5">
          <span className="text-muted">CAD file:</span>
          <button onClick={() => exportRef.current && downloadSTL(exportRef.current, fileBase)} className="rounded border border-line px-2 py-1 hover:bg-canvas">STL</button>
          <button onClick={() => exportRef.current && downloadGLB(exportRef.current, fileBase)} className="rounded border border-line px-2 py-1 hover:bg-canvas">GLB</button>
        </span>
      </div>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_260px]">
        {/* 3-D viewport */}
        <div className="relative h-[560px] select-none overflow-hidden rounded-lg border border-line" style={{ touchAction: 'none' }}>
          <PackModel3D
            design={d}
            dims={dims}
            cells={cells}
            sensors={sensors}
            explode={explode}
            selected={selected}
            xray={xray}
            view={view}
            onSelect={setSelected}
            onHover={setHover}
            exportRef={exportRef}
          />
          <div className="pointer-events-none absolute left-3 top-3 rounded bg-panel/90 px-2 py-1 text-[11px] text-muted shadow-sm ring-1 ring-line" aria-live="polite">
            {hover ?? 'Drag to orbit · scroll to zoom · right-drag to pan · click a part to isolate it'}
          </div>
          {/* temperature legend */}
          <div className="pointer-events-none absolute bottom-3 right-3 rounded bg-panel/90 px-2 py-1.5 text-[10px] text-muted shadow-sm ring-1 ring-line">
            <div className="mb-1 font-medium text-ink">Cell temperature, end of ride</div>
            <div className="h-2 w-40 rounded" style={{ background: `linear-gradient(90deg, ${[0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => heatColor(t)).join(',')})` }} />
            <div className="mt-0.5 flex justify-between">
              <span>{amb.toFixed(0)} °C</span>
              <span>{tTop.toFixed(0)} °C</span>
            </div>
          </div>
          <div className="pointer-events-none absolute right-3 top-3 rounded bg-panel/90 px-2 py-1 text-[10px] text-muted ring-1 ring-line">
            {dims.W.toFixed(0)} × {dims.L.toFixed(0)} × {(dims.wallH + dims.lid).toFixed(0)} mm (placeholder layout)
          </div>
        </div>

        {/* parts tree + selected part card */}
        <aside className="space-y-3">
          <div className="rounded-lg border border-line bg-panel p-2">
            <div className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-muted">Parts</div>
            <ul className="space-y-1">
              {parts.map((pt) => (
                <li key={pt.key}>
                  <button
                    onClick={() => setSelected(selected === pt.key ? null : pt.key)}
                    className={`w-full rounded px-2 py-1.5 text-left text-xs ${selected === pt.key ? 'bg-accent-soft font-semibold text-accent ring-1 ring-accent' : selected ? 'text-muted hover:bg-canvas' : 'hover:bg-canvas'}`}
                  >
                    {pt.label}
                  </button>
                </li>
              ))}
            </ul>
            {selected && (
              <button onClick={() => setSelected(null)} className="mt-2 w-full rounded border border-line px-2 py-1 text-xs hover:bg-canvas">
                Show all parts
              </button>
            )}
          </div>

          {sel ? (
            <div className="rounded-lg border border-accent/40 bg-accent-soft/40 p-3 text-xs">
              <div className="text-sm font-semibold text-ink">{sel.label}</div>
              <p className="mt-1 text-muted">{sel.what}</p>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="text-muted">{ev.values[sel.valueId]?.label}</span>
                {ev.values[sel.valueId] && <Num v={ev.values[sel.valueId]} />}
              </div>
              <button onClick={() => openReceipt(sel.valueId)} className="mt-3 w-full rounded bg-ink px-2 py-1.5 font-medium text-white hover:opacity-90">
                Open its model (receipt)
              </button>
            </div>
          ) : (
            <p className="px-1 text-xs text-muted">Click a part in the model or in this list. It stays solid with a blue outline; every other part turns into an outline so you can see where it sits.</p>
          )}
        </aside>
      </div>
    </div>
  )
}


