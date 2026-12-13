import { useId, type ReactNode } from 'react'

export function NumberField({ label, value, onChange, min, max, step = 1, unit, hint }: {
  label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; unit?: string; hint?: ReactNode
}) {
  const id = useId()
  const clamp = (v: number) => Math.min(max, Math.max(min, v))
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium">{label}</label>
        <div className="flex items-center gap-1">
          <button type="button" aria-label={`Decrease ${label}`} onClick={() => onChange(clamp(value - step))} className="h-6 w-6 rounded border border-line text-xs text-muted hover:bg-canvas hover:text-ink">−</button>
          <input
            id={id}
            type="number"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => {
              const n = Number(e.target.value)
              if (Number.isFinite(n)) onChange(clamp(n))
            }}
            className="tnum h-6 w-16 rounded border border-line bg-panel px-1.5 text-right text-xs"
          />
          <button type="button" aria-label={`Increase ${label}`} onClick={() => onChange(clamp(value + step))} className="h-6 w-6 rounded border border-line text-xs text-muted hover:bg-canvas hover:text-ink">+</button>
          {unit && <span className="w-8 text-xs text-muted">{unit}</span>}
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[var(--color-accent)]"
        aria-label={label}
      />
      {hint && <div className="text-[11px] text-muted">{hint}</div>}
    </div>
  )
}

export function SelectField<T extends string>({ label, value, onChange, options }: {
  label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[]
}) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-2">
      <label htmlFor={id} className="text-xs font-medium">{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)} className="h-7 max-w-[220px] rounded border border-line bg-panel px-1.5 text-xs">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  )
}

export function Group({ title, color, children }: { title: string; color: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-3 border-t border-line pt-3 first:border-0 first:pt-0">
      <legend className="sr-only">{title}</legend>
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted" aria-hidden>
        <span className="h-2 w-2 rounded-full" style={{ background: color }} />
        {title}
      </div>
      {children}
    </fieldset>
  )
}
