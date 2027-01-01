// What the recovery view says in words about the state `recovery()` gives.
import { muscleById } from '../data/index.js'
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
