// Estimated recovery time left for each muscle, worked out from saved workouts
// and the time now. Nothing here is stored. The numbers are estimates chosen for
// this app, not measurements of anyone's body.
//
// Rows come from a file that can be edited by hand, so anything that names
// nothing known counts nothing instead of failing.
import { exerciseById, muscleById } from '../data/index.js'

const HOUR = 3600e3
const HALF_LIFE_HOURS = 24
const MAX_LOAD = 8
const ASSISTING = 0.5
const EFFORT_DOSE = { light: 2, moderate: 4, hard: 8 }
/** A workout this far ahead of `now` is clock drift, and counts as now. */
const AHEAD_MS = 5 * 60e3
const HISTORY_MS = 96 * HOUR

/** What a row trains: the dose to a main muscle, and each muscle's role. */
function worked(row) {
  let dose, primary, secondary, label
  if (row?.exercise !== undefined) {
    if (!Object.hasOwn(exerciseById, row.exercise)) return null
    ;({ primary, secondary, name: label } = exerciseById[row.exercise])
    dose = row.sets
  } else if (row?.custom !== undefined) {
    if (!Object.hasOwn(EFFORT_DOSE, row.effort)) return null
    ;({ primary, secondary, custom: label } = row)
    dose = EFFORT_DOSE[row.effort]
  } else return null
  if (!Number.isFinite(dose) || dose <= 0) return null

  const roles = {}
  const add = (ids, role) => {
    if (!Array.isArray(ids)) return
    for (const id of ids) if (Object.hasOwn(muscleById, id)) roles[id] ??= role
  }
  add(primary, 'main') // first, so a muscle named twice is main only
  add(secondary, 'assisting')
  return { label, dose, roles }
}

/** `{ [muscleId]: dose }` for one row. */
export function doseOf(row) {
  const { dose, roles } = worked(row) ?? { roles: {} }
  return Object.fromEntries(
    Object.entries(roles).map(([id, role]) => [id, role === 'main' ? dose : dose * ASSISTING]),
  )
}

/** Workouts that have happened by `now`, oldest first, each with its time `at`. */
const past = (workouts, now) =>
  workouts
    .map((workout) => ({ workout, at: Date.parse(workout?.performedAt) }))
    .filter(({ at }) => at <= +now + AHEAD_MS)
    .map(({ workout, at }) => ({ workout, at: Math.min(at, +now) }))
    .sort((a, b) => a.at - b.at)

const rowsOf = (workout) => (Array.isArray(workout.rows) ? workout.rows : [])

const decayed = (load, ms) => load * 2 ** (-ms / HOUR / HALF_LIFE_HOURS)

function band(hoursLeft) {
  if (hoursLeft <= 0) return null
  if (hoursLeft <= 24) return 'light'
  return hoursLeft <= 48 ? 'moderate' : 'heavy'
}

/** `{ [muscleId]: { load, hoursLeft, readyAt, band } }` for every muscle ever loaded. */
export function recovery(workouts, now) {
  // Each muscle is decayed only when it is next loaded, then once to `now`, so
  // rounding cannot build up and leave a recovered muscle just above 1.
  const last = {}
  for (const { workout, at } of past(workouts, now)) {
    const doses = {}
    for (const row of rowsOf(workout)) {
      for (const [id, dose] of Object.entries(doseOf(row))) doses[id] = (doses[id] ?? 0) + dose
    }
    for (const [id, dose] of Object.entries(doses)) {
      const left = last[id] ? decayed(last[id].load, at - last[id].at) : 0
      last[id] = { load: Math.min(MAX_LOAD, left + dose), at }
    }
  }

  return Object.fromEntries(
    Object.entries(last).map(([id, { load: then, at }]) => {
      const load = decayed(then, now - at)
      const hoursLeft = load > 1 ? HALF_LIFE_HOURS * Math.log2(load) : 0
      const readyAt = new Date(+now + hoursLeft * HOUR)
      return [id, { load, hoursLeft, readyAt, band: band(hoursLeft) }]
    }),
  )
}

/** The rows of the last 96 hours that trained a muscle, newest first. */
export function contributions(workouts, muscleId, now) {
  return past(workouts, now)
    .filter(({ at }) => now - at <= HISTORY_MS)
    .reverse()
    .flatMap(({ workout }) =>
      rowsOf(workout).flatMap((row) => {
        const { label, roles } = worked(row) ?? { roles: {} }
        if (!Object.hasOwn(roles, muscleId)) return []
        return {
          workoutId: workout.id,
          performedAt: workout.performedAt,
          label,
          sets: row.sets,
          effort: row.exercise === undefined ? row.effort : undefined,
          role: roles[muscleId],
          assumed: Boolean(row.assumed),
        }
      }),
    )
}
