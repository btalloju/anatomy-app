import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BANDS } from '../src/workouts/bands.js'
import { contributions, doseOf, recovery } from '../src/workouts/recovery.js'

const H = 3600e3
const T = new Date('2027-01-10T12:00:00Z')
const after = (hours) => new Date(+T + hours * H)
const ex = (exercise, sets) => ({ exercise, sets, assumed: false })
const w = (hoursAgo, ...rows) => ({
  id: `w${hoursAgo}`,
  performedAt: new Date(T - hoursAgo * H).toISOString(),
  source: 'form',
  rows,
})
const climbing = { custom: 'Climbing', primary: ['lats'], secondary: ['biceps'], effort: 'hard' }
const hours = (ws, id, at = T) => Math.round(recovery(ws, at)[id]?.hoursLeft ?? 0)
const banded = (state) => Object.keys(state).filter((id) => state[id].band)

/** `expected` is { 'muscle ids': hours left }, or an array of hours, one per time. */
const check = (ws, expected, times = [T]) => {
  for (const [ids, want] of Object.entries(expected)) {
    for (const id of ids.split(' ')) {
      assert.deepEqual(times.map((at) => hours(ws, id, at)), [want].flat(), id)
    }
  }
}

test('worked example A: a leg day cools off over two days', () => {
  const legs = [w(0, ex('squat', 4), ex('romanian-deadlift', 3), ex('leg-curl', 3))]
  check(
    legs,
    {
      glutes: [67, 43, 19],
      hamstrings: [62, 38, 14],
      quads: [48, 24, 0],
      erectors: [43, 19, 0],
      'adductors abs': [24, 0, 0],
      'calves sartorius forearm-flexors': [14, 0, 0],
    },
    [T, after(24), after(48)],
  )
})

test('worked example B: a second session stacks on what is left', () => {
  const ws = [w(24, ex('bench-press', 4)), w(0, ex('push-up', 3))]
  check(ws, { chest: 56, triceps: 48, 'front-delt': 32, 'serratus abs': 14 })
})

test('worked example C: assumed sets count like any others', () => {
  const ws = [w(0, { exercise: 'squat', sets: 3, assumed: true })]
  check(ws, { 'quads glutes': 38, 'adductors erectors abs': 14 })
})

test('worked example D: load is capped', () => {
  check([w(0, ex('bench-press', 10))], { chest: 72, 'front-delt triceps': 56 })
})

test('one 4-set row and two 2-set rows give identical results', () => {
  assert.deepEqual(
    recovery([w(0, ex('squat', 4))], T),
    recovery([w(0, ex('squat', 2), ex('squat', 2))], T),
  )
})

test('nothing is coloured once the latest workout is 72 hours old', () => {
  assert.deepEqual(banded(recovery([w(72, ex('bench-press', 30))], T)), [])
  const ws = [w(72, ex('bench-press', 30)), w(100, ex('bench-press', 30)), w(80, ex('squat', 30))]
  assert.deepEqual(banded(recovery(ws, T)), [])
})

test('the band follows the time left', () => {
  const band = (sets) => recovery([w(0, ex('squat', sets))], T).quads.band
  assert.equal(band(1), null)
  assert.equal(band(2), 'light')
  assert.equal(band(4), 'moderate')
  assert.equal(band(5), 'heavy')
})

test('a muscle reports its load, time left and when it will be ready', () => {
  const state = recovery([w(0, ex('squat', 4))], T)
  assert.deepEqual(state.quads, { load: 4, hoursLeft: 48, readyAt: after(48), band: 'moderate' })
  // Adductors assist, at half a set each: 2 is 24 hours.
  assert.deepEqual(state.adductors, { load: 2, hoursLeft: 24, readyAt: after(24), band: 'light' })
  assert.deepEqual(recovery([w(0, ex('squat', 1))], T).quads, {
    load: 1,
    hoursLeft: 0,
    readyAt: T,
    band: null,
  })
})

