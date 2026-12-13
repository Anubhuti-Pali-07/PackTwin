import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

/** Icons a component can use on the contracts map. */
export type IconKind =
  | 'cell' | 'electrical' | 'thermal' | 'sensing' | 'protection' | 'charging'
  | 'mechanical' | 'cost' | 'vehicle' | 'rider' | 'operator' | 'custom'

export interface CustomNode {
  id: string // "x-…"
  label: string
  icon: IconKind
}

export interface CustomLink {
  id: string // "U1", "U2", …
  from: string
  to: string
  promise: string
}

interface ContractsState {
  /** Built-in components the user has hidden */
  hidden: string[]
  customNodes: CustomNode[]
  customLinks: CustomLink[]
  toggleHidden: (id: string) => void
  addNode: (label: string, icon: IconKind) => string
  removeNode: (id: string) => void
  addLink: (from: string, to: string, promise: string) => void
  removeLink: (id: string) => void
  reset: () => void
}

/** User edits to the contracts map (#17). Saved in this browser. */
export const useContractsStore = create<ContractsState>()(
  persist(
    (set, get) => ({
      hidden: [],
      customNodes: [],
      customLinks: [],
      toggleHidden: (id) => set((s) => ({ hidden: s.hidden.includes(id) ? s.hidden.filter((x) => x !== id) : [...s.hidden, id] })),
      addNode: (label, icon) => {
        const base = `x-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'part'}`
        let id = base
        let n = 2
        while (get().customNodes.some((c) => c.id === id)) id = `${base}-${n++}`
        set((s) => ({ customNodes: [...s.customNodes, { id, label: label.trim(), icon }] }))
        return id
      },
      removeNode: (id) => set((s) => ({ customNodes: s.customNodes.filter((c) => c.id !== id), customLinks: s.customLinks.filter((l) => l.from !== id && l.to !== id) })),
      addLink: (from, to, promise) => {
        let n = 1
        while (get().customLinks.some((l) => l.id === `U${n}`)) n++
        set((s) => ({ customLinks: [...s.customLinks, { id: `U${n}`, from, to, promise: promise.trim() || 'Custom promise' }] }))
      },
      removeLink: (id) => set((s) => ({ customLinks: s.customLinks.filter((l) => l.id !== id) })),
      reset: () => set({ hidden: [], customNodes: [], customLinks: [] }),
    }),
    { name: 'packtwin-contracts-v1', storage: createJSONStorage(() => localStorage) },
  ),
)

export const ICON_CHOICES: { value: IconKind; label: string }[] = [
  { value: 'custom', label: 'Generic part' },
  { value: 'cell', label: 'Cell' },
  { value: 'electrical', label: 'Electrical' },
  { value: 'thermal', label: 'Thermal' },
  { value: 'sensing', label: 'Sensor' },
  { value: 'protection', label: 'Electronics / BMS' },
  { value: 'charging', label: 'Charger / plug' },
  { value: 'mechanical', label: 'Mechanical / box' },
  { value: 'cost', label: 'Cost' },
  { value: 'vehicle', label: 'Vehicle' },
  { value: 'rider', label: 'Person' },
  { value: 'operator', label: 'Building / station' },
]
