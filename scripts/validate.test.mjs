import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EXERCISES, exerciseById } from '../src/data/index.js'
import { ALIASES, matchExercise, suggestExercises } from '../src/workouts/names.js'
import { findDuplicate, validateChange, validateWorkout } from '../src/workouts/validate.js'

const H = 3600e3
const MIN = 60e3
const now = new Date(2027, 0, 10, 12) // local

const match = (name) => matchExercise(name)?.name ?? null
const validate = (exercises, extra, at = now) => validateWorkout({ exercises, ...extra }, { now: at })
const ok = (exercises, extra, at) => {
  const result = validate(exercises, extra, at)
  assert.equal(result.ok, true, JSON.stringify(result.errors))
  return result
}
const fails = (exercises, extra, at) => {
  const result = validate(exercises, extra, at)
  assert.equal(result.ok, false, `accepted ${JSON.stringify({ exercises, ...extra })}`)
  assert.equal(result.workout, undefined)
  assert.ok(result.errors.length)
  return result.errors
}
const rowsOf = (...exercises) => ok(exercises).workout.rows
const messages = (errors) => errors.map((e) => e.message).join('\n')

// Names

test('a name matches ignoring case, spaces, hyphens, plurals and apostrophes', () => {
  assert.equal(match('push ups'), 'Push-Up')
  assert.equal(match('squats'), 'Squat')
  assert.equal(match('PUSHUPS'), 'Push-Up')
  assert.equal(match('Bench Presses'), 'Bench Press')
  assert.equal(match('Cable Crunches'), 'Cable Crunch')
  assert.equal(match('Chest Flies'), 'Chest Fly')
  assert.equal(match('Farmers Carries'), "Farmer's Carry")
  assert.equal(match('Farmer’s Carry'), "Farmer's Carry")
})

test('one trailing equipment tag is ignored', () => {
  assert.equal(match('Bench Press (Barbell)'), 'Bench Press')
  assert.equal(match('Squats (Smith Machine) '), 'Squat')
  assert.equal(match('Squat (Front)'), null)
})

test('a name that is only close to an exercise does not match', () => {
  for (const name of ['Front Squat', 'Crunches', 'Chin-Up', 'constructor', '', undefined, 5]) {
    assert.equal(match(name), null, String(name))
  }
})

test('every exercise and alias matches its own exercise', () => {
  for (const { name } of EXERCISES) assert.equal(match(name), name)
  for (const [alias, name] of Object.entries(ALIASES)) assert.equal(match(alias), name, alias)
})

test('the listed aliases', () => {
  assert.deepEqual(ALIASES, {
    Bench: 'Bench Press',
    RDL: 'Romanian Deadlift',
    OHP: 'Overhead Press',
    'Back Squat': 'Squat',
    'Incline Bench': 'Incline Press',
    'Incline Bench Press': 'Incline Press',
    'Barbell Row': 'Bent-Over Row',
    'Farmer Carry': "Farmer's Carry",
    'Tricep Pushdown': 'Triceps Pushdown',
  })
  assert.equal(match('RDLs'), 'Romanian Deadlift')
})

test('suggestions share a word, at most three, best first', () => {
  assert.equal(suggestExercises('Front Squat')[0], 'Squat')
  assert.equal(suggestExercises('Chin-Up')[0], 'Pull-Up')
  assert.equal(suggestExercises('chin ups')[0], 'Pull-Up')
  assert.equal(suggestExercises('Diamond Push Up')[0], 'Push-Up')
  assert.equal(suggestExercises('Seated Cable Press Raise').length, 3)
  assert.deepEqual(suggestExercises('Running'), [])
  assert.deepEqual(suggestExercises(undefined), [])
})

// Rows

test('a listed exercise with no sets gets 3, marked assumed', () => {
  const result = ok([{ name: 'Squat' }])
  assert.deepEqual(result.workout.rows, [{ exercise: 'squat', sets: 3, assumed: true }])
  assert.deepEqual(result.assumed, ['Squat'])
})

