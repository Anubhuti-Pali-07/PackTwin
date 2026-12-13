import { RECOMMENDED_ID } from '../../data/designs'
import { AMBIENT_MAX, AMBIENT_MIN, isEdited, useDesignStore } from '../../store/designStore'

export function DesignPicker() {
  const order = useDesignStore((s) => s.order)
  const designs = useDesignStore((s) => s.designs)
  const selectedId = useDesignStore((s) => s.selectedId)
  const select = useDesignStore((s) => s.select)
  return (
    <div role="radiogroup" aria-label="Design" className="inline-flex flex-wrap rounded-lg border border-line bg-canvas p-0.5">
      {order.map((id) => {
        const d = designs[id]
        const active = id === selectedId
        return (
          <button
            key={id}
            role="radio"
            aria-checked={active}
            onClick={() => select(id)}
            title={d.description}
            className={`rounded-md px-2.5 py-1 text-xs font-medium ${active ? 'bg-panel text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink'}`}
          >
            {d.name}
            {id === RECOMMENDED_ID && <span className="ml-1 text-accent" title="Recommended design">★</span>}
            {isEdited(d) && <span className="ml-1 text-marginal" title="Edited on the workbench">•</span>}
          </button>
        )
      })}
    </div>
  )
}

export function AmbientControl() {
  const ambientC = useDesignStore((s) => s.ambientC)
  const setAmbient = useDesignStore((s) => s.setAmbient)
  return (
    <label className="flex items-center gap-2 text-xs">
      <span className="font-medium text-muted">Ambient</span>
      <input
        type="range"
        min={AMBIENT_MIN}
        max={AMBIENT_MAX}
        step={1}
        value={ambientC}
        onChange={(e) => setAmbient(Number(e.target.value))}
        className="w-24 accent-[var(--color-accent)]"
        aria-label="Ambient temperature"
      />
      <span className="tnum w-11 font-semibold">{ambientC} °C</span>
    </label>
  )
}
