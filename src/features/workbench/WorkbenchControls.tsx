import { listCells } from '../../data/cells'
import type { Cooling, Design, SensorLayout } from '../../engine/types'
import { useDesignStore } from '../../store/designStore'
import { Segmented } from '../../components/ui'
import { Group, NumberField, SelectField } from './fields'

const C = {
  cell: '#2f6fa8',
  electrical: '#1f5fbf',
  thermal: '#c23b14',
  sensing: '#6b4fa8',
  protection: '#a5660b',
  charging: '#1b7a50',
}

/** E2 Workbench: one screen to set cell, S×P, cooling, sensing, protection and charging. */
export function WorkbenchControls() {
  const design = useDesignStore((s) => s.designs[s.selectedId])
  const update = useDesignStore((s) => s.updateDesign)
  const set = (patch: Partial<Design>) => update(design.id, patch)
  useDesignStore((s) => s.customCells) // re-render when BYO cells change
  const cells = listCells()
  const cell = cells.find((c) => c.id === design.cellId)!

  return (
    <div className="space-y-4">
      <Group title="Cell" color={C.cell}>
        <SelectField label="Cell" value={design.cellId} onChange={(cellId) => set({ cellId })} options={cells.map((c) => ({ value: c.id, label: c.name }))} />
        <div className="grid grid-cols-3 gap-2 text-[11px] text-muted">
          <span>{cell.capacityAh} Ah · {cell.nominalV} V</span>
          <span>{cell.continuousCurrentA} A cont.</span>
          <span>{cell.pulseCurrentA} A / {cell.pulseDurationS} s</span>
        </div>
      </Group>

      <Group title="Electrical" color={C.electrical}>
        <NumberField label="Series (S)" value={design.series} min={10} max={20} onChange={(series) => set({ series })} unit="cells" />
        <NumberField label="Parallel (P)" value={design.parallel} min={1} max={12} onChange={(parallel) => set({ parallel })} unit="cells" />
      </Group>

      <Group title="Thermal" color={C.thermal}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium">Cooling</span>
          <Segmented<Cooling>
            label="Cooling"
            value={design.cooling}
            onChange={(cooling) => set({ cooling })}
            options={[
              { value: 'natural', label: 'Natural' },
              { value: 'al-spreader', label: 'Al spreader' },
              { value: 'forced-air', label: 'Forced air' },
            ]}
          />
        </div>
      </Group>

      <Group title="Sensing" color={C.sensing}>
        <NumberField label="NTC sensors" value={design.sensorCount} min={1} max={12} onChange={(sensorCount) => set({ sensorCount })} unit="pcs" />
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium">Layout</span>
          <Segmented<SensorLayout>
            label="Sensor layout"
            value={design.sensorLayout}
            onChange={(sensorLayout) => set({ sensorLayout })}
            options={[
              { value: 'edge', label: 'Edge' },
              { value: 'distributed', label: 'Distributed' },
            ]}
          />
        </div>
      </Group>

      <Group title="Protection" color={C.protection}>
        <NumberField label="BMS current limit" value={design.bmsCurrentLimitA} min={40} max={250} step={5} onChange={(bmsCurrentLimitA) => set({ bmsCurrentLimitA })} unit="A" />
        <NumberField label="Charge-start limit" value={design.chargeStartLimitC} min={35} max={55} onChange={(chargeStartLimitC) => set({ chargeStartLimitC })} unit="°C" />
      </Group>

      <Group title="Charging" color={C.charging}>
        <NumberField label="Charger power" value={design.chargerPowerW} min={300} max={3000} step={50} onChange={(chargerPowerW) => set({ chargerPowerW })} unit="W" />
      </Group>
    </div>
  )
}
