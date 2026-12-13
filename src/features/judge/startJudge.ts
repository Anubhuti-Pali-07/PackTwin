import { useDesignStore } from '../../store/designStore'
import { useJudgeStore } from './judgeStore'

/** Starts the flight from the current state (and remembers it, so Exit restores everything). */
export function startJudgeMode() {
  const s = useDesignStore.getState()
  useJudgeStore.getState().start({
    designs: s.designs, order: s.order, selectedId: s.selectedId, ambientC: s.ambientC, lens: s.lens,
    cityId: s.cityId, monthIndex: s.monthIndex, path: window.location.pathname + window.location.search,
  })
}
