import { Num } from '../../components/Num'
import { useEvaluation } from '../../store/useEvaluation'

/** #21 ₹ per km meter: always visible, updates live, click opens its receipt. */
export function CostMeter() {
  const ev = useEvaluation()
  const v = ev.values['cost.operatorMetric']
  return (
    <div className="text-right leading-tight" title="Operator cost per km: battery wear + charging energy">
      <div className="text-[10px] font-medium uppercase tracking-wide text-muted">Cost per km</div>
      <div className="text-sm font-semibold">
        <Num v={v} format={(n) => `₹${n.toFixed(2)}`} showUnit={false} />
        <span className="ml-0.5 text-xs font-normal text-muted">/km</span>
      </div>
    </div>
  )
}
