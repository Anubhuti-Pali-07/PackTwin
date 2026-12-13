import { useCallback, useEffect, useRef, useState } from 'react'

/** Judge Mode fires this to start a mission without anyone clicking. */
export const PLAY_MISSION_EVENT = 'packtwin:play-mission'

export interface MissionClock {
  t: number
  playing: boolean
  speed: number
  total: number
  play: () => void
  pause: () => void
  toggle: () => void
  seek: (t: number) => void
  setSpeed: (s: number) => void
}

/** Shared play/pause/scrub clock in mission minutes. `speed` = mission minutes per real second. */
export function useMissionClock(total: number, initialSpeed = 10): MissionClock {
  const [t, setT] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(initialSpeed)
  const last = useRef<number | null>(null)
  const raf = useRef<number | null>(null)

  useEffect(() => {
    if (!playing) {
      last.current = null
      return
    }
    const step = (now: number) => {
      if (last.current !== null) {
        const dt = (now - last.current) / 1000
        setT((prev) => {
          const next = prev + dt * speed
          if (next >= total) {
            setPlaying(false)
            return total
          }
          return next
        })
      }
      last.current = now
      raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current)
    }
  }, [playing, speed, total])

  const play = useCallback(() => {
    setT((prev) => (prev >= total ? 0 : prev))
    setPlaying(true)
  }, [total])
  const pause = useCallback(() => setPlaying(false), [])
  const toggle = useCallback(() => (playing ? pause() : play()), [playing, pause, play])

  useEffect(() => {
    const onPlay = () => {
      setT(0)
      setPlaying(true)
    }
    window.addEventListener(PLAY_MISSION_EVENT, onPlay)
    return () => window.removeEventListener(PLAY_MISSION_EVENT, onPlay)
  }, [])
  const seek = useCallback((x: number) => setT(Math.max(0, Math.min(total, x))), [total])

  return { t: Math.min(t, total), playing, speed, total, play, pause, toggle, seek, setSpeed }
}

export function formatClock(min: number): string {
  const h = Math.floor(min / 60)
  const m = Math.floor(min % 60)
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`
}
