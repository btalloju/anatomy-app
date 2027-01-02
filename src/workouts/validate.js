// Turns a workout as sent (by an assistant, Paste JSON or the form) into the
// rows that are saved, or says what is wrong with it. A request is saved whole
// or not at all, and nothing sent is ever quietly left out.
import { muscleById } from '../data/index.js'
import { matchExercise, suggestExercises } from './names.js'

const PAYLOAD_KEYS = ['performedAt', 'exercises', 'allowDuplicate', 'source']
const ROW_KEYS = ['name', 'sets', 'reps', 'weightKg', 'as', 'effort', 'primary', 'secondary', 'note']
const CHANGE_KEYS = ['performedAt', 'exercises']
const SOURCES = ['assistant', 'paste', 'form']
const EFFORTS = ['light', 'moderate', 'hard']
const MAX_ROWS = 100
const ASSUMED_SETS = 3
const AHEAD_MS = 5 * 60e3
const PAST_HOUR = 18
const BAD_DATE =
  '"performedAt" must be a date (2027-01-31) or a time with an offset (2027-01-31T18:30:00+01:00), and not in the future.'

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

const unknownKeys = (object, allowed) =>
  Object.keys(object)
    .filter((key) => !allowed.includes(key))
    .map((key) =>
      key.startsWith('weight')
        ? `Unknown field "${key}". Send weights in kilograms as "weightKg".`
        : `Unknown field "${key}".`,
    )

