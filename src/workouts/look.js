// How one mesh of the body looks in the recovery view.

/** The band a muscle is drawn and named with. */
export const bandOf = (bands, id) => bands[id] ?? 'none'

/**
 * `material` is a band, 'ghost' or 'bone'. A mesh that is not `pickable` lets the
 * pointer through; a `silent` one stops it and shows nothing.
 */
export function recoveryLook({ id, bone, deep }, { bands, selected, layer }) {
  // Bones only block, so a click never reaches a muscle hidden behind one.
  if (bone) return { material: 'bone', visible: true, pickable: true, silent: true }
  // The layer wins over the selection, so the viewer can tell it hides it.
  const visible = layer !== 'skeleton' && (layer !== 'deep' || deep)
  // Fading all the others is also what shows a buried muscle.
  const ghost = Boolean(selected) && id !== selected
  return {
    material: ghost ? 'ghost' : bandOf(bands, id),
    visible,
    pickable: visible && !ghost,
    silent: false,
  }
}
