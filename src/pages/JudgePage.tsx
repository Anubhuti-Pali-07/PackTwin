import { useEffect } from 'react'
import { startJudgeMode } from '../features/judge/startJudge'
import { useJudgeStore } from '../features/judge/judgeStore'

/** /judge starts the 3-minute flight (#13). The flight itself runs as an overlay on the real pages. */
export function JudgePage() {
  useEffect(() => {
    if (!useJudgeStore.getState().active) startJudgeMode()
  }, [])
  return <p className="p-8 text-center text-sm text-muted">Starting Judge Mode…</p>
}
