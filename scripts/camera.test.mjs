import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import CameraControls from 'camera-controls'
import { flyTo } from '../src/components/camera.js'

// The one browser class the controls need when they are not attached to a page.
globalThis.DOMRect ??= class DOMRect {}
CameraControls.install({ THREE })

const rad = THREE.MathUtils.degToRad
const deg = THREE.MathUtils.radToDeg
const DISTANCE = 2

// As the app does after a drag: the angle is not wrapped, so it can pass 180°.
function draggedTo(angle) {
  const controls = new CameraControls(new THREE.PerspectiveCamera())
  controls.rotateTo(rad(angle), Math.PI / 2, false)
  controls.dollyTo(DISTANCE, false)
  controls.update(0)
  return controls
}

const sideOf = (controls) => Math.atan2(controls.camera.position.x, controls.camera.position.z)

/** Flies to the side `angle` and reports how far round the camera went. */
function fly(controls, angle) {
  const position = new THREE.Vector3(Math.sin(rad(angle)), 0, Math.cos(rad(angle))).multiplyScalar(DISTANCE)
  let side = sideOf(controls)
  let travelled = 0
  flyTo(controls, position, new THREE.Vector3())
  for (let frame = 0; frame < 600; frame++) {
    controls.update(1 / 60)
    const next = sideOf(controls)
    travelled += Math.abs(Math.atan2(Math.sin(next - side), Math.cos(next - side)))
    side = next
  }
  assert.ok(controls.camera.position.distanceTo(position) < 0.01, 'ends where it was sent')
  return Math.round(deg(travelled))
}

// "Fit selected" keeps the side the user is on.
for (const angle of [214, -200, 400, 750]) {
  test(`re-framing after dragging to ${angle}° does not spin the camera`, () => {
    assert.equal(fly(draggedTo(angle), angle), 0)
  })
}

test('changing side after more than a full turn goes the short way', () => {
  assert.equal(fly(draggedTo(400), 0), 40)
})

test('changing side within one turn is unaffected', () => {
  assert.equal(fly(draggedTo(20), 90), 70)
})
