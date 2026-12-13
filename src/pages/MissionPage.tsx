import { useSearchParams } from 'react-router'
import { Panel, STATUS_META } from '../components/ui'
import type { MissionTimeline } from '../engine/mission'
import type { Evaluation } from '../engine/types'
import { designColor } from '../features/compare/designColors'
import { ClockControls, MissionPlayer } from '../features/mission/MissionPlayer'
import { useTimeline } from '../features/mission/useTimeline'
import { useMissionClock } from '../features/mission/useMissionClock'
import { useDesignStore } from '../store/designStore'
import { useEvaluation } from '../store/useEvaluation'

export function MissionPage() {
  const [params, setParams] = useSearchParams()
  const duel = params.get('view') === 'duel'
  const setDuel = (on: boolean) => {
    const next = new URLSearchParams(params)
    if (on) next.set('view', 'duel')
    else next.delete('view')
    setParams(next, { replace: true })
  }
  return (
    <div className="space-y-4">
      <div role="tablist" className="flex gap-1.5">
        <button role="tab" aria-selected={!duel} onClick={() => setDuel(false)} className={`rounded-md px-3 py-1.5 text-xs font-medium ${!duel ? 'bg-ink text-white' : 'bg-panel text-muted ring-1 ring-line'}`}>Mission day</button>
        <button role="tab" aria-selected={duel} onClick={() => setDuel(true)} className={`rounded-md px-3 py-1.5 text-xs font-medium ${duel ? 'bg-ink text-white' : 'bg-panel text-muted ring-1 ring-line'}`}>Design Duel</button>
      </div>
      {duel ? <Duel /> : <SingleMission />}
    </div>
  )
}

function SingleMission() {
  const ev = useEvaluation()
  const tl = useTimeline(ev)
  const clock = useMissionClock(tl.totalMin)
  return (
    <Panel title={`A real day for ${ev.design.name}: ride → swap → charge`} right={<span className="text-xs text-muted">{ev.app.name} · {ev.ambientC} °C</span>}>
      <div className="space-y-4">
        <ClockControls clock={clock} />
        <MissionPlayer ev={ev} clock={clock} tl={tl} />
      </div>
    </Panel>
  )
}

/** Moment in the day when each requirement is decided, for the Duel winner badges. */
function momentOf(reqId: string, tl: MissionTimeline): number {
  if (reqId === 'R1' || reqId === 'R4') return tl.marks.rideEnd
  if (reqId === 'R6') return tl.marks.chargeRequest
  if (reqId === 'R5') return tl.marks.done
  return 0
}

/** #16 Design Duel: two designs run the same mission in sync, with a winner badge per requirement. */
function Duel() {
  const order = useDesignStore((s) => s.order)
  const designs = useDesignStore((s) => s.designs)
  const [params, setParams] = useSearchParams()
  const a = params.get('a') && designs[params.get('a')!] ? params.get('a')! : 'baseline'
  const b = params.get('b') && designs[params.get('b')!] ? params.get('b')! : 'B'
  const evA = useEvaluation(a)
  const evB = useEvaluation(b)
  const tlA = useTimeline(evA)
  const tlB = useTimeline(evB)
  const clock = useMissionClock(Math.max(tlA.totalMin, tlB.totalMin), 10)
  // Same axes on both sides so the duel is a fair visual comparison.
  const temps = [...tlA.points, ...tlB.points].map((p) => p.tHot)
  const yDomain: [number, number] = [Math.floor(Math.min(evA.ambientC, ...temps) - 2), Math.ceil(Math.max(...temps, 55) + 2)]
  const pick = (key: 'a' | 'b', id: string) => {
    const next = new URLSearchParams(params)
    next.set(key, id)
    setParams(next, { replace: true })
  }

  return (
    <Panel title="Design Duel: same mission, same clock" right={<span className="text-xs text-muted">{evA.app.name} · {evA.ambientC} °C</span>}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <DesignSelect value={a} onChange={(id) => pick('a', id)} order={order} designs={designs} />
          <span className="font-semibold text-muted">vs</span>
          <DesignSelect value={b} onChange={(id) => pick('b', id)} order={order} designs={designs} />
        </div>
        <ClockControls clock={clock} />
        <Scoreboard a={evA} b={evB} tlA={tlA} tlB={tlB} t={clock.t} />
        <div className="grid gap-5 xl:grid-cols-2">
          {[{ ev: evA, tl: tlA, id: a }, { ev: evB, tl: tlB, id: b }].map(({ ev, tl, id }) => (
            <div key={id} className="min-w-0 rounded-lg border-2 p-3" style={{ borderColor: designColor(id, order.indexOf(id)) }}>
              <div className="mb-2 text-sm font-semibold" style={{ color: designColor(id, order.indexOf(id)) }}>{ev.design.name}</div>
              <MissionPlayer ev={ev} clock={clock} tl={tl} compact yDomain={yDomain} />
            </div>
          ))}
        </div>
      </div>
    </Panel>
  )
}

function Scoreboard({ a, b, tlA, tlB, t }: { a: Evaluation; b: Evaluation; tlA: MissionTimeline; tlB: MissionTimeline; t: number }) {
  const cells = a.requirements.map((ra) => {
    const rb = b.requirements.find((x) => x.def.id === ra.def.id)!
    const decided = t >= Math.max(momentOf(ra.def.id, tlA), momentOf(ra.def.id, tlB)) - 1e-6
    let winner: 'a' | 'b' | 'tie' = 'tie'
    if (Math.abs(ra.margin - rb.margin) > 0.005) winner = ra.margin > rb.margin ? 'a' : 'b'
    return { id: ra.def.id, decided, winner, sa: ra.status, sb: rb.status }
  })
  const winsA = cells.filter((c) => c.decided && c.winner === 'a').length
  const winsB = cells.filter((c) => c.decided && c.winner === 'b').length
  return (
    <div className="rounded-lg border border-line p-3">
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="font-semibold">{a.design.name} <span className="tnum">{winsA}</span></span>
        <span className="text-xs text-muted">winner per requirement, revealed when the day decides it</span>
        <span className="font-semibold"><span className="tnum">{winsB}</span> {b.design.name}</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
        {cells.map((c) => (
          <div key={c.id} className={`rounded border px-1.5 py-1 text-center text-[11px] ${c.decided ? 'border-line bg-panel' : 'border-dashed border-line text-muted'}`}>
            <div className="font-semibold">{c.id}</div>
            {c.decided ? (
              <div className="mt-0.5">
                <span className={STATUS_META[c.sa].text}>{STATUS_META[c.sa].icon}</span>
                <span className="mx-1 font-semibold">{c.winner === 'tie' ? '=' : c.winner === 'a' ? '◀' : '▶'}</span>
                <span className={STATUS_META[c.sb].text}>{STATUS_META[c.sb].icon}</span>
              </div>
            ) : (
              <div className="mt-0.5">…</div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function DesignSelect({ value, onChange, order, designs }: { value: string; onChange: (id: string) => void; order: string[]; designs: Record<string, { name: string }> }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className="h-8 rounded border border-line bg-panel px-2 text-xs font-medium">
      {order.map((id) => <option key={id} value={id}>{designs[id].name}</option>)}
    </select>
  )
}
