import { Edges, GizmoHelper, GizmoViewport, Grid, OrbitControls, Outlines, RoundedBox } from '@react-three/drei'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import type { Design } from '../../engine/types'
import { bmsBox, cellXZ, explodeOffset, MM, type PackDims, type PartKey } from './packGeometry'

/**
 * Real WebGL 3-D model of the pack (three.js through @react-three/fiber).
 * Every part is built from the design numbers in packGeometry.ts, so changing S, P, cell or cooling rebuilds the model.
 * Click a part: it gets a blue outline and every other part turns into a see-through outline (CAD "isolate").
 */

export type Mode = 'normal' | 'selected' | 'ghost'
export type CamView = 'iso' | 'top' | 'front' | 'side'

export interface CellInfo {
  x: number
  y: number
  T: number
  color: string
}

export interface PackModelProps {
  design: Design
  dims: PackDims
  cells: CellInfo[]
  sensors: { x: number; y: number; T: number }[]
  explode: number
  selected: PartKey | null
  xray: boolean
  view: { name: CamView; nonce: number }
  onSelect: (k: PartKey | null) => void
  onHover: (text: string | null) => void
  exportRef: RefObject<THREE.Group | null>
}

const ACCENT = '#1f5fbf'

/* ---------- shared look ---------- */

function Mat({ color, mode, metal = 0.1, rough = 0.6, see = false }: { color: string; mode: Mode; metal?: number; rough?: number; see?: boolean }) {
  const ghost = mode === 'ghost'
  const opacity = ghost ? 0.05 : see ? 0.22 : 1
  return (
    <meshStandardMaterial
      color={color}
      metalness={metal}
      roughness={rough}
      transparent={opacity < 1}
      opacity={opacity}
      depthWrite={opacity === 1}
      emissive={mode === 'selected' ? ACCENT : '#000000'}
      emissiveIntensity={mode === 'selected' ? 0.15 : 0}
    />
  )
}

function Lines({ mode, threshold = 20 }: { mode: Mode; threshold?: number }) {
  const color = mode === 'selected' ? ACCENT : mode === 'ghost' ? '#8392a1' : '#24313f'
  return <Edges threshold={threshold} color={color} lineWidth={mode === 'selected' ? 1.6 : 1} transparent opacity={mode === 'normal' ? 0.35 : mode === 'ghost' ? 0.5 : 1} />
}

/** One CAD solid: mesh + material + edge lines (+ outline when selected). userData.cad marks it for STL/GLB export. */
function Solid({ children, mode, color, metal, rough, see, edges = true, threshold, position, rotation, ...ev }: {
  children: ReactNode
  mode: Mode
  color: string
  metal?: number
  rough?: number
  see?: boolean
  edges?: boolean
  threshold?: number
  position?: [number, number, number]
  rotation?: [number, number, number]
  onPointerOver?: (e: ThreeEvent<PointerEvent>) => void
  onPointerOut?: (e: ThreeEvent<PointerEvent>) => void
}) {
  return (
    <mesh position={position} rotation={rotation} userData={{ cad: true, color }} {...ev}>
      {children}
      <Mat key={`${mode}${see}`} color={color} mode={mode} metal={metal} rough={rough} see={see} />
      {edges && <Lines mode={mode} threshold={threshold} />}
      {mode === 'selected' && <Outlines thickness={2.5} screenspace color={ACCENT} />}
    </mesh>
  )
}

/** Moves a part smoothly between its assembled and exploded position. */
function ExplodeGroup({ partKey, offset, explode, onSelect, onHover, label, children }: {
  partKey: PartKey
  offset: [number, number, number]
  explode: number
  onSelect: (k: PartKey) => void
  onHover: (t: string | null) => void
  label: string
  children: ReactNode
}) {
  const ref = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    const g = ref.current
    if (!g) return
    // offsets are in mm: the parent group already scales mm → scene units
    const target = new THREE.Vector3(offset[0] * explode, offset[1] * explode, offset[2] * explode)
    g.position.lerp(target, 1 - Math.exp(-dt * 8))
  })
  return (
    <group
      ref={ref}
      name={partKey}
      onClick={(e) => {
        if (e.delta > 4) return // it was a drag (orbit), not a click
        e.stopPropagation()
        onSelect(partKey)
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        document.body.style.cursor = 'pointer'
        onHover(`${label}: click to isolate`)
      }}
      onPointerOut={() => {
        document.body.style.cursor = ''
        onHover(null)
      }}
    >
      {children}
    </group>
  )
}

/* ---------- parts (all in mm, scaled by the parent group) ---------- */

