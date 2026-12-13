/** Small colour helpers for the pack views. Sequential and diverging ramps that read in light theme. */
type RGB = [number, number, number]

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const toHex = (c: RGB) => `#${c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('')}`

function ramp(stops: string[], t: number): string {
  const x = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0)) * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(x))
  const f = x - i
  const a = hex(stops[i])
  const b = hex(stops[i + 1])
  return toHex([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f])
}

export const HEAT = ['#fff4d6', '#fdd38a', '#f59f55', '#de5a3a', '#a8233a', '#5e0f2c']
export const BLUES = ['#eef4fb', '#c4d9f1', '#8db6e3', '#4f86c9', '#22579f', '#123566']
/** green (safe) → amber → red (over the limit) */
export const SAFETY = ['#1b7a50', '#8cbf6a', '#f2d16b', '#ef8a3c', '#c23b14']

export const heatColor = (t: number) => ramp(HEAT, t)
export const blueColor = (t: number) => ramp(BLUES, t)
export const safetyColor = (t: number) => ramp(SAFETY, t)

/** Text colour that stays readable on top of a fill. */
export function inkOn(fill: string): string {
  const [r, g, b] = hex(fill)
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#13202e' : '#ffffff'
}
