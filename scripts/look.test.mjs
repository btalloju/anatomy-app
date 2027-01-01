import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BANDS } from '../src/workouts/bands.js'
import { bandOf, recoveryLook } from '../src/workouts/look.js'
import { recovery } from '../src/workouts/recovery.js'

const NOW = new Date('2027-01-10T12:00:00Z')
const muscle = (id, deep = false) => ({ id, bone: false, deep })
const bone = { id: 'bone-femur', bone: true, deep: false }
const look = (part, options) => recoveryLook(part, { bands: {}, layer: 'all', ...options })
const drawn = (material) => ({ material, visible: true, pickable: true, silent: false })
const ghost = { material: 'ghost', visible: true, pickable: false, silent: false }

/** The bands the recovery model gives right after a workout, as the screen builds them. */
const bandsAfter = (...rows) => {
  const state = recovery([{ id: 'w', performedAt: NOW.toISOString(), source: 'form', rows }], NOW)
  return Object.fromEntries(Object.entries(state).map(([id, s]) => [id, s.band]))
}

test('with nothing selected, a muscle takes its band and the rest are none', () => {
  const bands = { quads: 'heavy', glutes: 'moderate', calves: 'light', abs: null }
  assert.deepEqual(look(muscle('quads'), { bands }), drawn('heavy'))
  assert.deepEqual(look(muscle('glutes'), { bands }), drawn('moderate'))
  assert.deepEqual(look(muscle('calves'), { bands }), drawn('light'))
  assert.deepEqual(look(muscle('abs'), { bands }), drawn('none'), 'recovered')
  assert.deepEqual(look(muscle('chest'), { bands }), drawn('none'), 'never trained')
})

test('a bone blocks the pointer and says nothing, whatever is selected or shown', () => {
  const want = { material: 'bone', visible: true, pickable: true, silent: true }
  for (const layer of ['all', 'deep', 'skeleton']) {
    assert.deepEqual(look(bone, { layer }), want, layer)
    assert.deepEqual(look(bone, { layer, selected: 'abs' }), want, `${layer}, selected`)
  }
})

test('a selected buried muscle keeps its band and every other muscle fades', () => {
  const bands = { abs: 'moderate', obliques: 'light' }
  assert.deepEqual(look(muscle('abs'), { bands, selected: 'abs' }), drawn('moderate'))
  assert.deepEqual(look(muscle('obliques'), { bands, selected: 'abs' }), ghost)
  assert.deepEqual(look(muscle('chest'), { bands, selected: 'abs' }), ghost)
})

test('selecting a surface muscle fades the others too', () => {
  const bands = { chest: 'heavy', quads: 'heavy' }
  assert.deepEqual(look(muscle('chest'), { bands, selected: 'chest' }), drawn('heavy'))
  assert.deepEqual(look(muscle('quads'), { bands, selected: 'chest' }), ghost)
})

test('after 3 sets of cable crunch, selecting abs shows it through the obliques', () => {
  const bands = bandsAfter({ exercise: 'cable-crunch', sets: 3, assumed: false })
  assert.equal(look(muscle('obliques'), { bands }).material, 'light')
  assert.equal(look(muscle('abs'), { bands, selected: 'abs' }).material, 'moderate')
  assert.equal(look(muscle('obliques'), { bands, selected: 'abs' }).material, 'ghost')
})

test('the layer hides muscles, including the selected one', () => {
  for (const selected of [undefined, 'abs']) {
    for (const [part, layer] of [
      [muscle('abs'), 'skeleton'],
      [muscle('transverse', true), 'skeleton'],
      [muscle('abs'), 'deep'],
    ]) {
      const { visible, pickable } = look(part, { layer, selected })
      assert.deepEqual({ visible, pickable }, { visible: false, pickable: false }, `${part.id} ${layer}`)
    }
  }
  assert.deepEqual(look(muscle('transverse', true), { layer: 'deep' }), drawn('none'))
})

test('the colour and the hover label read the same band', () => {
  assert.equal(bandOf({ quads: 'heavy' }, 'quads'), 'heavy')
  assert.equal(bandOf({ quads: null }, 'quads'), 'none')
  assert.equal(bandOf({}, 'quads'), 'none')
  assert.equal(BANDS.none.label, 'Nothing counting', 'never trained is not "recovered"')
})
