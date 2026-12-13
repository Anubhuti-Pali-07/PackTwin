/**
 * #18 India Climate Map. APPROXIMATE monthly mean daily maximum temperatures (°C).
 * These are rounded planning values, not an official dataset: check them against
 * IMD climatological normals for your cities before the demo, then update `source`.
 */
export interface City {
  id: string
  name: string
  lat: number
  lon: number
  /** Hilly terrain: more time at peak power */
  hilly: boolean
  maxTempC: number[] // Jan..Dec
}

export const CLIMATE_SOURCE = 'Approximate monthly mean daily maximum, rounded. Verify against IMD normals.'

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const CITIES: City[] = [
  { id: 'delhi', name: 'Delhi', lat: 28.6, lon: 77.2, hilly: false, maxTempC: [21, 24, 30, 36, 40, 39, 35, 34, 34, 33, 28, 23] },
  { id: 'jaipur', name: 'Jaipur', lat: 26.9, lon: 75.8, hilly: false, maxTempC: [22, 26, 32, 37, 40, 39, 34, 32, 33, 33, 29, 24] },
  { id: 'ahmedabad', name: 'Ahmedabad', lat: 23.0, lon: 72.6, hilly: false, maxTempC: [28, 31, 36, 40, 41, 38, 33, 32, 34, 35, 32, 29] },
  { id: 'nagpur', name: 'Nagpur', lat: 21.1, lon: 79.1, hilly: false, maxTempC: [29, 32, 37, 41, 43, 38, 31, 30, 32, 32, 30, 28] },
  { id: 'kolkata', name: 'Kolkata', lat: 22.6, lon: 88.4, hilly: false, maxTempC: [26, 29, 34, 36, 36, 34, 32, 32, 32, 32, 30, 27] },
  { id: 'jamshedpur', name: 'Jamshedpur', lat: 22.8, lon: 86.2, hilly: false, maxTempC: [25, 29, 35, 38, 38, 35, 32, 31, 32, 31, 29, 26] },
  { id: 'guwahati', name: 'Guwahati', lat: 26.1, lon: 91.7, hilly: true, maxTempC: [24, 27, 30, 31, 31, 32, 32, 32, 32, 30, 28, 25] },
  { id: 'mumbai', name: 'Mumbai', lat: 19.1, lon: 72.9, hilly: false, maxTempC: [31, 31, 33, 33, 34, 32, 30, 30, 31, 33, 33, 32] },
  { id: 'hyderabad', name: 'Hyderabad', lat: 17.4, lon: 78.5, hilly: false, maxTempC: [29, 32, 35, 38, 39, 34, 30, 30, 30, 30, 29, 28] },
  { id: 'bengaluru', name: 'Bengaluru', lat: 13.0, lon: 77.6, hilly: false, maxTempC: [27, 30, 32, 34, 33, 29, 28, 28, 28, 28, 27, 26] },
  { id: 'chennai', name: 'Chennai', lat: 13.1, lon: 80.3, hilly: false, maxTempC: [29, 31, 33, 35, 38, 37, 35, 34, 34, 32, 29, 29] },
]

export function getCity(id: string): City | undefined {
  return CITIES.find((c) => c.id === id)
}

/** Duty profile change for a city: hilly cities spend more time at peak power. */
export const HILLY_PEAK_FACTOR = 1.5
