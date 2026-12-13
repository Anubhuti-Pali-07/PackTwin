import { create } from 'zustand'

/** E9 Guided tour, kept only as a fallback (Judge Mode and onboarding replace it). */
interface TourState {
  open: boolean
  step: number
  start: () => void
  go: (i: number) => void
  close: () => void
}

export const useTourStore = create<TourState>()((set) => ({
  open: false,
  step: 0,
  start: () => set({ open: true, step: 0 }),
  go: (step) => set({ step }),
  close: () => set({ open: false }),
}))
