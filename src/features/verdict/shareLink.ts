import { getCell, isBuiltInCell } from '../../data/cells'
import { INITIAL_DESIGNS } from '../../data/designs'
import type { Cell, Design } from '../../engine/types'
import { useDesignStore } from '../../store/designStore'

const encode = (o: unknown) => {
  const bytes = new TextEncoder().encode(JSON.stringify(o))
  let bin = ''
  bytes.forEach((b) => (bin += String.fromCharCode(b)))
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
export const decode = <T,>(s: string): T => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))))
}

/** Link that reopens this exact design on another device (variants and BYO cells travel in the URL). */
export function shareUrl(design: Design, ambientC: number, applicationId: string): string {
  const u = new URL(`${window.location.origin}/verdict/${encodeURIComponent(design.id)}`)
  u.searchParams.set('amb', String(ambientC))
  u.searchParams.set('tpl', applicationId)
  if (!INITIAL_DESIGNS.some((d) => d.id === design.id && JSON.stringify(d) === JSON.stringify(design))) {
    const cell = isBuiltInCell(design.cellId) ? undefined : getCell(design.cellId)
    u.searchParams.set('design', encode({ design, cell }))
  }
  return u.toString()
}


/** Route loader for /verdict/:id: applies a shared link (template, ambient, packed design) before the page renders. */
export function applyVerdictLink(id: string, params: URLSearchParams): void {
  const s = useDesignStore.getState()
  const tpl = params.get('tpl')
  if (tpl) s.setApplication(tpl)
  const packed = params.get('design')
  if (packed) {
    try {
      const { design, cell } = decode<{ design: Design; cell?: Cell }>(packed)
      if (cell) s.addCustomCell(cell)
      const existing = s.designs[design.id]
      if (!existing || JSON.stringify(existing) !== JSON.stringify(design)) s.importDesign(design)
      else s.select(design.id)
    } catch {
      /* bad link: fall back to the id */
    }
  } else if (s.designs[id]) s.select(id)
  const amb = Number(params.get('amb'))
  if (params.has('amb') && Number.isFinite(amb)) s.setAmbient(amb)
}