test('given values are kept', () => {
  const row = { name: 'rdl', sets: 4, reps: 8, weightKg: 82.5, as: 'RDLs 4x8' }
  const result = ok([row])
  assert.deepEqual(result.workout.rows, [
    { exercise: 'romanian-deadlift', sets: 4, assumed: false, reps: 8, weightKg: 82.5, as: 'RDLs 4x8' },
  ])
  assert.deepEqual(result.assumed, [])
  assert.equal(result.allowDuplicate, false)
  assert.equal(result.workout.source, 'assistant')
})

test('an unknown name rejects the whole request, with suggestions', () => {
  const errors = fails([{ name: 'Front Squat', sets: 3 }, { name: 'Squat' }])
  assert.equal(errors.length, 1)
  assert.equal(errors[0].row, 0)
  assert.ok(errors[0].suggestions.includes('Squat'))
  const running = fails([{ name: 'Running' }])
  assert.equal(running[0].suggestions, undefined)
})

test('an unknown name given only an effort or only muscles still gets suggestions', () => {
  for (const half of [{ effort: 'hard' }, { primary: ['quads'] }, { secondary: ['abs'] }]) {
    const [error] = fails([{ name: 'Front Squat', sets: 3, ...half }])
    assert.deepEqual(error.suggestions, ['Squat'], JSON.stringify(half))
  }
})

test('suggestions go only on the unknown-name error', () => {
  const errors = fails([{ name: 'Front Squat', weight: 80 }])
  assert.equal(errors.length, 2)
  const field = errors.find((e) => e.message.includes('"weight"'))
  assert.equal(field.suggestions, undefined)
  assert.deepEqual(errors.find((e) => e !== field).suggestions, ['Squat'])
})

test('a custom activity needs muscles and an effort', () => {
  assert.deepEqual(rowsOf({ name: ' Running ', effort: 'Moderate', primary: ['quads'] }), [
    { custom: 'Running', primary: ['quads'], secondary: [], effort: 'moderate' },
  ])
  assert.deepEqual(ok([{ name: 'Running', effort: 'light', primary: ['quads'] }]).assumed, [])
  assert.match(messages(fails([{ name: 'Running', effort: 'hard' }])), /primary/)
  assert.match(messages(fails([{ name: 'Running', primary: ['quads'] }])), /effort/)
  fails([{ name: 'Running', effort: 'hard', primary: [] }])
  fails([{ name: 'Running', effort: 'extreme', primary: ['quads'] }])
  fails([{ name: 'X', effort: 'hard', primary: ['nope'] }])
  fails([{ name: 'X', effort: 'hard', primary: ['quads'], secondary: ['nope'] }])
  fails([{ name: 'X', effort: 'hard', primary: 'quads' }])
})

test('a muscle is listed once, and as main if it has both roles', () => {
  const [row] = rowsOf({
    name: 'X',
    effort: 'hard',
    primary: ['lats', 'lats'],
    secondary: ['lats', 'biceps', 'biceps'],
  })
  assert.deepEqual(row.primary, ['lats'])
  assert.deepEqual(row.secondary, ['biceps'])
})

test('a note counts for nothing and has no sets', () => {
  const result = ok([{ name: 'Stretching', note: true, as: 'stretch 10 min' }])
  assert.deepEqual(result.workout.rows, [{ note: 'Stretching', as: 'stretch 10 min' }])
  assert.deepEqual(result.assumed, [])
  assert.deepEqual(rowsOf({ name: 'Squat', note: true }), [{ note: 'Squat' }])
  assert.deepEqual(rowsOf({ name: 'Squat', note: false })[0].exercise, 'squat')
})

test('a note refuses the fields it cannot store', () => {
  for (const [field, value] of [
    ['sets', 3],
    ['reps', 10],
    ['weightKg', 20],
    ['effort', 'hard'],
    ['primary', ['quads']],
    ['secondary', ['quads']],
  ]) {
    const errors = fails([{ name: 'Stretching', note: true, [field]: value }])
    assert.ok(messages(errors).includes(`"${field}"`), field)
  }
})

test('an unknown field is named, never dropped', () => {
  assert.match(messages(fails([{ name: 'Squat', weight: 80 }])), /"weight"/)
  assert.match(messages(fails([{ name: 'Squat', weightLb: 180 }])), /"weightLb"/)
  assert.match(messages(fails([{ name: 'Squat' }], { notes: 'felt good' })), /"notes"/)
})