test('a custom activity is dosed by effort, not by sets', () => {
  assert.deepEqual(doseOf(climbing), { lats: 8, biceps: 4 })
  assert.deepEqual(doseOf({ ...climbing, sets: 12 }), { lats: 8, biceps: 4 })
  assert.deepEqual(doseOf({ ...climbing, effort: 'moderate' }), { lats: 4, biceps: 2 })
  assert.deepEqual(doseOf({ ...climbing, effort: 'light' }), { lats: 2, biceps: 1 })
  const state = recovery([w(0, { ...climbing, sets: 12 })], T)
  assert.equal(state.lats.load, 8)
  assert.equal(state.biceps.load, 4)
})

test('a muscle named as both main and assisting counts once, as main', () => {
  assert.deepEqual(doseOf({ ...climbing, secondary: ['lats', 'biceps'] }), { lats: 8, biceps: 4 })
})

test('notes and rows that name nothing known count nothing', () => {
  const rows = [
    { note: 'Stretching' },
    ex('no-such-exercise', 5),
    ex('constructor', 5),
    { ...climbing, primary: ['nope', 'toString'], secondary: [] },
    { ...climbing, effort: 'extreme' },
    { ...climbing, effort: 'constructor' },
  ]
  for (const row of rows) assert.deepEqual(doseOf(row), {})
  assert.deepEqual(recovery([w(0, ...rows)], T), {})
  assert.deepEqual(contributions([w(0, ...rows)], 'quads', T), [])
})

test('a hand-edited file with missing or wrong values does not break the rest', () => {
  const ws = [
    null,
    { ...w(0, ex('squat', 4)), performedAt: 'yesterday' },
    { id: 'no-rows', performedAt: T.toISOString() },
    w(
      0,
      null,
      ex('squat', '4'),
      ex('squat', -2),
      ex('squat'),
      { custom: 'Rowing', effort: 'hard' },
      ex('leg-extension', 2),
    ),
  ]
  assert.deepEqual(recovery(ws, T), recovery([w(0, ex('leg-extension', 2))], T))
  assert.equal(contributions(ws, 'quads', T).length, 1)
})

test('the order workouts are stored in does not matter, and they are left as they were', () => {
  const ws = [w(0, ex('push-up', 3)), w(24, ex('bench-press', 4))]
  const before = structuredClone(ws)
  assert.deepEqual(recovery(ws, T), recovery([...ws].reverse(), T))
  assert.deepEqual(ws, before)
})

test('a workout up to 5 minutes ahead counts as now; a later one does not count yet', () => {
  const soon = [w(-5 / 60, ex('squat', 4))]
  assert.deepEqual(recovery(soon, T), recovery([w(0, ex('squat', 4))], T))
  assert.equal(contributions(soon, 'quads', T).length, 1)
  const later = [w(-6 / 60, ex('squat', 4))]
  assert.deepEqual(recovery(later, T), {})
  assert.deepEqual(contributions(later, 'quads', T), [])
})

test('contributions list the last 96 hours for one muscle, newest first', () => {
  const ws = [
    w(96, ex('leg-press', 2)),
    w(97, ex('squat', 5)),
    w(2, { exercise: 'squat', sets: 3, assumed: true }, ex('bench-press', 4)),
    w(30, { ...climbing, primary: ['lats'], secondary: ['quads'], effort: 'light' }, ex('squat', 1)),
  ]
  const from = (hoursAgo, rest) => ({
    workoutId: `w${hoursAgo}`,
    performedAt: w(hoursAgo).performedAt,
    effort: undefined,
    role: 'main',
    assumed: false,
    ...rest,
  })
  assert.deepEqual(contributions(ws, 'quads', T), [
    from(2, { label: 'Squat', sets: 3, assumed: true }),
    from(30, { label: 'Climbing', sets: undefined, effort: 'light', role: 'assisting' }),
    from(30, { label: 'Squat', sets: 1 }),
    from(96, { label: 'Leg Press', sets: 2 }),
  ])
})

test('each band has a colour and a name, and none of them says sore', () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(BANDS).map(([id, b]) => [id, b.color])),
    { none: '#d6d6da', light: '#ea8c98', moderate: '#c03247', heavy: '#74101f' },
  )
  for (const { label } of Object.values(BANDS)) {
    assert.ok(label)
    assert.doesNotMatch(label, /sore/i)
  }
})