const DATE = /^(\d{4})-(\d{2})-(\d{2})(T(\d{2}):\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/

/**
 * When the workout was done: a Date, or null if `value` is not a past or present
 * date. A date alone is read as local time, and today's date means now.
 */
function performedDate(value, now) {
  if (value === undefined) return now
  const parts = typeof value === 'string' && DATE.exec(value)
  if (!parts) return null
  const [year, month, day] = parts.slice(1, 4).map(Number)
  // Date rolls 30 February over into March instead of refusing it.
  const calendar = new Date(Date.UTC(year, month - 1, day))
  if (calendar.toISOString().slice(0, 10) !== value.slice(0, 10)) return null

  if (parts[4]) {
    if (Number(parts[5]) > 23) return null
    const at = new Date(value)
    return at - now <= AHEAD_MS ? at : null // also null when `at` is invalid
  }
  const at = new Date(year, month - 1, day, PAST_HOUR)
  if (at.toDateString() === now.toDateString()) return now
  return at < now ? at : null
}

const isInteger = (min, max) => (v) => Number.isInteger(v) && v >= min && v <= max
const NUMBERS = {
  sets: [isInteger(1, 30), 'a whole number from 1 to 30'],
  reps: [isInteger(1, 1000), 'a whole number from 1 to 1000'],
  weightKg: [(v) => Number.isFinite(v) && v >= 0 && v <= 1000, 'a number from 0 to 1000'],
}

const isMuscle = (id) => typeof id === 'string' && Object.hasOwn(muscleById, id)

/** One sent row as `{ row }` to save, or `{ problems, unknown?, suggestions? }`. */
function readRow(sent) {
  if (!isObject(sent)) return { problems: ['Each exercise must be an object.'] }
  const problems = unknownKeys(sent, ROW_KEYS)
  const name = typeof sent.name === 'string' ? sent.name.trim() : ''
  if (!name) return { problems: [...problems, '"name" is required.'] }

  for (const [field, [valid, expected]] of Object.entries(NUMBERS)) {
    if (sent[field] !== undefined && !valid(sent[field])) {
      problems.push(`"${field}" must be ${expected}.`)
    }
  }
  if (sent.as !== undefined && typeof sent.as !== 'string') problems.push('"as" must be text.')
  if (sent.note !== undefined && typeof sent.note !== 'boolean') {
    problems.push('"note" must be true or false.')
  }

  const given = (...fields) => fields.filter((field) => sent[field] !== undefined)
  const pick = (...fields) => Object.fromEntries(given(...fields).map((f) => [f, sent[f]]))
  const done = (row) => (problems.length ? { problems } : { row: { ...row, ...pick('as') } })

  if (sent.note === true) {
    for (const field of given('sets', 'reps', 'weightKg', 'effort', 'primary', 'secondary')) {
      problems.push(`A note counts for nothing, so it cannot have "${field}".`)
    }
    return done({ note: name })
  }

  const exercise = matchExercise(name)
  if (exercise) {
    for (const field of given('effort', 'primary', 'secondary')) {
      problems.push(`"${exercise.name}" is a listed exercise, so it cannot have "${field}".`)
    }
    const assumed = sent.sets === undefined
    return {
      ...done({
        exercise: exercise.id,
        sets: assumed ? ASSUMED_SETS : sent.sets,
        assumed,
        ...pick('reps', 'weightKg'),
      }),
      assumed: assumed ? exercise.name : undefined,
    }
  }

  if (sent.effort === undefined || sent.primary === undefined) {
    const unknown = `Unknown exercise "${name}". Use a listed name, or give "effort" and "primary" muscles, or mark it as a note.`
    const suggestions = suggestExercises(name)
    return {
      problems: [...problems, unknown],
      unknown,
      ...(suggestions.length && { suggestions }),
    }
  }

  const effort = typeof sent.effort === 'string' ? sent.effort.toLowerCase() : ''
  if (!EFFORTS.includes(effort)) {
    problems.push(`"${name}" is not a listed exercise, so "effort" must be light, moderate or hard.`)
  }
  const { primary, secondary = [] } = sent
  if (!Array.isArray(primary) || !primary.length) {
    problems.push(`"${name}" is not a listed exercise, so "primary" must list at least one muscle id.`)
  }
  for (const [field, ids] of Object.entries({ primary, secondary })) {
    if (ids === undefined) continue
    if (!Array.isArray(ids)) problems.push(`"${field}" must be a list of muscle ids.`)
    else {
      for (const id of ids) {
        if (!isMuscle(id)) problems.push(`Unknown muscle id ${JSON.stringify(id)} in "${field}".`)
      }
    }
  }
  if (problems.length) return { problems }

  const main = [...new Set(primary)]
  return done({
    custom: name,
    primary: main,
    secondary: [...new Set(secondary)].filter((id) => !main.includes(id)),
    effort,
    ...pick('sets', 'reps', 'weightKg'),
  })
}

function errorList() {
  const errors = []
  const fail = (message, row = null, suggestions) =>
    errors.push({ row, message, ...(suggestions && { suggestions }) })
  return { errors, fail }
}

/** The sent "exercises" as rows to save. Problems go to `fail`. */
function readRows(exercises, fail) {
  const rows = []
  const assumed = []
  if (!Array.isArray(exercises) || exercises.length < 1 || exercises.length > MAX_ROWS) {
    fail(`"exercises" must be a list of 1 to ${MAX_ROWS} rows.`)
    return { rows, assumed }
  }
  exercises.forEach((sent, index) => {
    const read = readRow(sent)
    if (read.problems) {
      for (const message of read.problems) {
        fail(message, index, message === read.unknown ? read.suggestions : undefined)
      }
      return
    }
    rows.push(read.row)
    if (read.assumed) assumed.push(read.assumed)
  })
  return { rows, assumed }
}

export function validateWorkout(payload, { now = new Date() } = {}) {
  const { errors, fail } = errorList()

  if (!isObject(payload)) {
    fail('A workout must be a JSON object with an "exercises" list.')
    return { ok: false, errors }
  }
  unknownKeys(payload, PAYLOAD_KEYS).forEach((message) => fail(message))

  const { exercises, source = 'assistant', allowDuplicate = false } = payload
  if (!SOURCES.includes(source)) fail(`"source" must be one of ${SOURCES.join(', ')}.`)
  if (typeof allowDuplicate !== 'boolean') fail('"allowDuplicate" must be true or false.')

  const performedAt = performedDate(payload.performedAt, now)
  if (!performedAt) fail(BAD_DATE)

  const { rows, assumed } = readRows(exercises, fail)

  if (errors.length) return { ok: false, errors }
  return {
    ok: true,
    workout: { performedAt: performedAt.toISOString(), source, rows },
    allowDuplicate,
    assumed,
  }
}

/**
 * A change to a saved workout: a new "performedAt", new "exercises" or both.
 * `changes` holds only what was sent, so that nothing else is rebuilt.
 */
export function validateChange(payload, { now = new Date() } = {}) {
  const { errors, fail } = errorList()
  const sent = isObject(payload) ? payload : {}
  unknownKeys(sent, CHANGE_KEYS).forEach((message) => fail(message))
  if (!CHANGE_KEYS.some((key) => sent[key] !== undefined)) {
    fail('A change must be a JSON object with "performedAt", "exercises" or both.')
  }

  const changes = {}
  let assumed = []
  if (sent.performedAt !== undefined) {
    const performedAt = performedDate(sent.performedAt, now)
    if (performedAt) changes.performedAt = performedAt.toISOString()
    else fail(BAD_DATE)
  }
  if (sent.exercises !== undefined) {
    const read = readRows(sent.exercises, fail)
    changes.rows = read.rows
    assumed = read.assumed
  }

  if (errors.length) return { ok: false, errors }
  return { ok: true, changes, assumed }
}

const sorted = (ids) => (Array.isArray(ids) ? [...ids].sort() : [])

/** What makes two rows the same work. `as`, `assumed` and a custom name are left out. */
function identity(row) {
  const what =
    row?.exercise !== undefined
      ? ['exercise', row.exercise]
      : row?.custom !== undefined
        ? ['custom', sorted(row.primary), sorted(row.secondary), row.effort]
        : ['note', row?.note]
  return JSON.stringify([...what, row?.sets, row?.reps, row?.weightKg])
}

/**
 * Listed-exercise rows at the same reps and weight, as one row with their sets
 * added up, which is how they count: four rows of 1 set are one row of 4.
 * Custom and note rows are kept apart, as are rows with no usable sets.
 */
function addSets(rows) {
  const totals = new Map()
  const others = []
  for (const row of rows) {
    if (row?.exercise === undefined || !Number.isFinite(row.sets)) {
      others.push(row)
      continue
    }
    const key = JSON.stringify([row.exercise, row.reps, row.weightKg])
    totals.set(key, { ...row, sets: row.sets + (totals.get(key)?.sets ?? 0) })
  }
  return [...others, ...totals.values()]
}

const localDay = (workout) => new Date(workout?.performedAt ?? NaN).toDateString()

const contents = (workout) =>
  JSON.stringify(Array.isArray(workout?.rows) ? addSets(workout.rows).map(identity).sort() : null)

/** A saved workout of the same local day with the same work, in any order, or null. */
export function findDuplicate(workouts, workout) {
  const day = localDay(workout)
  const rows = contents(workout)
  return workouts.find((saved) => localDay(saved) === day && contents(saved) === rows) ?? null
}