test('a listed exercise takes neither effort nor muscles', () => {
  fails([{ name: 'Squat', effort: 'hard', primary: ['quads'] }])
  fails([{ name: 'Squat', effort: 'hard' }])
  fails([{ name: 'Squat', secondary: ['abs'] }])
})

test('numbers must be in range and are never converted', () => {
  ok([{ name: 'Squat', sets: 30, reps: 1000, weightKg: 1000 }])
  ok([{ name: 'Squat', sets: 1, reps: 1, weightKg: 0 }])
  for (const bad of [
    { sets: 100 }, // `100x5` read the wrong way round
    { sets: 0 },
    { sets: 31 },
    { sets: 2.5 },
    { sets: '4' },
    { sets: null },
    { reps: 0 },
    { reps: 1001 },
    { reps: 8.5 },
    { weightKg: -1 },
    { weightKg: 1001 },
    { weightKg: '80' },
    { weightKg: NaN },
    { as: 5 },
    { note: 'yes' },
  ]) {
    fails([{ name: 'Squat', ...bad }])
  }
})

test('there are 1 to 100 rows', () => {
  const squats = (n) => Array.from({ length: n }, () => ({ name: 'Squat' }))
  ok(squats(100))
  fails(squats(101))
  assert.equal(fails([])[0].row, null)
})

test('every bad row is reported', () => {
  const errors = fails([{ name: 'Squat' }, { name: 'Running' }, { name: '  ' }, { sets: 3 }])
  assert.deepEqual(errors.map((e) => e.row), [1, 2, 3])
})

test('any JSON value gets errors, not an exception', () => {
  for (const payload of [null, undefined, 5, 'Squat', [], {}, { exercises: 'Squat' }]) {
    const result = validateWorkout(payload, { now })
    assert.equal(result.ok, false, JSON.stringify(payload))
    assert.equal(result.errors[0].row, null)
  }
  fails([null])
  fails(['Squat'])
  fails([['Squat']])
  fails([{ name: 5 }])
})

test('source and allowDuplicate', () => {
  for (const source of ['assistant', 'paste', 'form']) {
    assert.equal(ok([{ name: 'Squat' }], { source }).workout.source, source)
  }
  assert.equal(ok([{ name: 'Squat' }], { allowDuplicate: true }).allowDuplicate, true)
  fails([{ name: 'Squat' }], { source: 'phone' })
  fails([{ name: 'Squat' }], { allowDuplicate: 'true' })
})

// Dates

const performed = (performedAt, at) => ok([{ name: 'Squat' }], { performedAt }, at).workout.performedAt
const badDate = (performedAt) => {
  const errors = fails([{ name: 'Squat' }], { performedAt })
  assert.equal(errors[0].row, null)
  assert.match(errors[0].message, /performedAt/)
}

test('no date, or today, means now', () => {
  assert.equal(performed(undefined), now.toISOString())
  assert.equal(performed('2027-01-10'), now.toISOString())
  const evening = new Date(2027, 0, 10, 20)
  assert.equal(performed('2027-01-10', evening), evening.toISOString())
})

test('a past date means 18:00 that day', () => {
  assert.equal(performed('2027-01-09'), new Date(2027, 0, 9, 18).toISOString())
  assert.equal(performed('2026-12-31'), new Date(2026, 11, 31, 18).toISOString())
})

test('a time with an offset is stored as UTC', () => {
  assert.equal(performed('2027-01-09T18:30:00+05:30'), '2027-01-09T13:00:00.000Z')
  assert.equal(performed('2027-01-08T18:30-08:00'), '2027-01-09T02:30:00.000Z')
  assert.equal(performed('2027-01-09T18:30:15.5Z'), '2027-01-09T18:30:15.500Z')
})

test('a time up to 5 minutes ahead is allowed', () => {
  const ahead = (ms) => new Date(+now + ms).toISOString()
  assert.equal(performed(ahead(5 * MIN)), ahead(5 * MIN))
  badDate(ahead(6 * MIN))
  badDate(ahead(H))
})

test('dates that are future, impossible or unclear are rejected', () => {
  for (const value of [
    '2027-01-11',
    '2027-02-30',
    '2026-02-30',
    '2026-13-01',
    '2026-02-30T10:00:00Z',
    '2027-01-09T25:00:00Z',
    '2027-01-09T10:00',
    '9 January',
    '',
    null,
    20270109,
  ]) {
    badDate(value)
  }
})

