import { useEffect, useLayoutEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { useGLTF, Bvh } from '@react-three/drei'
import * as THREE from 'three'
import { itemById, muscleForMesh } from '../data'
import { boneForMesh } from '../data/bones'
import { BANDS } from '../workouts/bands'
import { recoveryLook } from '../workouts/look'

// The second file holds the foot muscles the main model lacks.
const MODEL_URLS = ['/models/ecorche.meshopt.glb', '/models/foot-muscles.glb']

const standard = (props) => new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, ...props })

const MATERIALS = {
  base: standard({ vertexColors: true }),
  dim: standard({ color: '#5d5359' }),
  boneDim: standard({ vertexColors: true, color: '#8b8b92' }),
  hover: standard({ vertexColors: true, emissive: '#7a3a12' }),
  primary: standard({ color: '#ff6a1f', emissive: '#541a00' }),
  secondary: standard({ color: '#f5c542', emissive: '#3d2c00' }),
  faded: standard({ color: '#f5c542', transparent: true, opacity: 0.28, depthWrite: false }),
  added: standard({ color: '#3b9eff', emissive: '#06223f' }),
  // Paler, so a bone does not merge with a muscle lying on it.
  addedBone: standard({ color: '#b8dcff', emissive: '#0e2233' }),
  addedFaded: standard({ color: '#3b9eff', transparent: true, opacity: 0.28, depthWrite: false }),
  ghost: standard({ color: '#8a93a8', transparent: true, opacity: 0.07, depthWrite: false }),
}

// The recovery view: flat colours, so the model's own red cannot read as a band.
const RECOVERY_MATERIALS = {
  ...Object.fromEntries(Object.entries(BANDS).map(([id, { color }]) => [id, standard({ color })])),
  // Grey, not Explore's blue-grey: layered over each other, that reads as blue.
  ghost: standard({ color: '#909090', transparent: true, opacity: 0.07, depthWrite: false }),
  bone: standard({ color: '#55555e' }),
}

/** Loads the models once and indexes every mesh by the muscle it belongs to. */
function useAnatomy() {
  const models = useGLTF(MODEL_URLS, false, true)

  return useMemo(() => {
    const parts = []
    for (const { scene } of models) {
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
          id: bone ? boneForMesh(name) : muscleForMesh(name)?.id,
        })
      })
    }

    // World-space bounds per muscle or bone, for camera framing.
    const bounds = {}
    for (const p of parts) {
      if (!p.id) continue
      bounds[p.id] ??= new THREE.Box3()
      bounds[p.id].expandByObject(p.mesh)
    }
    const scenes = models.map((model) => model.scene)
    // The first scene is the whole body, which is what the camera frames.
    return { scene: scenes[0], scenes, parts, bounds }
  }, [models])
}

export default function Anatomy({
  layer,
  primary,
  secondary,
  added,
  hidden,
  hovered,
  onPick,
  onClear,
  onHover,
  onReady,
  // Given together in the recovery view, in place of the selection props above.
  bands,
  selected,
}) {
  const anatomy = useAnatomy()
  const invalidate = useThree((s) => s.invalidate)

  useEffect(() => onReady(anatomy), [anatomy, onReady])

  useLayoutEffect(() => {
    const { parts } = anatomy
    // The meshes are shared by both views, so each sets every field it reads.
    if (bands) {
      for (const p of parts) {
        const { material, visible, pickable, silent } = recoveryLook(p, { bands, selected, layer })
        p.mesh.material = RECOVERY_MATERIALS[material]
        p.mesh.visible = visible
        Object.assign(p.mesh.userData, { pickable, silent, itemId: p.id, bone: p.bone })
      }
      invalidate()
      return
    }
    const selecting = primary.length > 0
    // A buried target is only visible if what covers it gets out of the way.
    const xray = primary.some((id) => itemById[id].buried)
    // Assisting and added items stay solid unless they would cover a buried target.
    const reveal = xray || [...secondary, ...added].some((id) => itemById[id].buried)

    for (const p of parts) {
      const { mesh } = p
      let material = MATERIALS.base
      let visible = true
      let pickable = true
      const isPrimary = primary.includes(p.id)
      const isSecondary = secondary.includes(p.id)
      const isAdded = added.includes(p.id)

      if (isPrimary) material = MATERIALS.primary
      else if (isSecondary) {
        material = xray ? MATERIALS.faded : MATERIALS.secondary
        pickable = !xray
      } else if (isAdded) {
        const covering = xray && !itemById[p.id].buried
        material = covering ? MATERIALS.addedFaded : p.bone ? MATERIALS.addedBone : MATERIALS.added
        pickable = !covering
      } else if (p.bone) {
        if (selecting) material = MATERIALS.boneDim
      } else if (hidden || layer === 'skeleton' || (layer === 'deep' && !p.deep)) visible = false
      else if (reveal) {
        material = MATERIALS.ghost
        pickable = false
      } else if (hovered && hovered.id === p.id) material = MATERIALS.hover
      else if (selecting) material = MATERIALS.dim

      if (p.bone && hovered?.mesh === mesh) material = MATERIALS.hover

      mesh.material = material
      mesh.visible = visible
      mesh.userData.pickable = visible && pickable
      // Bones are named only where they are the subject: the skeleton view, with
      // the other muscles hidden, or once selected. Elsewhere they only block.
      mesh.userData.silent = p.bone && !(hidden || layer === 'skeleton' || isPrimary || isAdded)
      mesh.userData.itemId = p.id
      mesh.userData.bone = p.bone
    }
    invalidate()
  }, [anatomy, layer, primary, secondary, added, hidden, hovered, bands, selected, invalidate])

  // undefined: the ray carries on to what is behind (no stopPropagation).
  // null: it stops here, with nothing to show.
  const pick = (e) => {
    const { pickable, silent, itemId, bone, name } = e.object.userData
    if (!pickable) return undefined
    e.stopPropagation()
    return silent ? null : { mesh: e.object, id: itemId, bone, name }
  }

  return (
    <Bvh firstHitOnly>
      <group
        onClick={(e) => {
          if (e.delta > 6) return // the pointer was rotating the model
          // Hidden meshes still catch the ray, so the canvas sees no miss.
          if (e.intersections.every((i) => !i.object.visible)) {
            e.stopPropagation()
            onClear()
            return
          }
          const hit = pick(e)
          if (hit?.id) onPick(hit)
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'touch' || e.buttons) return
          const hit = pick(e)
          if (hit !== undefined) onHover(hit, e.nativeEvent)
        }}
        onPointerOut={() => onHover(null)}
      >
        {anatomy.scenes.map((scene) => (
          <primitive key={scene.uuid} object={scene} />
        ))}
      </group>
    </Bvh>
  )
}

useGLTF.preload(MODEL_URLS, false, true)
