// Matches the names people write to the exercises the app knows. Only an exact
// name or a listed alias matches, so "Front Squat" is never counted as a Squat.
import { EXERCISES } from '../data/index.js'

export const ALIASES = {
  Bench: 'Bench Press',
  RDL: 'Romanian Deadlift',
  OHP: 'Overhead Press',
  'Back Squat': 'Squat',
  'Incline Bench': 'Incline Press',
  'Incline Bench Press': 'Incline Press',
  'Barbell Row': 'Bent-Over Row',
  'Farmer Carry': "Farmer's Carry",
  'Tricep Pushdown': 'Triceps Pushdown',
}

const EQUIPMENT = /\((barbell|dumbbell|machine|cable|smith machine|band|bodyweight|kettlebell)\)$/
/** Words too common to suggest anything by: "Step-Up" is not like "Push-Up". */
const COMMON = new Set(['up'])

const bare = (name) => name.toLowerCase().trim().replace(EQUIPMENT, '').trim()

const singular = (word) => {
  if (word.endsWith('ies')) return `${word.slice(0, -3)}y`
  if (/(ches|sses)$/.test(word)) return word.slice(0, -2)
  return word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word
}

/** What two spellings of one name have in common: "Push ups" and "Push-Up" are "pushup". */
const key = (name) =>
  bare(name)
    .replace(/[^\s-]+$/, singular)
    .replace(/[\s'’-]/g, '')

const words = (name) =>
  new Set(
    bare(name)
      .replace(/['’]/g, '')
      .split(/[^a-z]+/)
      .filter(Boolean)
      .map(singular)
      .filter((word) => !COMMON.has(word)),
  )

const byName = Object.fromEntries(EXERCISES.map((e) => [e.name, e]))
// A Map, so that a name like "constructor" finds nothing.
const byKey = new Map([
  ...EXERCISES.map((e) => [key(e.name), e]),
  ...Object.entries(ALIASES).map(([alias, name]) => [key(alias), byName[name]]),
])

export function matchExercise(name) {
  return typeof name === 'string' ? (byKey.get(key(name)) ?? null) : null
}

/** Up to 3 exercise names that share words with an unknown name, closest first. */
export function suggestExercises(name) {
  if (typeof name !== 'string') return []
  const wanted = words(name)
  const close = EXERCISES.map((exercise) => {
    const own = [...words(exercise.name)]
    const shared = own.filter((word) => wanted.has(word)).length
    return { name: exercise.name, shared, part: shared / own.length }
  })
    .filter(({ shared }) => shared)
    .sort((a, b) => b.shared - a.shared || b.part - a.part)
    .map((e) => e.name)
  // A chin-up is a pull-up with the other grip, which no shared word shows.
  if (key(name).includes('chinup')) close.unshift('Pull-Up')
  return [...new Set(close)].slice(0, 3)
}