// Duplicates

const workout = (exercises, performedAt = '2027-01-09') => ok(exercises, { performedAt }).workout
const session = [
  { name: 'Squat', sets: 3, reps: 8, weightKg: 80 },
  { name: 'Climbing', effort: 'hard', primary: ['lats', 'forearm-flexors'], secondary: ['biceps'] },
  { name: 'Stretching', note: true },
]
const saved = { id: 'a', ...workout(session) }

test('the same rows on the same day are a duplicate, in any order', () => {
  const again = workout(
    [
      { name: 'Stretching', note: true, as: 'stretch' },
      {
        name: 'Climbing',
        effort: 'Hard',
        primary: ['forearm-flexors', 'lats'],
        secondary: ['biceps'],
      },
      { name: 'squats', reps: 8, weightKg: 80, as: '3x8' }, // sets assumed
    ],
    '2027-01-09T07:00:00' + offset(new Date(2027, 0, 9, 7)),
  )
  assert.equal(findDuplicate([saved], again), saved)
  assert.equal(findDuplicate([saved], saved), saved)
})

/** The local UTC offset at `date`, as `+HH:MM`. */
function offset(date) {
  const minutes = -date.getTimezoneOffset()
  const two = (n) => String(Math.floor(n)).padStart(2, '0')
  return `${minutes < 0 ? '-' : '+'}${two(Math.abs(minutes) / 60)}:${two(Math.abs(minutes) % 60)}`
}

test('different rows or a different day are not a duplicate', () => {
  const [squat, climbing, note] = session
  for (const rows of [
    [{ ...squat, weightKg: 85 }, climbing, note],
    [{ ...squat, reps: 5 }, climbing, note],
    [{ ...squat, sets: 4 }, climbing, note],
    [squat, { ...climbing, effort: 'light' }, note],
    [squat, { ...climbing, primary: ['lats'], secondary: ['biceps', 'forearm-flexors'] }, note],
    [squat, climbing, { name: 'Sauna', note: true }],
    [squat, climbing],
    [squat, squat, climbing, note],
  ]) {
    assert.equal(findDuplicate([saved], workout(rows)), null, JSON.stringify(rows))
  }
  assert.equal(findDuplicate([saved], workout(session, '2027-01-08')), null)
  assert.equal(findDuplicate([], saved), null)
})

test('broken saved workouts are passed over', () => {
  const broken = [
    null,
    {},
    { performedAt: saved.performedAt },
    { performedAt: saved.performedAt, rows: 'squat' },
    { performedAt: saved.performedAt, rows: [null, {}, { custom: 'X', primary: 'lats' }] },
    { performedAt: 'never', rows: saved.rows },
  ]
  assert.equal(findDuplicate([...broken, saved], saved), saved)
})

// One row of 4 sets and four rows of 1 are the same work, and count the same.
test('sets of a listed exercise are added up before comparing', () => {
  const squat = { name: 'Squat', reps: 8, weightKg: 80 }
  const four = Array.from({ length: 4 }, () => ({ ...squat, sets: 1 }))
  const whole = workout([{ ...squat, sets: 4 }])
  const split = workout(four)
  assert.equal(findDuplicate([whole], split), whole)
  assert.equal(findDuplicate([split], whole), split)
  const uneven = workout([{ ...squat, sets: 3 }, { ...squat, sets: 1 }])
  assert.equal(findDuplicate([whole], uneven), whole)
})

test('added-up sets keep different exercises, reps and weights apart', () => {
  const squat = { name: 'Squat', reps: 8, weightKg: 80 }
  const whole = workout([{ ...squat, sets: 4 }])
  const two = { ...squat, sets: 2 }
  for (const other of [
    { ...two, reps: 5 },
    { ...two, weightKg: 85 },
    { name: 'Squat', sets: 2, reps: 8 },
    { name: 'Squat', sets: 2, weightKg: 80 },
    { ...two, name: 'Deadlift' },
  ]) {
    assert.equal(findDuplicate([whole], workout([two, other])), null, JSON.stringify(other))
  }
  assert.equal(findDuplicate([whole], workout([two])), null)
  assert.equal(findDuplicate([whole], workout([two, two, two])), null)
})

