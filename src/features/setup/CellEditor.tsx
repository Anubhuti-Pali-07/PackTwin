import { useState } from 'react'
import { getCell, isBuiltInCell, listCells } from '../../data/cells'
import { checkCell, parseDatasheet } from '../../engine/cellCheck'
import type { Cell } from '../../engine/types'
import { useDesignStore } from '../../store/designStore'

const FIELDS: { key: keyof Cell; label: string; unit: string; step?: number }[] = [
  { key: 'capacityAh', label: 'Capacity', unit: 'Ah', step: 0.1 },
  { key: 'nominalV', label: 'Nominal voltage', unit: 'V', step: 0.01 },
  { key: 'massG', label: 'Mass', unit: 'g' },
  { key: 'resistanceMOhm', label: 'DC resistance', unit: 'mΩ', step: 0.1 },
  { key: 'continuousCurrentA', label: 'Continuous current', unit: 'A' },
  { key: 'pulseCurrentA', label: 'Pulse current', unit: 'A' },
  { key: 'pulseDurationS', label: 'Pulse duration', unit: 's' },
  { key: 'maxChargeCurrentA', label: 'Max charge current', unit: 'A', step: 0.1 },
  { key: 'cycleLife', label: 'Cycle life', unit: 'cycles' },
  { key: 'priceUSD', label: 'Price', unit: '$', step: 0.1 },
  { key: 'diameterMm', label: 'Diameter', unit: 'mm' },
  { key: 'heightMm', label: 'Height', unit: 'mm' },
]

const blank = (): Cell => ({ ...getCell('hp-21700-45'), id: '', name: '', source: '' })

/** #11 BYO cell: type or paste datasheet values, with sanity checks, then use it on the workbench. */
export function CellEditor() {
  const customCells = useDesignStore((s) => s.customCells)
  const addCustomCell = useDesignStore((s) => s.addCustomCell)
  const removeCustomCell = useDesignStore((s) => s.removeCustomCell)
  const designs = useDesignStore((s) => s.designs)
  const [cell, setCell] = useState<Cell>(blank)
  const [paste, setPaste] = useState('')
  const [saved, setSaved] = useState<string | null>(null)
  const issues = checkCell(cell)
  const errors = issues.filter((i) => i.level === 'error')
  const set = (patch: Partial<Cell>) => { setCell((c) => ({ ...c, ...patch })); setSaved(null) }

  const save = () => {
    const id = `byo-${cell.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cell'}`
    addCustomCell({ ...cell, id, chemistry: cell.chemistry ?? 'NMC' })
    setSaved(id)
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-xs"><span className="font-medium">Name</span>
            <input value={cell.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Supplier X 21700 4.8 Ah" className="mt-1 h-8 w-full rounded border border-line bg-panel px-2" />
          </label>
          <label className="text-xs"><span className="font-medium">Datasheet (source)</span>
            <input value={cell.source} onChange={(e) => set({ source: e.target.value })} placeholder="e.g. Supplier X datasheet rev 3, 2026" className="mt-1 h-8 w-full rounded border border-line bg-panel px-2" />
          </label>
          <label className="text-xs"><span className="font-medium">Chemistry</span>
            <select value={cell.chemistry} onChange={(e) => set({ chemistry: e.target.value as Cell['chemistry'] })} className="mt-1 h-8 w-full rounded border border-line bg-panel px-2">
              <option>NMC</option><option>NCA</option><option>LFP</option>
            </select>
          </label>
          <label className="text-xs"><span className="font-medium">Format</span>
            <input value={cell.format} onChange={(e) => set({ format: e.target.value })} className="mt-1 h-8 w-full rounded border border-line bg-panel px-2" />
          </label>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {FIELDS.map((f) => {
            const issue = issues.find((i) => i.field === f.key)
            return (
              <label key={f.key} className="text-xs">
                <span className="font-medium">{f.label}</span>
                <span className="mt-1 flex items-center gap-1">
                  <input
                    type="number" step={f.step ?? 1} value={Number.isFinite(cell[f.key] as number) ? (cell[f.key] as number) : ''}
                    onChange={(e) => set({ [f.key]: e.target.value === '' ? NaN : Number(e.target.value) } as Partial<Cell>)}
                    className={`tnum h-8 w-full rounded border bg-panel px-2 text-right ${issue?.level === 'error' ? 'border-fail' : issue ? 'border-marginal' : 'border-line'}`}
                  />
                  <span className="w-10 text-muted">{f.unit}</span>
                </span>
                {issue && <span className={`mt-0.5 block text-[11px] ${issue.level === 'error' ? 'text-fail' : 'text-marginal'}`}>{issue.text}</span>}
              </label>
            )
          })}
        </div>
        {issues.filter((i) => i.field === 'general' || i.field === 'name' || i.field === 'source').map((i) => (
          <p key={i.text} className={`text-xs ${i.level === 'error' ? 'text-fail' : 'text-marginal'}`}>{i.level === 'error' ? '✗' : '!'} {i.text}</p>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          <button disabled={errors.length > 0 || !cell.name.trim()} onClick={save} className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white disabled:cursor-not-allowed disabled:opacity-40">Add to cell library</button>
          <button onClick={() => { setCell(blank()); setPaste(''); setSaved(null) }} className="rounded-md border border-line px-3 py-1.5 text-xs">Clear</button>
          {saved && <span className="text-xs text-pass">✓ Added. Pick it in the Cell menu on the Workbench.</span>}
        </div>
      </div>

      <div className="space-y-3">
        <label className="block text-xs">
          <span className="font-medium">Paste datasheet lines</span>
          <textarea
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            rows={8}
            placeholder={'Nominal voltage: 3.6 V\nCapacity: 4800 mAh\nWeight: 69 g\nAC impedance: 15 mΩ\nMax continuous discharge: 25 A\nPulse: 40 A\nPulse duration: 10 s\nMax charge current: 4.8 A\nCycle life: 800\nDiameter: 21 mm\nHeight: 70 mm'}
            className="mt-1 w-full rounded border border-line bg-panel p-2 font-mono text-[11px]"
          />
        </label>
        <button onClick={() => set(parseDatasheet(paste))} className="rounded-md border border-line px-3 py-1.5 text-xs font-medium hover:bg-canvas">Fill fields from paste</button>
        <div>
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Cell library</h3>
          <ul className="space-y-1 text-xs">
            {listCells().map((c) => {
              const inUse = Object.values(designs).some((d) => d.cellId === c.id)
              return (
                <li key={c.id} className="flex items-center justify-between gap-2">
                  <span>{c.name} {isBuiltInCell(c.id) ? <span className="text-muted">(built-in)</span> : <span className="text-accent">(yours)</span>}</span>
                  {customCells.some((x) => x.id === c.id) && (
                    <button disabled={inUse} title={inUse ? 'Used by a design' : 'Remove'} onClick={() => removeCustomCell(c.id)} className="text-muted underline disabled:no-underline disabled:opacity-40">remove</button>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </div>
  )
}
