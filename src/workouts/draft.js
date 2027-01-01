// A draft is a workout in the shape the API takes, on its way to the review
// list: either read from pasted text, or made from a saved workout to edit it.
// Nothing is tidied on the way, so the review can point at whatever is wrong.
import { exerciseById } from '../data/index.js'

const SOURCES = ['assistant', 'paste', 'form']

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

/** Where the `{` at `start` is closed, or -1. Braces inside strings do not count. */
function closing(text, start) {
  let depth = 0
  let quoted = false
  for (let i = start; i < text.length; i++) {
    const char = text[i]
    if (quoted) {
      if (char === '\\') i++
      else if (char === '"') quoted = false
    } else if (char === '"') quoted = true
    else if (char === '{') depth++
    else if (char === '}' && --depth === 0) return i
  }
  return -1
}

/** Every outermost `{…}` in the text that is a workout. */
function workoutsIn(text) {
  const found = []
  for (let start = text.indexOf('{'); start >= 0; start = text.indexOf('{', start + 1)) {
    const end = closing(text, start)
    if (end < 0) continue // a brace on its own, in a sentence
    try {
      const value = JSON.parse(text.slice(start, end + 1))
      if (isObject(value) && Array.isArray(value.exercises)) found.push(value)
    } catch {
      // Braces in a sentence, or damaged JSON.
    }
    start = end
  }
  return found
}

/**
 * The workout in what an assistant replied, code fences and sentences around it
 * included. `{ ok: true, draft }` or `{ ok: false, message }`.
 */
export function parsePaste(text) {
  const found = workoutsIn(String(text))
  if (found.length !== 1) {
    const message = found.length
      ? 'There is more than one workout in that text. Paste them one at a time.'
      : 'No workout found in that text. Paste the whole JSON the assistant gave you, from the first { to the last }.'
    return { ok: false, message }
  }
  // Whether to save a second copy of a session is asked here, not taken from the text.
  const { allowDuplicate: _, ...draft } = found[0]
  return { ok: true, draft: { ...draft, source: 'paste' } }
}

/**
 * The ids by which a workout can be replaced or deleted: those that one entry
 * has and no other. The file may be hand-edited.
 */
export function changeableIds(workouts) {
  const seen = new Set()
  const repeated = new Set()
  for (const workout of workouts) {
    const id = workout?.id
    if (typeof id !== 'string' || !id) continue
    if (seen.has(id)) repeated.add(id)
    seen.add(id)
  }
  // Not Set's own difference(), which older phone browsers lack.
  return new Set([...seen].filter((id) => !repeated.has(id)))
}

const pick = (row, ...fields) =>
  Object.fromEntries(fields.filter((f) => row[f] !== undefined).map((f) => [f, row[f]]))

function toRow(row) {
  if (!isObject(row)) return {}
  const amounts = pick(row, 'reps', 'weightKg', 'as')
  if (row.exercise !== undefined) {
    // An id the app no longer knows is sent as the name, and so gets flagged.
    const name = Object.hasOwn(exerciseById, row.exercise)
      ? exerciseById[row.exercise].name
      : String(row.exercise)
    // Assumed sets are left out, so that they are still marked as assumed.
    return { name, ...(!row.assumed && pick(row, 'sets')), ...amounts }
  }
  if (row.custom !== undefined) {
    return { name: row.custom, ...pick(row, 'effort', 'primary', 'secondary', 'sets'), ...amounts }
  }
  return { name: row.note, note: true, ...pick(row, 'as') }
}

/** A saved workout as the payload that replaces it with itself. It may be hand-edited. */
export function toPayload(workout) {
  return {
    // Left out, a date would mean now and quietly move the workout.
    performedAt: typeof workout?.performedAt === 'string' ? workout.performedAt : '',
    // Left out, the source would become "assistant".
    source: SOURCES.includes(workout?.source) ? workout.source : 'form',
    exercises: Array.isArray(workout?.rows) ? workout.rows.map(toRow) : [],
  }
}
