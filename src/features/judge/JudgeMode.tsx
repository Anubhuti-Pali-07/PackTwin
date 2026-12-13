import { useCallback, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { useDesignStore } from '../../store/designStore'
import { useJudgeStore } from './judgeStore'
import { CRITERIA, STOPS, TOTAL_SECONDS } from './stops'

/** #13 Judge Mode: runs the stops on a timer; play, pause, skip; works without anyone touching anything. */
export function JudgeMode() {
  const navigate = useNavigate()
  const { active, playing, stop, elapsed, tick, setStop, setPlaying, end, snapshot } = useJudgeStore()
  const done = useRef<Set<string>>(new Set())
  const nav = useCallback((to: string) => navigate(to), [navigate])

  // run actions whose time has come
  useEffect(() => {
    if (!active) return
    const s = STOPS[stop]
    s.actions.forEach((a, i) => {
      const key = `${stop}:${i}`
      if (elapsed >= a.at && !done.current.has(key)) {
        done.current.add(key)
        a.run?.(nav)
      }
    })
    if (elapsed >= s.duration) {
      if (stop < STOPS.length - 1) setStop(stop + 1)
      else setPlaying(false)
    }
  }, [active, stop, elapsed, nav, setStop, setPlaying])

  // clock
  useEffect(() => {
    if (!active || !playing) return
    let last = performance.now()
    const id = window.setInterval(() => {
      const now = performance.now()
      tick((now - last) / 1000)
      last = now
    }, 100)
    return () => window.clearInterval(id)
  }, [active, playing, tick])

  useEffect(() => {
    if (!active) done.current.clear()
  }, [active])

  if (!active) return null

  const s = STOPS[stop]
  const caption = [...s.actions].reverse().find((a) => a.caption && a.at <= elapsed)?.caption ?? s.actions[0].caption
  const before = STOPS.slice(0, stop).reduce((n, x) => n + x.duration, 0)
  const total = Math.min(TOTAL_SECONDS, before + elapsed)
  const mmss = (x: number) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`

  const jump = (i: number) => {
    // mark earlier actions of the target stop as not yet run
    for (const k of [...done.current]) if (k.startsWith(`${i}:`)) done.current.delete(k)
    setStop(i)
  }
  const exit = () => {
    end()
    const st = useDesignStore.getState()
    st.closeReceipt()
    st.closeNegotiator()
    if (snapshot) {
      navigate(snapshot.path.startsWith('/judge') ? '/workbench' : snapshot.path)
      setTimeout(() => useDesignStore.setState({ designs: snapshot.designs, order: snapshot.order, selectedId: snapshot.selectedId, ambientC: snapshot.ambientC, lens: snapshot.lens, cityId: snapshot.cityId, monthIndex: snapshot.monthIndex, rippleFrom: null }), 120)
    }
  }

  return (
    <div className="no-print fixed inset-x-0 bottom-0 z-[60] border-t border-ink/20 bg-ink text-white shadow-2xl" role="region" aria-label="Judge mode">
      <div className="mx-auto max-w-[1400px] px-4 py-3">
        <div className="flex gap-1" aria-label="Progress by judging criterion">
          {STOPS.map((x, i) => {
            const fill = i < stop ? 100 : i === stop ? Math.min(100, (elapsed / x.duration) * 100) : 0
            return (
              <button key={x.criterion} onClick={() => jump(i)} title={CRITERIA[x.criterion]} className="group flex-1 text-left" style={{ flexGrow: x.duration }}>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/20"><div className="h-full bg-[#7fb0ff]" style={{ width: `${fill}%` }} /></div>
                <div className={`mt-1 truncate text-[10px] font-semibold ${i === stop ? 'text-white' : 'text-white/55 group-hover:text-white/80'}`}>{x.criterion} · {CRITERIA[x.criterion]}</div>
              </button>
            )
          })}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 text-sm leading-snug" aria-live="polite" data-testid="judge-caption">{caption}</p>
          <div className="flex items-center gap-1.5">
            <span className="tnum mr-2 text-xs text-white/70">{mmss(total)} / {mmss(TOTAL_SECONDS)}</span>
            <button onClick={() => stop > 0 && jump(stop - 1)} className="rounded bg-white/10 px-2 py-1 text-xs hover:bg-white/20" aria-label="Previous stop">◀</button>
            <button onClick={() => setPlaying(!playing)} className="rounded bg-white px-3 py-1 text-xs font-semibold text-ink" data-testid="judge-play">{playing ? '❚❚ Pause' : '▶ Play'}</button>
            <button onClick={() => stop < STOPS.length - 1 && jump(stop + 1)} className="rounded bg-white/10 px-2 py-1 text-xs hover:bg-white/20" aria-label="Skip stop">▶▶</button>
            <button onClick={exit} className="ml-1 rounded bg-white/10 px-2 py-1 text-xs hover:bg-white/20">Exit</button>
          </div>
        </div>
      </div>
    </div>
  )
}
