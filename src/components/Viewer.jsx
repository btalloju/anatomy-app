import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { CameraControls, useProgress } from '@react-three/drei'
import * as THREE from 'three'
import Anatomy from './Anatomy'
import { flyTo } from './camera'
import { muscleById } from '../data'
import { BANDS } from '../workouts/bands'
import { bandOf, recoveryLook } from '../workouts/look'

const AZIMUTH = { front: 0, side: Math.PI / 2, back: Math.PI }
const FOV = 30

/**
 * Frames `view.ids`, or the whole body when empty, from the side `view.name`.
 * Only a new `view` moves to that side; a resize, or a `keepAngle` view, keeps
 * the angle the user is at.
 */
function CameraRig({ anatomy, view, onFacing }) {
  const controls = useRef(null)
  const shown = useRef(null)
  const { width, height } = useThree((s) => s.size)

  useEffect(() => {
    if (!anatomy || !controls.current) return
    const requested = shown.current !== view
    shown.current = view
    const box = new THREE.Box3()
    for (const id of view.ids) if (anatomy.bounds[id]) box.union(anatomy.bounds[id])
    const whole = box.isEmpty()
    if (whole) box.setFromObject(anatomy.scene)

    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    const turn = requested && !view.keepAngle
    const azimuth = turn
      ? AZIMUTH[view.name]
      : controls.current.getSpherical(new THREE.Spherical()).theta
    // How wide the box looks from this angle.
    const across = Math.abs(Math.cos(azimuth)) * size.x + Math.abs(Math.sin(azimuth)) * size.z
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
    const fit = Math.max(size.y / 2 / tan, across / 2 / (tan * (width / height)))
    // Leave room for the toolbar, and keep some body around small muscles.
    const distance = whole ? fit * 1.22 : Math.max(fit * 1.5, 1.5)

    const position = new THREE.Vector3(Math.sin(azimuth), 0, Math.cos(azimuth))
    flyTo(controls.current, position.multiplyScalar(distance).add(center), center)
    if (turn) onFacing(view.name)
  }, [anatomy, view, width, height, onFacing])

  // Report the side the user has dragged round to.
  const track = useCallback(() => {
    const { theta } = controls.current.getSpherical()
    const turn = Math.abs(Math.atan2(Math.sin(theta), Math.cos(theta)))
    onFacing(turn < Math.PI / 4 ? 'front' : turn > (3 * Math.PI) / 4 ? 'back' : 'side')
  }, [onFacing])

  return (
    <CameraControls ref={controls} makeDefault minDistance={0.35} maxDistance={8} onControl={track} />
  )
}

function Loading() {
  const { progress } = useProgress()
  return (
    <div className="absolute inset-0 grid place-items-center pointer-events-none">
      <p role="status" className="text-sm text-zinc-500">
        Loading anatomy… {Math.round(progress)}%
      </p>
    </div>
  )
}

export default function Viewer({
  layer,
  primary,
  secondary,
  added,
  hidden,
  canAdd,
  view,
  onPick,
  onClear,
  onFacing,
  // The recovery view: `{ [muscleId]: band }`, the selected muscle, and a
  // number that changes each time it is picked.
  bands,
  selected,
  asked,
  onNeedAllLayers,
}) {
  const [anatomy, setAnatomy] = useState(null)
  const [hovered, setHovered] = useState(null)
  const tooltip = useRef(null)

  // The model moves under a still pointer, so a hover label would go stale.
  useEffect(() => {
    setHovered(null)
    document.body.style.cursor = ''
  }, [primary, added, hidden, layer, view, selected])

  // Selecting a muscle the current layer does not draw asks for the Muscles layer.
  // `layer` is read but not watched: one the user picks afterwards stays picked,
  // until the muscle is picked again.
  useEffect(() => {
    if (!anatomy || !bands || !selected) return
    const drawn = anatomy.parts.some(
      (p) => p.id === selected && recoveryLook(p, { bands, selected, layer }).visible,
    )
    if (!drawn) onNeedAllLayers?.()
  }, [anatomy, selected, asked])

  const onHover = useCallback((hit, event) => {
    setHovered((prev) => (prev?.mesh === hit?.mesh ? prev : hit))
    if (hit && tooltip.current) {
      tooltip.current.style.transform = `translate(${event.clientX + 14}px, ${event.clientY + 14}px)`
    }
    document.body.style.cursor = hit?.id && (!hit.bone || canAdd) ? 'pointer' : ''
  }, [canAdd])

  // The recovery view names the muscle and its band, not the mesh.
  let label = hovered?.name
  if (bands && hovered) label = `${muscleById[hovered.id]?.name}: ${BANDS[bandOf(bands, hovered.id)].label}`

  return (
    <div className="absolute inset-x-0 top-0 bottom-24 @min-[480px]:bottom-14 md:@min-[400px]:bottom-14" onPointerLeave={() => onHover(null)}>
      <Canvas
        frameloop="demand"
        dpr={[1, 2]}
        camera={{ position: [0, 0.9, 4], fov: FOV, near: 0.05, far: 30 }}
        onPointerMissed={(e) => e.type === 'click' && onClear()}
      >
        <hemisphereLight args={['#fff4ec', '#2b2a35', 1.5]} />
        <directionalLight position={[2, 3, 4]} intensity={1.7} />
        <directionalLight position={[-3, 2, -3]} intensity={1.3} color="#dbe6ff" />
        <Suspense fallback={null}>
          <Anatomy
            layer={layer}
            primary={primary}
            secondary={secondary}
            added={added}
            hidden={hidden}
            hovered={hovered}
            onPick={onPick}
            onClear={onClear}
            onHover={onHover}
            onReady={setAnatomy}
            bands={bands}
            selected={selected}
          />
        </Suspense>
        <CameraRig anatomy={anatomy} view={view} onFacing={onFacing} />
      </Canvas>

      {!anatomy && <Loading />}

      <div
        ref={tooltip}
        className={`fixed left-0 top-0 z-30 pointer-events-none rounded-md bg-zinc-950/90 px-2.5 py-1.5
          text-xs text-zinc-100 ring-1 ring-white/10 first-letter:uppercase ${hovered ? '' : 'hidden'}`}
      >
        {label}
      </div>
    </div>
  )
}
