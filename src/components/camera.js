/** Glides the camera to `position`, looking at `target`. */
export function flyTo(controls, position, target) {
  controls.setLookAt(position.x, position.y, position.z, target.x, target.y, target.z, true)
  // Dragging can leave the angle past 180°, which would send it the long way round.
  controls.normalizeRotations()
}
