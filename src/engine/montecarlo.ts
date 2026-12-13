/**
 * E5 Cell-variation Monte Carlo. Pure function so it runs in a Web Worker and in tests.
 * Each pack: S series groups × P cells; cell capacity ~ Normal(mean, spread).
 * A series string is limited by its weakest parallel group.
 */
export interface MonteCarloInput {
  series: number
  parallel: number
  cellAh: number
  cellV: number
  dod: number
  spreadPct: number
  samples: number
  seed?: number
}

export interface MonteCarloResult {
  energies: number[]
  ideal: number
  mean: number
  /** 5th percentile: 95 % of packs deliver at least this */
  p95: number
  lossP95: number
  min: number
  max: number
}

/** Small seeded PRNG so results are repeatable on every run and in the demo. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function normal(rand: () => number): number {
  let u = 0
  while (u === 0) u = rand()
  const v = rand()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

export function runMonteCarlo(inp: MonteCarloInput): MonteCarloResult {
  const rand = mulberry32(inp.seed ?? 42)
  const sd = (inp.spreadPct / 100) * inp.cellAh
  const packV = inp.series * inp.cellV
  const energies: number[] = new Array(inp.samples)
  for (let k = 0; k < inp.samples; k++) {
    let minGroup = Infinity
    for (let s = 0; s < inp.series; s++) {
      let group = 0
      for (let p = 0; p < inp.parallel; p++) group += Math.max(0.5 * inp.cellAh, inp.cellAh + sd * normal(rand))
      if (group < minGroup) minGroup = group
    }
    energies[k] = packV * minGroup * inp.dod
  }
  const sorted = [...energies].sort((a, b) => a - b)
  const ideal = packV * inp.parallel * inp.cellAh * inp.dod
  const p95 = sorted[Math.floor(0.05 * (sorted.length - 1))]
  const mean = energies.reduce((a, b) => a + b, 0) / energies.length
  return { energies, ideal, mean, p95, lossP95: ideal - p95, min: sorted[0], max: sorted[sorted.length - 1] }
}

export interface Bin {
  x0: number
  x1: number
  mid: number
  count: number
}

export function histogram(values: number[], bins = 30): Bin[] {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const w = (max - min) / bins || 1
  const out: Bin[] = Array.from({ length: bins }, (_, i) => ({ x0: min + i * w, x1: min + (i + 1) * w, mid: min + (i + 0.5) * w, count: 0 }))
  for (const v of values) out[Math.min(bins - 1, Math.floor((v - min) / w))].count++
  return out
}

/** p95 loss (% of ideal) for P = 1..maxP at the same spread: shows why more parallel cells average out spread. */
export function parallelSweep(inp: Omit<MonteCarloInput, 'parallel'>, maxP = 10): { parallel: number; lossPct: number }[] {
  const out: { parallel: number; lossPct: number }[] = []
  for (let P = 1; P <= maxP; P++) {
    const r = runMonteCarlo({ ...inp, parallel: P, samples: Math.min(inp.samples, 2000) })
    out.push({ parallel: P, lossPct: (r.lossP95 / r.ideal) * 100 })
  }
  return out
}
