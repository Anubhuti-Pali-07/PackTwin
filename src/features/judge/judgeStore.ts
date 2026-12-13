import { create } from 'zustand'
import type { Design } from '../../engine/types'
import type { Lens } from '../../store/designStore'

export interface JudgeSnapshot {
  designs: Record<string, Design>
  order: string[]
  selectedId: string
  ambientC: number
  lens: Lens
  cityId: string | null
  monthIndex: number | null
  path: string
}

interface JudgeState {
  active: boolean
  playing: boolean
  stop: number
  elapsed: number // seconds into the current stop
  snapshot: JudgeSnapshot | null
  start: (snapshot: JudgeSnapshot) => void
  setStop: (i: number) => void
  tick: (dt: number) => void
  setPlaying: (p: boolean) => void
  end: () => void
}

export const useJudgeStore = create<JudgeState>()((set) => ({
  active: false,
  playing: false,
  stop: 0,
  elapsed: 0,
  snapshot: null,
  start: (snapshot) => set({ active: true, playing: true, stop: 0, elapsed: 0, snapshot }),
  setStop: (stop) => set({ stop, elapsed: 0 }),
  tick: (dt) => set((s) => ({ elapsed: s.elapsed + dt })),
  setPlaying: (playing) => set({ playing }),
  end: () => set({ active: false, playing: false, stop: 0, elapsed: 0 }),
}))
