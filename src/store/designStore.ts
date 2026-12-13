import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { getCell, registerCell, unregisterCell } from '../data/cells'
import { getCity, HILLY_PEAK_FACTOR } from '../data/climate'
import { INITIAL_DESIGNS, RECOMMENDED_ID } from '../data/designs'
import { DEFAULT_TEMPLATE_ID, getTemplate } from '../data/templates'
import type { Application, Calibration, Cell, Design } from '../engine/types'

export const AMBIENT_MIN = 15
export const AMBIENT_MAX = 50
export const SWEEP_MIN = 25
export const DEFAULT_AMBIENT = 35

export type Lens = 'electrical' | 'thermal' | 'mechanical' | 'safety' | 'cost'
export const LENSES: Lens[] = ['electrical', 'thermal', 'mechanical', 'safety', 'cost']
export type Persona = 'student' | 'engineer' | 'judge' | 'decision'

export interface ReceiptTarget {
  designId: string
  valueId: string
  requirementId?: string
  ageYears?: number
}

/** What the Negotiator (#2) is trying to fix: a requirement id (R1..R8) or a contract id (C1..C12). */
export interface NegotiatorTarget {
  designId: string
  key: string
}

interface Snapshot {
  designs: Record<string, Design>
  order: string[]
  selectedId: string
}

interface DesignState {
  designs: Record<string, Design>
  order: string[]
  selectedId: string
  ambientC: number
  applicationId: string
  cityId: string | null
  monthIndex: number | null
  calibration: Calibration | null
  customCells: Cell[]
  lens: Lens
  learnMode: boolean
  persona: Persona | null

  receipt: ReceiptTarget | null
  receiptHistory: ReceiptTarget[]
  negotiator: NegotiatorTarget | null

  /** Impact Ripple (#1): state before the current burst of edits */
  rippleFrom: { design: Design; ambientC: number } | null
  rippleSeq: number
  lastEditAt: number

  history: Snapshot[]

  select: (id: string) => void
  setAmbient: (c: number) => void
  updateDesign: (id: string, patch: Partial<Design>) => void
  resetDesign: (id: string) => void
  removeDesign: (id: string) => void
  createVariant: (baseId: string, patch: Partial<Design>, label: string) => string
  importDesign: (design: Design, ambientC?: number) => string
  undo: () => void

  setApplication: (id: string) => void
  setCityMonth: (cityId: string | null, monthIndex: number | null) => void
  setCalibration: (c: Calibration | null) => void
  addCustomCell: (c: Cell) => void
  removeCustomCell: (id: string) => void
  setLens: (l: Lens) => void
  setLearnMode: (on: boolean) => void
  setPersona: (p: Persona | null) => void

  openReceipt: (valueId: string, opts?: { designId?: string; requirementId?: string; ageYears?: number }) => void
  backReceipt: () => void
  closeReceipt: () => void
  openNegotiator: (key: string, designId?: string) => void
  closeNegotiator: () => void
}

const initialById = Object.fromEntries(INITIAL_DESIGNS.map((d) => [d.id, d]))
const clampAmbient = (c: number) => Math.min(AMBIENT_MAX, Math.max(AMBIENT_MIN, Math.round(c)))
const BURST_MS = 800