function Base({ k, mode, see }: { k: PackDims; mode: Mode; see: boolean }) {
  const c = '#aab4bf'
  const wallY = k.wallH / 2
  return (
    <group>
      <Solid mode={mode} color={c} see={see} position={[0, k.floor / 2, 0]}>
        <boxGeometry args={[k.W, k.floor, k.L]} />
      </Solid>
      <Solid mode={mode} color={c} see={see} position={[0, wallY, -k.L / 2 + k.wall / 2]}>
        <boxGeometry args={[k.W, k.wallH, k.wall]} />
      </Solid>
      <Solid mode={mode} color={c} see={see} position={[0, wallY, k.L / 2 - k.wall / 2]}>
        <boxGeometry args={[k.W, k.wallH, k.wall]} />
      </Solid>
      <Solid mode={mode} color={c} see={see} position={[-k.W / 2 + k.wall / 2, wallY, 0]}>
        <boxGeometry args={[k.wall, k.wallH, k.L - 2 * k.wall]} />
      </Solid>
      <Solid mode={mode} color={c} see={see} position={[k.W / 2 - k.wall / 2, wallY, 0]}>
        <boxGeometry args={[k.wall, k.wallH, k.L - 2 * k.wall]} />
      </Solid>
      {/* mounting feet */}
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <Solid key={`${sx}${sz}`} mode={mode} color="#8d98a4" see={see} position={[sx * (k.W / 2 + 6), 1.5, sz * (k.L / 2 - 12)]}>
            <boxGeometry args={[12, 3, 14]} />
          </Solid>
        )),
      )}
    </group>
  )
}

function Lid({ k, mode, see }: { k: PackDims; mode: Mode; see: boolean }) {
  return (
    <group position={[0, k.wallH + k.lid / 2, 0]}>
      <RoundedBox args={[k.W + 4, k.lid, k.L + 4]} radius={1.6} smoothness={3} userData={{ cad: true, color: '#dfe5ec' }}>
        <Mat key={`${mode}${see}`} color="#dfe5ec" mode={mode} see={see} />
        <Lines mode={mode} threshold={30} />
        {mode === 'selected' && <Outlines thickness={2.5} screenspace color={ACCENT} />}
      </RoundedBox>
      {/* label plate */}
      <Solid mode={mode} color="#c9d2dc" see={see} position={[k.W / 4, k.lid / 2 + 0.3, k.L / 5]}>
        <boxGeometry args={[Math.min(60, k.W / 3), 0.6, Math.min(26, k.L / 4)]} />
      </Solid>
    </group>
  )
}

function Cells({ k, cells, mode, onHover }: { k: PackDims; cells: CellInfo[]; mode: Mode; onHover: (t: string | null) => void }) {
  const r = k.D / 2
  const yMid = k.cellY0 + k.H / 2
  const top = k.cellY0 + k.H
  const body = useMemo(() => new THREE.CylinderGeometry(r, r, k.H, 32), [r, k.H])
  const cap = useMemo(() => new THREE.CylinderGeometry(r * 0.38, r * 0.38, 1.2, 20), [r])
  return (
    <group>
      {cells.map((c) => {
        const [x, z] = cellXZ(c.x, c.y, k)
        return (
          <group key={`${c.x},${c.y}`}>
            <Solid
              mode={mode}
              color={c.color}
              rough={0.45}
              position={[x, yMid, z]}
              threshold={40}
              onPointerOver={(e) => {
                e.stopPropagation()
                document.body.style.cursor = 'pointer'
                onHover(`Cell ${c.x + 1}·${c.y + 1}: ${c.T.toFixed(1)} °C (click to isolate the cells)`)
              }}
              onPointerOut={() => onHover(null)}
            >
              <primitive object={body} attach="geometry" />
            </Solid>
            <Solid mode={mode} color="#c8ced4" metal={0.8} rough={0.3} edges={false} position={[x, top + 0.6, z]}>
              <primitive object={cap} attach="geometry" />
            </Solid>
          </group>
        )
      })}
      {/* nickel busbars: one strip along each series column, top and bottom */}
      {Array.from({ length: k.nx }, (_, i) => {
        const [x] = cellXZ(i, 0, k)
        const len = (k.ny - 1) * k.pitch + k.D * 0.8
        return (
          <group key={`bb${i}`}>
            <Solid mode={mode} color="#b9bec4" metal={0.9} rough={0.35} position={[x, top + 1.5, 0]} threshold={30}>
              <boxGeometry args={[k.D * 0.55, 0.6, len]} />
            </Solid>
            <Solid mode={mode} color="#b9bec4" metal={0.9} rough={0.35} edges={false} position={[x, k.cellY0 - 0.4, 0]}>
              <boxGeometry args={[k.D * 0.55, 0.6, len]} />
            </Solid>
          </group>
        )
      })}
    </group>
  )
}

