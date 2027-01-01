// What the recovery view says in words about the state `recovery()` gives.
import { exerciseById, muscleById } from '../data/index.js'
import { contributions, recovery } from './recovery.js'

const DAY = 24 * 3600e3
/** Colour that lasts less than this is never seen: the screen's clock ticks each minute. */
const SEEN_HOURS = 1 / 60

/** The muscles still recovering, longest wait first. */
export function recoveringList(state) {
  return Object.entries(state)
    .filter(([, { band }]) => band)
    .sort(([, a], [, b]) => b.hoursLeft - a.hoursLeft)
    .map(([id, { band, hoursLeft, readyAt }]) => {
      const { name, buried } = muscleById[id]
      return { id, name, band, hoursLeft, readyAt, buried }
    })
}

/** "48 h left". Rounded up, so that a muscle past a band's limit is not named as at it. */
export function timeLeft(hours) {
  // The allowance keeps 48 h that came out of logarithms as 48.000000000001 at 48.
  return hours < 1 ? 'under 1 h left' : `${Math.ceil(hours - 1e-9)} h left`
}

const midnight = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())

/** "ready around tomorrow morning", in local time. */
export function readyPhrase(readyAt, now) {
  // Rounded, because a day with a clock change is not 24 hours long.
  const days = Math.round((midnight(readyAt) - midnight(now)) / DAY)
  const day = ['this', 'tomorrow'][days] ?? readyAt.toLocaleDateString('en-US', { weekday: 'long' })
  const hour = readyAt.getHours()
  const part = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'
  return `ready around ${day} ${part}`
}

/**
 * For a muscle that was trained and has no colour now: whether any of the
 * sessions listed for it ever gave it one, counting what was left from before.
 */
export function uncolouredPhrase(workouts, muscleId, now) {
  const coloured = contributions(workouts, muscleId, now).some(({ performedAt }) => {
    const then = recovery(workouts, new Date(Date.parse(performedAt)))
    return then[muscleId]?.hoursLeft > SEEN_HOURS
  })
  return coloured ? 'Recovered.' : 'Logged, too light to colour.'
}

/** Buried muscles do not show their colour on the body, so the view says so. */
export function underneathNote(list) {
  const count = list.filter((muscle) => muscle.buried).length
  if (!count) return null
  return count === 1
    ? '1 recovering muscle is underneath'
    : `${count} recovering muscles are underneath`
}

// Saved workouts can be edited by hand, so nothing in a row is shown unchecked.

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const textOr = (value, otherwise) => (typeof value === 'string' && value ? value : otherwise)

export function rowTitle(row) {
  if (!isObject(row)) return 'Unreadable row'
  if (row.exercise !== undefined) {
    if (Object.hasOwn(exerciseById, row.exercise)) return exerciseById[row.exercise].name
    return 'Unknown exercise'
  }
  if (row.custom !== undefined) return textOr(row.custom, 'Unnamed activity')
  return textOr(row.note, 'Unreadable row')
}

export function rowAmounts(row) {
  if (!isObject(row)) return ''
  const { sets, reps, weightKg, effort } = row
  return [
    Number.isFinite(sets) && `${sets} ${sets === 1 ? 'set' : 'sets'}`,
    Number.isFinite(reps) && `${reps} ${reps === 1 ? 'rep' : 'reps'}`,
    Number.isFinite(weightKg) && `${weightKg} kg`,
    typeof effort === 'string' && `${effort.toLowerCase()} effort`,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** One saved row in a line. */
export const rowSummary = (row) => [rowTitle(row), rowAmounts(row)].filter(Boolean).join(' · ')