test('assumed sets add up as the 3 they are saved as', () => {
  const bare = { name: 'Squat' }
  const one = { name: 'Squat', sets: 1 }
  const assumed = workout([bare])
  assert.equal(findDuplicate([assumed], workout([{ ...bare, sets: 3 }])), assumed)
  assert.equal(findDuplicate([assumed], workout([one, one, one])), assumed)
  const twice = workout([bare, bare])
  assert.equal(findDuplicate([twice], workout([{ ...bare, sets: 6 }])), twice)
  assert.equal(findDuplicate([assumed], twice), null)
  const mixed = workout([bare, one])
  assert.equal(findDuplicate([mixed], workout([{ ...bare, sets: 4 }])), mixed)
})

test('custom and note rows are not added up', () => {
  const climbing = { name: 'Climbing', effort: 'hard', primary: ['lats'], sets: 1 }
  const note = { name: 'Stretching', note: true }
  for (const [once, twice] of [
    [[climbing], [climbing, climbing]],
    [[{ ...climbing, sets: 2 }], [climbing, climbing]],
    [[note], [note, note]],
  ]) {
    assert.equal(findDuplicate([workout(once)], workout(twice)), null, JSON.stringify(twice))
  }
})

test('a hand-edited row with unusable sets is not added up', () => {
  const row = (sets) => ({ exercise: 'squat', sets })
  const day = (...rows) => ({ performedAt: saved.performedAt, rows })
  assert.equal(findDuplicate([day(row('4'), row('4'))], day(row('44'))), null)
  assert.equal(findDuplicate([day(row('2'), row('2'))], day(row(4))), null)
})

// Ids already used in saved history. Renaming an exercise must keep its old id.
const FROZEN_IDS = [
  'bench-press', 'incline-press', 'push-up', 'chest-fly', 'dip', 'push-up-plus',
  'overhead-press', 'lateral-raise', 'face-pull', 'reverse-fly', 'external-rotation', 'pull-up',
  'lat-pulldown', 'bent-over-row', 'shrug', 'barbell-curl', 'hammer-curl', 'reverse-curl',
  'triceps-pushdown', 'skull-crusher', 'wrist-curl', 'wrist-extension', 'farmers-carry',
  'deadlift', 'romanian-deadlift', 'good-morning', 'back-extension', 'bird-dog', 'squat',
  'leg-press', 'lunge', 'leg-extension', 'leg-curl', 'nordic-curl', 'hip-thrust',
  'lateral-band-walk', 'clamshell', 'copenhagen-plank', 'standing-calf-raise', 'tibialis-raise',
  'single-leg-balance', 'hanging-leg-raise', 'cable-crunch', 'ab-wheel-rollout', 'dead-bug',
  'side-plank', 'pallof-press', 'woodchop', 'neck-curl', 'neck-extension',
]

test('no exercise id used by saved history has gone', () => {
  assert.equal(new Set(FROZEN_IDS).size, 50)
  for (const id of FROZEN_IDS) assert.ok(Object.hasOwn(exerciseById, id), id)
})

test('a change holds only the fields sent', () => {
  const time = validateChange({ performedAt: '2027-01-09T09:30:00+00:00' }, { now })
  assert.deepEqual(time, { ok: true, changes: { performedAt: '2027-01-09T09:30:00.000Z' }, assumed: [] })
  const rows = validateChange({ exercises: [{ name: 'Squat' }] }, { now })
  assert.deepEqual(rows, {
    ok: true,
    changes: { rows: [{ exercise: 'squat', sets: 3, assumed: true }] },
    assumed: ['Squat'],
  })
})

test('a change that is empty, invalid or has other fields is refused', () => {
  const refused = [
    {},
    null,
    [],
    { source: 'form' },
    { performedAt: '2027-01-09', allowDuplicate: true },
    { performedAt: null },
    { performedAt: '2027-01-09T09:30:00' },
    { performedAt: '2027-02-01' },
    { exercises: [] },
    { exercises: null },
    { exercises: [{ name: 'Front Squat' }] },
  ]
  for (const change of refused) {
    const result = validateChange(change, { now })
    assert.equal(result.ok, false, JSON.stringify(change))
    assert.ok(result.errors.length, JSON.stringify(change))
  }
})
