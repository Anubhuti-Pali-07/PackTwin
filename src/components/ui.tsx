import type { ReactNode } from 'react'
import type { Evidence } from '../engine/traced'
import type { Status } from '../engine/types'
import { EVIDENCE_META, STATUS_META } from './meta'

export { EVIDENCE_META, STATUS_META }

export function StatusBadge({ status, compact = false }: { status: Status; compact?: boolean }) {
  const m = STATUS_META[status]
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${m.text} ${m.bg} ${m.border}`}
      aria-label={m.label}
    >
      <span aria-hidden>{m.icon}</span>
      {!compact && m.label}
    </span>
  )
}

export function EvidenceBadge({ evidence, title }: { evidence: Evidence; title?: string }) {
  const m = EVIDENCE_META[evidence]
  const dashed = evidence === 'assumed'
  return (
    <span
      title={title ?? m.hint}
      className="inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium"
      style={{ color: m.color, border: `1px ${dashed ? 'dashed' : 'solid'} color-mix(in oklab, ${m.color} 55%, transparent)` }}
    >
      {m.label}
    </span>
  )
}

export function Panel({ title, right, children, className = '' }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel p-4 ${className}`}>
      {(title || right) && (
        <header className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className="panel-title">{title}</h2>}
          {right}
        </header>
      )}
      {children}
    </section>
  )
}

export function Segmented<T extends string>({
  value, options, onChange, label,
}: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-line bg-canvas p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
            value === o.value ? 'bg-panel text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Button({ children, onClick, variant = 'default', title, type = 'button' }: {
  children: ReactNode; onClick?: () => void; variant?: 'default' | 'primary' | 'ghost'; title?: string; type?: 'button' | 'submit'
}) {
  const styles = {
    default: 'border border-line bg-panel text-ink hover:bg-canvas',
    primary: 'bg-accent text-white hover:brightness-110',
    ghost: 'text-muted hover:text-ink hover:bg-canvas',
  }[variant]
  return (
    <button type={type} title={title} onClick={onClick} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${styles}`}>
      {children}
    </button>
  )
}
