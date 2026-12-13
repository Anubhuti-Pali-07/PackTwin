import { useMemo } from 'react'
import { missionTimeline, type MissionTimeline } from '../../engine/mission'
import type { Evaluation } from '../../engine/types'

export function useTimeline(ev: Evaluation): MissionTimeline {
  return useMemo(() => missionTimeline(ev), [ev])
}
