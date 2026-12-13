import { useMemo } from 'react'
import { evaluate } from '../engine/evaluate'
import { trustSummary, type TrustSummary } from '../engine/trust'
import type { Application, Calibration, Design, Evaluation } from '../engine/types'
import { effectiveApp, useDesignStore } from './designStore'

/**
 * Results are derived, never stored. The cache is keyed on the design object, ambient,
 * application, calibration and age, so many components can share one engine run.
 */
const cache = new WeakMap<Design, Map<string, Evaluation>>()
const runTimes = new WeakMap<Evaluation, number>()

export interface EvalContext {
  app: Application
  calibration: Calibration | null
  ageYears?: number
}

export function getEvaluation(design: Design, ambientC: number, ctx: EvalContext): Evaluation {
  let byKey = cache.get(design)
  if (!byKey) {
    byKey = new Map()
    cache.set(design, byKey)
  }
  const key = `${ambientC}|${ctx.app.id}:${ctx.app.peakFraction}|${ctx.calibration?.date ?? '-'}|${ctx.ageYears ?? 0}`
  let ev = byKey.get(key)
  if (!ev) {
    const t0 = performance.now()
    ev = evaluate(design, ambientC, { app: ctx.app, calibration: ctx.calibration, ageYears: ctx.ageYears })
    runTimes.set(ev, performance.now() - t0)
    byKey.set(key, ev)
  }
  return ev
}

/** How long the engine took to produce this evaluation (proof for the < 300 ms re-run target). */
export function runTimeMs(ev: Evaluation): number {
  return runTimes.get(ev) ?? 0
}

/** Current application (template + city) and calibration from the store. */
export function useEvalContext(): EvalContext {
  const applicationId = useDesignStore((s) => s.applicationId)
  const cityId = useDesignStore((s) => s.cityId)
  const calibration = useDesignStore((s) => s.calibration)
  const app = effectiveApp(applicationId, cityId)
  return useMemo(() => ({ app, calibration }), [app, calibration])
}

export function evalContextNow(): EvalContext {
  const s = useDesignStore.getState()
  return { app: effectiveApp(s.applicationId, s.cityId), calibration: s.calibration }
}

/** Evaluation of one design (the selected one by default) at the current ambient. */
export function useEvaluation(designId?: string, opts: { ageYears?: number; ambientC?: number } = {}): Evaluation {
  const design = useDesignStore((s) => s.designs[designId ?? s.selectedId] ?? s.designs[s.selectedId])
  const storeAmbient = useDesignStore((s) => s.ambientC)
  const ctx = useEvalContext()
  return getEvaluation(design, opts.ambientC ?? storeAmbient, { ...ctx, ageYears: opts.ageYears })
}

export function useTrust(designId?: string): TrustSummary {
  return trustSummary(useEvaluation(designId))
}
