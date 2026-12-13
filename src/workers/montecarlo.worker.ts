/// <reference lib="webworker" />
import { histogram, parallelSweep, runMonteCarlo, type MonteCarloInput } from '../engine/montecarlo'

export interface McRequest {
  id: number
  input: MonteCarloInput
}

/** E5 runs here so 5,000 packs never block the page. */
self.onmessage = (e: MessageEvent<McRequest>) => {
  const { id, input } = e.data
  const t0 = performance.now()
  const r = runMonteCarlo(input)
  const bins = histogram(r.energies, 32)
  const sweep = parallelSweep(input, 10)
  const { energies: _drop, ...summary } = r
  self.postMessage({ id, summary, bins, sweep, ms: performance.now() - t0 })
}
