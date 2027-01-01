import { test } from 'node:test'
import assert from 'node:assert/strict'
import { muscleById, MUSCLES } from '../src/data/index.js'
import { toPayload } from '../src/workouts/draft.js'
import { recovery } from '../src/workouts/recovery.js'
import { sampleWorkouts } from '../src/workouts/sample.js'
import { validateWorkout } from '../src/workouts/validate.js'

// Any time of day, either side of midnight, a new year and a clock change.
const TIMES = [
  new Date(2027, 0, 1, 0, 0),
  new Date(2027, 0, 1, 9, 30),
  new Date(2027, 2, 28, 3, 30),
  new Date(2027, 9, 31, 23, 59),
  new Date(2028, 1, 29, 12, 0),
]

const inBand = (state, band) => MUSCLES.filter(({ id }) => (state[id]?.band ?? 'none') === band)

test('the sample shows every band on the surface, and a buried muscle', () => {
  for (const now of TIMES) {
    const state = recovery(sampleWorkouts(now), now)
    for (const band of ['none', 'light', 'moderate', 'heavy']) {
      // A buried muscle's colour is covered, so it does not show on the body.
      assert.ok(inBand(state, band).some((muscle) => !muscle.buried), `${band} at ${now}`)
    }
    assert.ok(
      Object.entries(state).some(([id, { band }]) => band && muscleById[id].buried),
      `a buried muscle at ${now}`,
    )
  }
})

test('the sample keeps its colours when it has been open for an hour', () => {
  const now = TIMES[1]
  const workouts = sampleWorkouts(now)
  const later = new Date(+now + 3600e3)
  const bands = (at) => MUSCLES.map(({ id }) => recovery(workouts, at)[id]?.band ?? null)
  assert.deepEqual(bands(later), bands(now))
})

test('every sample workout is one the app would have saved', () => {
  for (const now of TIMES) {
    const workouts = sampleWorkouts(now)
    assert.equal(new Set(workouts.map((w) => w.id)).size, workouts.length)
    for (const { id, ...workout } of workouts) {
      assert.equal(typeof id, 'string')
      assert.ok(new Date(workout.performedAt) < now)
      const result = validateWorkout(toPayload(workout), { now })
      assert.deepEqual(result.errors, undefined)
      assert.deepEqual(result.workout, workout)
    }
  }
})

test('the sample has an assumed row, a custom activity and a note', () => {
  const rows = sampleWorkouts(TIMES[0]).flatMap((workout) => workout.rows)
  assert.ok(rows.some((row) => row.assumed))
  assert.ok(rows.some((row) => row.custom))
  assert.ok(rows.some((row) => row.note))
})
