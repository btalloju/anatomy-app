import { useEffect, useLayoutEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { useGLTF, Bvh } from '@react-three/drei'
import * as THREE from 'three'
import { muscleById, muscleForMesh } from '../data'

export const MODEL_URL = '/models/ecorche.meshopt.glb'

const standard = (props) => new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, ...props })

const MATERIALS = {
  base: standard({ vertexColors: true }),
  dim: standard({ color: '#5d5359' }),
  boneDim: standard({ vertexColors: true, color: '#8b8b92' }),
  hover: standard({ vertexColors: true, emissive: '#7a3a12' }),
  primary: standard({ color: '#ff6a1f', emissive: '#541a00' }),
  secondary: standard({ color: '#f5c542', emissive: '#3d2c00' }),
  faded: standard({ color: '#f5c542', transparent: true, opacity: 0.28, depthWrite: false }),
  ghost: standard({ color: '#8a93a8', transparent: true, opacity: 0.07, depthWrite: false }),
}

/** Loads the model once and indexes every mesh by the muscle it belongs to. */
function useAnatomy() {
  const { scene } = useGLTF(MODEL_URL, false, true)

  return useMemo(() => {
    const parts = []
    scene.updateMatrixWorld(true)
    scene.traverse((mesh) => {
      if (!mesh.isMesh) return
      const { name = mesh.name, layer } = mesh.userData
      const bone = layer === 'skeleton'
      parts.push({
        mesh,
        name,
        bone,
        deep: layer === 'deep muscles',
        id: bone ? null : muscleForMesh(name)?.id,
      })
    })

    // World-space bounds per muscle, for camera framing.
    const bounds = {}
    for (const p of parts) {
      if (!p.id) continue
      bounds[p.id] ??= new THREE.Box3()
      bounds[p.id].expandByObject(p.mesh)
    }
    return { scene, parts, bounds }
  }, [scene])
}

export default function Anatomy({
  layer,
  primary,
  secondary,
  hovered,
  onPick,
  onClear,
  onHover,
  onReady,
}) {
  const anatomy = useAnatomy()
  const invalidate = useThree((s) => s.invalidate)

  useEffect(() => onReady(anatomy), [anatomy, onReady])

  useLayoutEffect(() => {
    const { parts } = anatomy
    const selecting = primary.length > 0
    // A buried target is only visible if what covers it gets out of the way.
    const xray = primary.some((id) => muscleById[id].buried)
    // Assisting muscles stay solid unless they would cover a buried target.
    const reveal = xray || secondary.some((id) => muscleById[id].buried)

    for (const p of parts) {
      const { mesh } = p
      let material = MATERIALS.base
      let visible = true
      let pickable = true

      if (p.bone) {
        if (selecting) material = MATERIALS.boneDim
        if (hovered?.mesh === mesh) material = MATERIALS.hover
      } else {
        const isPrimary = primary.includes(p.id)
        const isSecondary = secondary.includes(p.id)
        const hidden = layer === 'skeleton' || (layer === 'deep' && !p.deep)

        if (isPrimary) material = MATERIALS.primary
        else if (isSecondary) {
          material = xray ? MATERIALS.faded : MATERIALS.secondary
          pickable = !xray
        } else if (hidden) visible = false
        else if (reveal) {
          material = MATERIALS.ghost
          pickable = false
        } else if (hovered && hovered.id === p.id) material = MATERIALS.hover
        else if (selecting) material = MATERIALS.dim
      }

      mesh.material = material
      mesh.visible = visible
      mesh.userData.pickable = visible && pickable
      // Outside the skeleton view bones block the ray but are not named.
      mesh.userData.silent = p.bone && layer !== 'skeleton'
      mesh.userData.muscleId = p.id
    }
    invalidate()
  }, [anatomy, layer, primary, secondary, hovered, invalidate])

  // undefined: the ray carries on to what is behind (no stopPropagation).
  // null: it stops here, with nothing to show.
  const pick = (e) => {
    const { pickable, silent, muscleId, name } = e.object.userData
    if (!pickable) return undefined
    e.stopPropagation()
    return silent ? null : { mesh: e.object, id: muscleId, name }
  }

  return (
    <Bvh firstHitOnly>
      <primitive
        object={anatomy.scene}
        onClick={(e) => {
          if (e.delta > 6) return // the pointer was rotating the model
          // Hidden meshes still catch the ray, so the canvas sees no miss.
          if (e.intersections.every((i) => !i.object.visible)) {
            e.stopPropagation()
            onClear()
            return
          }
          const hit = pick(e)
          if (hit?.id) onPick(hit.id)
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'touch' || e.buttons) return
          const hit = pick(e)
          if (hit !== undefined) onHover(hit, e.nativeEvent)
        }}
        onPointerOut={() => onHover(null)}
      />
    </Bvh>
  )
}

useGLTF.preload(MODEL_URL, false, true)