function Sensors({ k, sensors, mode, onHover }: { k: PackDims; sensors: PackModelProps['sensors']; mode: Mode; onHover: (t: string | null) => void }) {
  const y = k.cellY0 + k.H + 4
  return (
    <group>
      {sensors.map((s) => {
        const [x, z] = cellXZ(s.x, s.y, k)
        return (
          <group key={`${s.x},${s.y}`}>
            <Solid
              mode={mode}
              color="#15202b"
              rough={0.3}
              position={[x, y, z]}
              edges={false}
              onPointerOver={(e) => {
                e.stopPropagation()
                document.body.style.cursor = 'pointer'
                onHover(`NTC on cell ${s.x + 1}·${s.y + 1}: reads ${s.T.toFixed(1)} °C`)
              }}
              onPointerOut={() => onHover(null)}
            >
              <sphereGeometry args={[2.6, 20, 14]} />
            </Solid>
            {/* lead wire stub */}
            <Solid mode={mode} color="#c23b14" edges={false} position={[x, y, z - 5]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.45, 0.45, 8, 8]} />
            </Solid>
          </group>
        )
      })}
    </group>
  )
}

function Bms({ k, mode }: { k: PackDims; mode: Mode }) {
  const b = bmsBox(k)
  const top = b.y + b.t / 2
  return (
    <group>
      <Solid mode={mode} color="#2f7d4f" rough={0.7} position={[b.x, b.y, b.z]}>
        <boxGeometry args={[b.w, b.t, b.l]} />
      </Solid>
      {/* MCU, two MOSFETs, shunt, connector */}
      <Solid mode={mode} color="#1b232c" position={[b.x - b.w * 0.15, top + 1, b.z]}>
        <boxGeometry args={[12, 2, 12]} />
      </Solid>
      <Solid mode={mode} color="#1b232c" position={[b.x + b.w * 0.25, top + 1.2, b.z - b.l * 0.22]}>
        <boxGeometry args={[9, 2.4, 7]} />
      </Solid>
      <Solid mode={mode} color="#1b232c" position={[b.x + b.w * 0.25, top + 1.2, b.z + b.l * 0.05]}>
        <boxGeometry args={[9, 2.4, 7]} />
      </Solid>
      <Solid mode={mode} color="#c9a04a" metal={0.8} rough={0.3} position={[b.x + b.w * 0.25, top + 0.6, b.z + b.l * 0.3]}>
        <boxGeometry args={[14, 1.2, 3]} />
      </Solid>
      <Solid mode={mode} color="#f2f2ee" position={[b.x - b.w * 0.4, top + 2.5, b.z - b.l * 0.25]}>
        <boxGeometry args={[6, 5, 14]} />
      </Solid>
    </group>
  )
}

function Spreader({ k, mode }: { k: PackDims; mode: Mode }) {
  const w = k.W - 2 * k.wall - 2
  const l = k.L - 2 * k.wall - 2
  return (
    <Solid mode={mode} color="#cfd6dd" metal={0.85} rough={0.35} position={[0, k.floor + k.spreader / 2, 0]}>
      <boxGeometry args={[w, k.spreader, l]} />
    </Solid>
  )
}

function Fan({ k, mode }: { k: PackDims; mode: Mode }) {
  const s = k.fan
  const depth = 12
  const blades = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (blades.current && mode !== 'ghost') blades.current.rotation.x += dt * 6
  })
  const bar = s * 0.12
  // fan axis is along X, mounted outside the -X end wall
  return (
    <group position={[-k.W / 2 - depth / 2 - 1, k.cellY0 + k.H / 2, 0]}>
      {[1, -1].map((sy) => (
        <Solid key={`h${sy}`} mode={mode} color="#2d3a48" position={[0, (sy * (s - bar)) / 2, 0]}>
          <boxGeometry args={[depth, bar, s]} />
        </Solid>
      ))}
      {[1, -1].map((sz) => (
        <Solid key={`v${sz}`} mode={mode} color="#2d3a48" position={[0, 0, (sz * (s - bar)) / 2]}>
          <boxGeometry args={[depth, s - 2 * bar, bar]} />
        </Solid>
      ))}
      <group ref={blades}>
        <Solid mode={mode} color="#4f86c9" position={[0, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[s * 0.14, s * 0.14, depth * 0.8, 24]} />
        </Solid>
        {Array.from({ length: 7 }, (_, i) => (
          <group key={i} rotation={[(i * 2 * Math.PI) / 7, 0, 0]}>
            <Solid mode={mode} color="#4f86c9" edges={false} position={[0, s * 0.25, 0]} rotation={[0, 0.5, 0]}>
              <boxGeometry args={[1, s * 0.3, s * 0.16]} />
            </Solid>
          </group>
        ))}
      </group>
    </group>
  )
}

