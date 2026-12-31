import { MUSCLES, GROUPS } from './muscles.js'
import { EXERCISES } from './exercises.js'

export { MUSCLES, GROUPS, EXERCISES }

export const muscleById = Object.fromEntries(MUSCLES.map((m) => [m.id, m]))
export const exerciseById = Object.fromEntries(EXERCISES.map((e) => [e.id, e]))

export const meshKey = (name) =>
  name.toLowerCase().replace(/\b(left|right) /g, '').replace(/ \(2\)$/, '')

export const muscleForMesh = (name) => {
  const key = meshKey(name)
  return MUSCLES.find((m) => m.match.test(key))
}

export const exercisesFor = (muscleId) => ({
  primary: EXERCISES.filter((e) => e.primary.includes(muscleId)),
  secondary: EXERCISES.filter((e) => e.secondary.includes(muscleId)),
})
