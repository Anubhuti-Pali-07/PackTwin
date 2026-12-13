import { fmt, type Subsystem, type TracedValue } from './traced'
import type { Evaluation, Status } from './types'

/**
 * #1 Impact Ripple: what changed between two evaluations, and the chain of cause → effect
 * that links the changed input to the requirement that moved, e.g.
 * "Parallel 4 → 3 → peak cell current +33 % → hottest cell +7.4 °C → R4 marginal".
 */
export interface ChainStep {
  id: string
  node: Subsystem | string // subsystem, or requirement id for the last steps
  text: string
  status?: Status
}

export interface RippleResult {
  changedInputs: { id: string; label: string; from: number; to: number; unit: string }[]
  chain: ChainStep[]
  caption: string
  /** Node sequence for the pulse animation (subsystems, then requirement ids) */
  path: string[]
  requirementChanges: { id: string; from: Status; to: Status; fromValue: number; toValue: number; unit: string }[]
  changedSubsystems: Subsystem[]
}

const rel = (a: number, b: number) => (a === b ? 0 : Math.abs(b - a) / Math.max(1e-9, Math.abs(a)))
const shortLabel = (v: TracedValue) => v.label.replace(/\s*\([^)]*\)\s*$/, '').replace(/^./, (c) => c.toLowerCase())

function changeText(before: TracedValue | undefined, after: TracedValue): string {
  const name = shortLabel(after)
  if (!before) return `${name} ${fmt(after.value)} ${after.unit}`
  const d = after.value - before.value
  if (after.unit === '°C' || after.unit === 'K' || after.unit === 'min') return `${name} ${d >= 0 ? '+' : '−'}${fmt(Math.abs(d))} ${after.unit}`
  const pct = (d / Math.max(1e-9, Math.abs(before.value))) * 100
  if (Math.abs(pct) >= 1) return `${name} ${pct >= 0 ? '+' : '−'}${Math.abs(pct).toFixed(0)} %`
  return `${name} ${fmt(before.value)} → ${fmt(after.value)} ${after.unit}`
}

const STATUS_WORD: Record<Status, string> = { pass: 'passes', marginal: 'turns marginal', fail: 'fails' }
const RANK: Record<Status, number> = { pass: 0, marginal: 1, fail: 2 }

export function computeRipple(before: Evaluation, after: Evaluation, threshold = 0.001): RippleResult {
  const a = after.values
  const b = before.values
  const changed = new Set<string>()
  for (const id of Object.keys(a)) {
    if (!b[id] || rel(b[id].value, a[id].value) > threshold) changed.add(id)
  }

  const changedInputs = [...changed]
    .map((id) => a[id])
    .filter((v) => v.inputs.length === 0)
    .map((v) => ({ id: v.id, label: v.label, from: b[v.id]?.value ?? NaN, to: v.value, unit: v.unit }))

  const requirementChanges = after.requirements
    .map((r) => {
      const old = before.requirements.find((x) => x.def.id === r.def.id)!
      return { id: r.def.id, from: old.status, to: r.status, fromValue: old.value.value, toValue: r.value.value, unit: r.def.unit, moved: rel(old.value.value, r.value.value) }
    })
    .filter((r) => r.from !== r.to || r.moved > threshold)

  const changedSubsystems = [...new Set([...changed].map((id) => a[id].subsystem))]

  // Pick the headline requirement: a status change (worst first), else the biggest relative move.
  const ranked = [...requirementChanges].sort((x, y) => {
    const sx = x.from !== x.to ? 10 + RANK[x.to] : 0
    const sy = y.from !== y.to ? 10 + RANK[y.to] : 0
    return sy - sx || Math.abs(rel(y.fromValue, y.toValue)) - Math.abs(rel(x.fromValue, x.toValue))
  })
  const head = ranked[0]
  const chain: ChainStep[] = []
  const path: string[] = []

  if (head && changedInputs.length) {
    const reqValueId = after.requirements.find((r) => r.def.id === head.id)!.value.id
    // Walk backwards along the most-changed input at each step, so the chain tells the physical story.
    const inputIds = new Set(changedInputs.map((c) => c.id))
    const reaches = new Map<string, boolean>()
    const canReach = (id: string): boolean => {
      if (reaches.has(id)) return reaches.get(id)!
      reaches.set(id, false)
      const ok = inputIds.has(id) || a[id].inputs.some((i) => changed.has(i) && canReach(i))
      reaches.set(id, ok)
      return ok
    }
    const prev = new Map<string, string | null>([[reqValueId, null]])
    let cur = reqValueId
    let found: string | null = null
    for (let guard = 0; guard < 200; guard++) {
      if (inputIds.has(cur)) {
        found = cur
        break
      }
      const next = a[cur].inputs
        .filter((i) => changed.has(i) && !prev.has(i) && canReach(i))
        // Prefer calculated values over raw inputs (longer, more explanatory chain), then the biggest change.
        .sort((x, y) => (a[x].inputs.length === 0 ? 1 : 0) - (a[y].inputs.length === 0 ? 1 : 0) || rel(b[y]?.value ?? 0, a[y].value) - rel(b[x]?.value ?? 0, a[x].value))[0]
      if (!next) break
      prev.set(next, cur)
      cur = next
    }
    if (found) {
      const forward: string[] = []
      for (let cur: string | null = found; cur; cur = prev.get(cur) ?? null) forward.push(cur)
      // One step per subsystem run (keep the most downstream value of each run).
      const steps: TracedValue[] = []
      for (const id of forward) {
        const v = a[id]
        if (steps.length && steps[steps.length - 1].subsystem === v.subsystem && id !== forward[0]) steps[steps.length - 1] = v
        else steps.push(v)
      }
      const first = a[found]
      const unit = first.unit === '–' ? '' : ` ${first.unit}`
      chain.push({ id: first.id, node: first.subsystem, text: `${first.label} ${fmt(b[found]?.value ?? NaN)} → ${fmt(first.value)}${unit}` })
      for (const v of steps.slice(1)) {
        if (v.id === reqValueId) continue
        chain.push({ id: v.id, node: v.subsystem, text: changeText(b[v.id], v) })
      }
      const last = a[reqValueId]
      chain.push({ id: reqValueId, node: last.subsystem, text: changeText(b[reqValueId], last) })
      chain.push({ id: head.id, node: head.id, text: head.from !== head.to ? `${head.id} ${STATUS_WORD[head.to]}` : `${head.id} still ${head.to === 'pass' ? 'passes' : head.to}`, status: head.to })
      // Knock-on status changes of other requirements
      for (const r of ranked.slice(1)) if (r.from !== r.to) chain.push({ id: r.id, node: r.id, text: `${r.id} ${STATUS_WORD[r.to]}`, status: r.to })
      for (const s of chain) if (!path.includes(String(s.node))) path.push(String(s.node))
    }
  }

  const caption = chain.length ? chain.map((s) => s.text).join(' → ') : changedInputs.length ? `No requirement moved (${changed.size} values changed).` : ''
  return { changedInputs, chain, caption, path, requirementChanges: requirementChanges.map(({ moved: _m, ...r }) => r), changedSubsystems }
}
