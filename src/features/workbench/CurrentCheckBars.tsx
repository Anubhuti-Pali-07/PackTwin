import { Num } from '../../components/Num'
import { STATUS_META } from '../../components/ui'
import type { SubCheck } from '../../engine/types'

/** F0 / R3: two bars, "vs pulse rating" and "vs continuous rating". */
export function CurrentCheckBars({ subChecks, designId }: { subChecks: SubCheck[]; designId?: string }) {
  return (
    <div className="space-y-2.5">
      {subChecks.map((s) => {
        const pct = (s.value.value / s.limit.value) * 100
        const m = STATUS_META[s.status]
        return (
          <div key={s.label}>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span>{s.label}</span>
              <span className="tnum">
                <Num v={s.value} designId={designId} /> / <Num v={s.limit} designId={designId} />
                <span className={`ml-2 font-semibold ${m.text}`}>{m.icon} {pct.toFixed(0)} %</span>
              </span>
            </div>
            <div className="relative h-2 overflow-hidden rounded-full bg-canvas ring-1 ring-line">
              <div
                className="h-full rounded-full"
                style={{ width: `${Math.min(100, pct)}%`, background: `var(--color-${s.status})` }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
