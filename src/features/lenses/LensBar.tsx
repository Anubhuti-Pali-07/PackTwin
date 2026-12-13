import { LENSES, useDesignStore } from '../../store/designStore'
import { LENS_LABEL } from './lensLabels'

/** #15 Discipline Lenses: one pack, five views. Remembered in the URL (?lens=). */
export function LensBar() {
  const lens = useDesignStore((s) => s.lens)
  const setLens = useDesignStore((s) => s.setLens)
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="radiogroup" aria-label="Discipline lens" className="flex flex-wrap gap-1.5" data-tour="lenses">
        {LENSES.map((l) => (
          <button
            key={l}
            role="radio"
            aria-checked={lens === l}
            onClick={() => setLens(l)}
            title={LENS_LABEL[l].what}
            className={`rounded-full border px-3 py-1 text-xs font-medium ${lens === l ? 'border-accent bg-accent text-white' : 'border-line bg-panel text-muted hover:text-ink'}`}
          >
            {LENS_LABEL[l].label}
          </button>
        ))}
      </div>
      <span className="text-xs text-muted">{LENS_LABEL[lens].what}</span>
    </div>
  )
}
