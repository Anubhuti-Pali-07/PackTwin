import type { Lens } from '../../store/designStore'

export const LENS_LABEL: Record<Lens, { label: string; what: string }> = {
  electrical: { label: 'Electrical', what: 'Current in each cell vs its rating' },
  thermal: { label: 'Thermal', what: 'Temperature of every cell and where the sensors are' },
  mechanical: { label: 'Mechanical', what: 'Mass of each part' },
  safety: { label: 'Safety', what: 'Margin to the temperature limit' },
  cost: { label: 'Cost', what: 'Cost of each part' },
}
