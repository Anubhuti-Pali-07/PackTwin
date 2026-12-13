import * as THREE from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js'

/**
 * Export the 3-D pack as a CAD mesh file.
 * Only real solids are exported (meshes tagged userData.cad); edge lines and selection outlines are skipped.
 * Output is in millimetres, exactly as currently shown (set Explode to 0 for the assembled pack).
 */
function collectSolids(root: THREE.Object3D): THREE.Group {
  root.updateMatrixWorld(true)
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert()
  const out = new THREE.Group()
  out.name = 'PackTwin pack'
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || !m.userData?.cad) return
    const geo = m.geometry.clone()
    // world matrix relative to the pack root, then scale scene units back to mm
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(rootInv, m.matrixWorld))
    const mat = new THREE.MeshStandardMaterial({ color: (m.userData.color as string) ?? '#999999' })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.name = m.parent?.name || 'part'
    out.add(mesh)
  })
  // root has scale 0.01 (scene units); geometry is already in its own mm frame after rootInv
  return out
}

function save(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

export function downloadSTL(root: THREE.Object3D, base: string) {
  const data = new STLExporter().parse(collectSolids(root), { binary: true }) as DataView
  save(new Blob([data.buffer as ArrayBuffer], { type: 'model/stl' }), `${base}.stl`)
}

export function downloadGLB(root: THREE.Object3D, base: string) {
  new GLTFExporter().parse(
    collectSolids(root),
    (res) => save(new Blob([res as ArrayBuffer], { type: 'model/gltf-binary' }), `${base}.glb`),
    (err) => console.error('GLB export failed', err),
    { binary: true },
  )
}
