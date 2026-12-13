import { Num } from '../../components/Num'
import { fmt } from '../../engine/traced'
import type { BreakdownItem, Status } from '../../engine/types'
import { STATUS_META } from '../../components/ui'

const SEGMENT_COLORS = ['#1f5fbf', '#6d9bd8', '#c23b14', '#6b4fa8', '#8a99a8', '#b9c4cf', '#d6a24a']

/** F0: stacked bar by part, with a limit marker (used for mass and cost breakdowns). */
export function Breakdown({ items, total, limit, limitLabel, status, designId }: {
  items: BreakdownItem[]; total: number; limit?: number; limitLabel?: string; status?: Status; designId?: string
}) {
  const scale = Math.max(total, limit ?? 0) * 1.05 || 1
  return (
    <div>
      <div className="relative h-6 w-full overflow-hidden rounded-md bg-canvas ring-1 ring-line">
        <div className="flex h-full" style={{ width: `${(total / scale) * 100}%` }}>
          {items.map((it, i) =>
            it.value.value > 0 ? (
              <div
                key={it.key}
                title={`${it.label}: ${fmt(it.value.value)} ${it.value.unit}`}
                style={{ width: `${(it.value.value / total) * 100}%`, background: SEGMENT_COLORS[i % SEGMENT_COLORS.length] }}
                className="h-full border-r border-white/60 last:border-0"
              />
            ) : null,
          )}
        </div>
        {limit !== undefined && (
          <div className="absolute inset-y-0 border-l-2 border-dashed border-ink" style={{ left: `${(limit / scale) * 100}%` }} title={limitLabel} />
        )}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-muted">
        <span>0</span>
        {limit !== undefined && (
          <span className={status ? STATUS_META[status].text : ''}>
            {status && STATUS_META[status].icon} {limitLabel}
          </span>
        )}
      </div>
      <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-3">
        {items.map((it, i) => (
          <li key={it.key} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SEGMENT_COLORS[i % SEGMENT_COLORS.length] }} />
              {it.label}
            </span>
            <Num v={it.value} designId={designId} />
          </li>
        ))}
      </ul>
    </div>
  )
}