/* ---------- camera views (CAD style) ---------- */

function CameraRig({ view, size }: { view: PackModelProps['view']; size: number }) {
  const { camera, controls } = useThree()
  const goal = useRef<THREE.Vector3 | null>(null)
  useEffect(() => {
    const d = size * 1.75
    const p: Record<CamView, [number, number, number]> = {
      iso: [d * 0.75, d * 0.62, d * 0.85],
      top: [0, d * 1.25, 0.001],
      front: [0, d * 0.25, d * 1.2],
      side: [d * 1.2, d * 0.25, 0],
    }
    goal.current = new THREE.Vector3(...p[view.name])
  }, [view, size])
  useFrame((_, dt) => {
    if (!goal.current) return
    camera.position.lerp(goal.current, 1 - Math.exp(-dt * 6))
    const c = controls as unknown as OrbitControlsImpl | null
    c?.target.lerp(new THREE.Vector3(0, size * 0.4, 0), 1 - Math.exp(-dt * 6))
    c?.update()
    if (camera.position.distanceTo(goal.current) < 0.01) goal.current = null
  })
  return null
}

/* ---------- scene ---------- */

export function PackModel3D(p: PackModelProps) {
  const { dims: k, design: d, selected, explode } = p
  const mode = (key: PartKey): Mode => (selected === null ? 'normal' : selected === key ? 'selected' : 'ghost')
  const size = Math.max(k.W, k.L) * MM
  const G = (key: PartKey, label: string, children: ReactNode) => (
    <ExplodeGroup partKey={key} label={label} offset={explodeOffset(key, k, d.cooling)} explode={explode} onSelect={p.onSelect} onHover={p.onHover}>
      {children}
    </ExplodeGroup>
  )

  return (
    <Canvas
      camera={{ position: [size * 1.31, size * 1.09, size * 1.49], fov: 35, near: 0.01, far: 200 }}
      dpr={[1, 2]}
      onPointerMissed={(e) => e.type === 'click' && p.onSelect(null)}
      gl={{ antialias: true, preserveDrawingBuffer: true }}
    >
      <color attach="background" args={['#f4f7fa']} />
      <hemisphereLight args={['#ffffff', '#b7c2cd', 1.1]} />
      <directionalLight position={[4, 8, 5]} intensity={1.6} />
      <directionalLight position={[-5, 3, -4]} intensity={0.5} />

      <group scale={MM} ref={p.exportRef}>
        {G('base', 'Enclosure base', <Base k={k} mode={mode('base')} see={p.xray} />)}
        {d.cooling === 'al-spreader' && G('cooling', 'Al heat spreader', <Spreader k={k} mode={mode('cooling')} />)}
        {d.cooling === 'forced-air' && G('cooling', 'Fan + duct', <Fan k={k} mode={mode('cooling')} />)}
        {G('cells', 'Cells + busbars', <Cells k={k} cells={p.cells} mode={mode('cells')} onHover={p.onHover} />)}
        {G('sensors', 'NTC sensors', <Sensors k={k} sensors={p.sensors} mode={mode('sensors')} onHover={p.onHover} />)}
        {G('bms', 'BMS board', <Bms k={k} mode={mode('bms')} />)}
        {G('lid', 'Enclosure lid', <Lid k={k} mode={mode('lid')} see={p.xray} />)}
      </group>

      <Grid position={[0, -0.002, 0]} args={[20, 20]} cellSize={0.1} cellThickness={0.5} cellColor="#d3dbe3" sectionSize={0.5} sectionThickness={1} sectionColor="#b3c0cc" fadeDistance={size * 9} infiniteGrid />
      <OrbitControls makeDefault enableDamping dampingFactor={0.12} minDistance={size * 0.6} maxDistance={size * 8} target={[0, size * 0.4, 0]} />
      <CameraRig view={p.view} size={size} />
      <GizmoHelper alignment="bottom-left" margin={[64, 64]}>
        <GizmoViewport axisColors={['#c23b14', '#1b7a50', '#1f5fbf']} labelColor="#ffffff" />
      </GizmoHelper>
    </Canvas>
  )
}