import { useEffect, useRef } from 'react'
import { useNavigation, useSearchParams } from 'react-router'
import { LENSES, useDesignStore, type Lens } from './designStore'

/**
 * Keeps the shareable state in the URL (?d=B&amb=35) so a copied link opens the same view.
 */
export function useUrlSync() {
  const [params, setParams] = useSearchParams()
  // While a (lazy) page is loading, don't touch the URL, or we would cancel that navigation.
  const navState = useNavigation().state
  const selectedId = useDesignStore((s) => s.selectedId)
  const ambientC = useDesignStore((s) => s.ambientC)
  const lens = useDesignStore((s) => s.lens)
  const hydrated = useRef(false)

  // URL -> store, once on load
  useEffect(() => {
    if (hydrated.current) return
    hydrated.current = true
    const { select, setAmbient, setLens } = useDesignStore.getState()
    const d = params.get('d')
    const amb = Number(params.get('amb'))
    const l = params.get('lens') as Lens | null
    if (d) select(d)
    if (params.has('amb') && Number.isFinite(amb)) setAmbient(amb)
    if (l && LENSES.includes(l)) setLens(l)
  }, [params])

  // store -> URL (skip the very first run so the URL we just read is not overwritten)
  const firstWrite = useRef(true)
  useEffect(() => {
    if (firstWrite.current) {
      firstWrite.current = false
      return
    }
    if (navState !== 'idle') return
    const next = new URLSearchParams(params)
    next.set('d', selectedId)
    next.set('amb', String(ambientC))
    next.set('lens', lens)
    if (next.toString() !== params.toString()) setParams(next, { replace: true })
  }, [selectedId, ambientC, lens, params, setParams, navState])
}
