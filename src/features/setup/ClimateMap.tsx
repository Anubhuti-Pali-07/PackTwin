import { CITIES, CLIMATE_SOURCE, MONTHS } from '../../data/climate'
import { useDesignStore } from '../../store/designStore'
import { heatColor, inkOn } from '../pack/colorScale'

const LAT = [8, 32]
const LON = [68, 94]
// Labels drawn on the left for cities that sit close to a neighbour
const LABEL_LEFT = new Set(['jamshedpur', 'bengaluru'])

/**
 * #18 India Climate Map: pick a city and month; ambient and duty profile are set automatically.
 * Cities are placed by latitude/longitude on a plain grid (no border outline is drawn).
 */
export function ClimateMap() {
  const cityId = useDesignStore((s) => s.cityId)
  const monthIndex = useDesignStore((s) => s.monthIndex)
  const ambientC = useDesignStore((s) => s.ambientC)
  const setCityMonth = useDesignStore((s) => s.setCityMonth)
  const month = monthIndex ?? 4
  const W = 300
  const H = 300
  const px = (lon: number) => ((lon - LON[0]) / (LON[1] - LON[0])) * (W - 40) + 20
  const py = (lat: number) => H - (((lat - LAT[0]) / (LAT[1] - LAT[0])) * (H - 40) + 20)
  const color = (t: number) => heatColor((t - 20) / 25)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Month">
        {MONTHS.map((m, i) => (
          <button key={m} role="radio" aria-checked={month === i} onClick={() => setCityMonth(cityId ?? 'delhi', i)} className={`rounded px-2 py-0.5 text-xs ${month === i ? 'bg-ink text-white' : 'bg-canvas text-muted hover:text-ink'}`}>{m}</button>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[300px] rounded-lg border border-line bg-canvas" role="img" aria-label="Cities placed by latitude and longitude">
          {[10, 15, 20, 25, 30].map((lat) => <line key={lat} x1={10} x2={W - 10} y1={py(lat)} y2={py(lat)} stroke="var(--color-line)" strokeDasharray="2 4" />)}
          {[70, 75, 80, 85, 90].map((lon) => <line key={lon} y1={10} y2={H - 10} x1={px(lon)} x2={px(lon)} stroke="var(--color-line)" strokeDasharray="2 4" />)}
          {CITIES.map((c) => {
            const t = c.maxTempC[month]
            const on = c.id === cityId
            return (
              <g key={c.id} onClick={() => setCityMonth(c.id, month)} style={{ cursor: 'pointer' }}>
                <circle cx={px(c.lon)} cy={py(c.lat)} r={on ? 13 : 10} fill={color(t)} stroke={on ? '#13202e' : '#fff'} strokeWidth={on ? 2.5 : 1.5} />
                <text x={px(c.lon)} y={py(c.lat) + 3.5} textAnchor="middle" fontSize={8.5} fontWeight={700} fill={inkOn(color(t))}>{t}</text>
                <text x={px(c.lon) + (LABEL_LEFT.has(c.id) ? -15 : 15)} y={py(c.lat) + (LABEL_LEFT.has(c.id) ? 14 : 3.5)} textAnchor={LABEL_LEFT.has(c.id) ? 'end' : 'start'} fontSize={10} fontWeight={on ? 700 : 500} fill="var(--color-ink)">{c.name}</text>
                <title>{`${c.name}, ${MONTHS[month]}: ${t} °C mean daily max${c.hilly ? ' · hilly' : ''}`}</title>
              </g>
            )
          })}
        </svg>
        <div className="min-w-0 overflow-x-auto">
          <table className="text-[11px]">
            <thead>
              <tr>
                <th />
                {MONTHS.map((m) => <th key={m} className="px-0.5 font-medium text-muted">{m[0]}</th>)}
              </tr>
            </thead>
            <tbody>
              {CITIES.map((c) => (
                <tr key={c.id}>
                  <td className={`pr-2 ${c.id === cityId ? 'font-semibold' : ''}`}>{c.name}{c.hilly ? ' ⛰' : ''}</td>
                  {c.maxTempC.map((t, i) => (
                    <td key={i} className="p-0.5">
                      <button
                        onClick={() => setCityMonth(c.id, i)}
                        title={`${c.name}, ${MONTHS[i]}: ${t} °C`}
                        className={`h-6 w-7 rounded text-[10px] font-semibold ${c.id === cityId && i === monthIndex ? 'ring-2 ring-ink' : ''}`}
                        style={{ background: color(t), color: inkOn(color(t)) }}
                      >
                        {t}
                      </button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-sm">
            {cityId ? (
              <>Now: <span className="font-semibold">{CITIES.find((c) => c.id === cityId)?.name}, {MONTHS[monthIndex ?? 0]}</span> → ambient set to <span className="font-semibold">{ambientC} °C</span>{CITIES.find((c) => c.id === cityId)?.hilly ? ', hilly terrain: 1.5× more time at peak power' : ''}.</>
            ) : (
              <>Pick a city and month. The ambient (now {ambientC} °C) and duty profile follow automatically.</>
            )}
          </p>
          <p className="mt-1 text-[11px] text-muted">{CLIMATE_SOURCE}</p>
        </div>
      </div>
    </div>
  )
}
