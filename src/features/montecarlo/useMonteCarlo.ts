import { useEffect, useRef, useState } from 'react'
import { histogram, parallelSweep, runMonteCarlo, type Bin, type MonteCarloInput, type MonteCarloResult } from '../../engine/montecarlo'

export interface McOutput {
  key?: string
  summary: Omit<MonteCarloResult, 'energies'>
  bins: Bin[]
  sweep: { parallel: number; lossPct: number }[]
  ms: number
}

/** Runs the Monte Carlo in a Web Worker (falls back to the main thread if workers are unavailable). */
export function useMonteCarlo(input: MonteCarloInput): { data: McOutput | null; running: boolean } {
  const [data, setData] = useState<McOutput | null>(null)
  const workerRef = useRef<Worker | null>(null)
  const reqId = useRef(0)
  const key = JSON.stringify(input)

  useEffect(() => {
    try {
      workerRef.current = new Worker(new URL('../../workers/montecarlo.worker.ts', import.meta.url), { type: 'module' })
    } catch {
      workerRef.current = null
    }
    return () => workerRef.current?.terminate()
  }, [])

  useEffect(() => {
    const inp = JSON.parse(key) as MonteCarloInput
    const id = ++reqId.current
    const w = workerRef.current
    if (w) {
      const onMsg = (e: MessageEvent<McOutput & { id: number }>) => {
        if (e.data.id !== reqId.current) return
        setData({ ...e.data, key })
      }
      w.addEventListener('message', onMsg)
      w.postMessage({ id, input: inp })
      return () => w.removeEventListener('message', onMsg)
    }
    const timer = window.setTimeout(() => {
      const t0 = performance.now()
      const r = runMonteCarlo(inp)
      const { energies, ...summary } = r
      setData({ key, summary, bins: histogram(energies, 32), sweep: parallelSweep(inp, 10), ms: performance.now() - t0 })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [key])

  return { data, running: data?.key !== key }
}