export const useDesignStore = create<DesignState>()(
  persist(
    (set, get) => {
      /** Save an undo point and a ripple "before" point, once per burst of edits (a slider drag is one burst). */
      const beginEdit = () => {
        const s = get()
        const now = Date.now()
        if (now - s.lastEditAt < BURST_MS) {
          set({ lastEditAt: now })
          return
        }
        set({
          lastEditAt: now,
          history: [...s.history.slice(-49), { designs: s.designs, order: s.order, selectedId: s.selectedId }],
          rippleFrom: { design: s.designs[s.selectedId], ambientC: s.ambientC },
          rippleSeq: s.rippleSeq + 1,
        })
      }

      return {
        designs: { ...initialById },
        order: INITIAL_DESIGNS.map((d) => d.id),
        selectedId: RECOMMENDED_ID,
        ambientC: DEFAULT_AMBIENT,
        applicationId: DEFAULT_TEMPLATE_ID,
        cityId: null,
        monthIndex: null,
        calibration: null,
        customCells: [],
        lens: 'thermal',
        learnMode: false,
        persona: null,
        receipt: null,
        receiptHistory: [],
        negotiator: null,
        rippleFrom: null,
        rippleSeq: 0,
        lastEditAt: 0,
        history: [],

        select: (id) => {
          if (get().designs[id]) set({ selectedId: id, rippleFrom: null })
        },

        setAmbient: (c) => {
          const v = clampAmbient(c)
          if (v === get().ambientC) return
          beginEdit()
          set({ ambientC: v, cityId: null, monthIndex: null })
        },

        updateDesign: (id, patch) => {
          const cur = get().designs[id]
          if (!cur) return
          beginEdit()
          set((s) => ({ designs: { ...s.designs, [id]: { ...cur, ...patch, id } } }))
        },

        resetDesign: (id) => {
          if (!initialById[id]) return
          beginEdit()
          set((s) => ({ designs: { ...s.designs, [id]: initialById[id] } }))
        },

        removeDesign: (id) => {
          if (initialById[id]) return
          beginEdit()
          set((s) => {
            const designs = { ...s.designs }
            delete designs[id]
            const order = s.order.filter((x) => x !== id)
            return { designs, order, selectedId: s.selectedId === id ? RECOMMENDED_ID : s.selectedId }
          })
        },

        createVariant: (baseId, patch, label) => {
          const s = get()
          const base = s.designs[baseId]
          let n = 2
          while (s.designs[`${baseId}-v${n}`]) n++
          const id = `${baseId}-v${n}`
          beginEdit()
          set({
            designs: { ...s.designs, [id]: { ...base, ...patch, id, name: `${base.name} v${n}`, description: `${base.name} + ${label}` } },
            order: [...s.order, id],
            selectedId: id,
            lastEditAt: 0,
          })
          return id
        },

        importDesign: (design, ambientC) => {
          const s = get()
          let id = design.id
          if (s.designs[id]) {
            let n = 2
            while (s.designs[`${design.id}-${n}`]) n++
            id = `${design.id}-${n}`
          }
          beginEdit()
          set({
            designs: { ...s.designs, [id]: { ...design, id, name: id === design.id ? design.name : `${design.name} (imported)` } },
            order: [...s.order, id],
            selectedId: id,
            ...(ambientC !== undefined ? { ambientC: clampAmbient(ambientC) } : {}),
          })
          return id
        },

        undo: () => {
          const s = get()
          const prev = s.history[s.history.length - 1]
          if (!prev) return
          set({ ...prev, history: s.history.slice(0, -1), rippleFrom: null, lastEditAt: 0 })
        },

        setApplication: (id) => set({ applicationId: getTemplate(id).id, rippleFrom: null }),

        setCityMonth: (cityId, monthIndex) => {
          const city = cityId ? getCity(cityId) : undefined
          if (city && monthIndex !== null) {
            beginEdit()
            set({ cityId, monthIndex, ambientC: clampAmbient(city.maxTempC[monthIndex]) })
          } else set({ cityId: null, monthIndex: null })
        },

        setCalibration: (c) => set({ calibration: c, rippleFrom: null }),

        addCustomCell: (c) => {
          registerCell(c)
          set((s) => ({ customCells: [...s.customCells.filter((x) => x.id !== c.id), c] }))
        },

        removeCustomCell: (id) => {
          const inUse = Object.values(get().designs).some((d) => d.cellId === id)
          if (inUse) return
          unregisterCell(id)
          set((s) => ({ customCells: s.customCells.filter((x) => x.id !== id) }))
        },

        setLens: (lens) => set({ lens }),
        setLearnMode: (learnMode) => set({ learnMode }),
        setPersona: (persona) => set({ persona, learnMode: persona === 'student' ? true : get().learnMode }),

        openReceipt: (valueId, opts) =>
          set((s) => {
            const next: ReceiptTarget = { designId: opts?.designId ?? s.selectedId, valueId, requirementId: opts?.requirementId, ageYears: opts?.ageYears }
            return { receipt: next, receiptHistory: s.receipt ? [...s.receiptHistory, s.receipt] : [] }
          }),
        backReceipt: () =>
          set((s) => {
            const hist = [...s.receiptHistory]
            const prev = hist.pop() ?? null
            return { receipt: prev, receiptHistory: hist }
          }),
        closeReceipt: () => set({ receipt: null, receiptHistory: [] }),
        openNegotiator: (key, designId) => set((s) => ({ negotiator: { key, designId: designId ?? s.selectedId }, receipt: null, receiptHistory: [] })),
        closeNegotiator: () => set({ negotiator: null }),
      }
    },
    {
      name: 'packtwin-state-v2',
      version: 2,
      storage: createJSONStorage(() => {
        try {
          return localStorage
        } catch {
          return undefined as unknown as Storage
        }
      }),
      partialize: (s) => ({
        designs: s.designs,
        order: s.order,
        selectedId: s.selectedId,
        ambientC: s.ambientC,
        applicationId: s.applicationId,
        cityId: s.cityId,
        monthIndex: s.monthIndex,
        calibration: s.calibration,
        customCells: s.customCells,
        lens: s.lens,
        learnMode: s.learnMode,
        persona: s.persona,
      }),
      onRehydrateStorage: () => (state) => {
        // BYO cells must be registered before any design that uses them is evaluated.
        state?.customCells.forEach(registerCell)
        if (state) {
          // Drop designs whose cell no longer exists (e.g. after editing data/cells.ts).
          for (const [id, d] of Object.entries(state.designs)) {
            try {
              getCell(d.cellId)
            } catch {
              delete state.designs[id]
              state.order = state.order.filter((x) => x !== id)
            }
          }
          if (!state.designs[state.selectedId]) state.selectedId = RECOMMENDED_ID
        }
      },
    },
  ),
)

export const isEdited = (d: Design) => {
  const orig = initialById[d.id]
  return !!orig && JSON.stringify(orig) !== JSON.stringify(d)
}

export const isVariant = (id: string) => !initialById[id]

/** Wipe everything saved in this browser and go back to the defaults. */
export function resetAllState() {
  try {
    localStorage.removeItem('packtwin-state-v2')
  } catch {
    /* ignore */
  }
  window.location.href = window.location.pathname
}

const appCache = new Map<string, Application>()
/** Template + city duty adjustment (#18), cached so the object identity is stable. */
export function effectiveApp(applicationId: string, cityId: string | null): Application {
  const tpl = getTemplate(applicationId)
  const city = cityId ? getCity(cityId) : undefined
  const key = `${tpl.id}|${city?.hilly ? 'hilly' : 'flat'}`
  let app = appCache.get(key)
  if (!app) {
    app = city?.hilly ? { ...tpl, peakFraction: tpl.peakFraction * HILLY_PEAK_FACTOR, name: `${tpl.name}, hilly city` } : tpl
    appCache.set(key, app)
  }
  return app
}
