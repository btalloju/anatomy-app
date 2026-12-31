// What is selected, and how it is written in the address:
//   #muscle/serratus,bone-scapula*,rhomboids/hide
// `*` marks the item being read (the first if unmarked) and `/hide` hides
// everything else. An exercise is always a single item.
import { exerciseById, itemById } from './index.js'

const make = (type, ids, focus, hidden) => ({ type, ids, focus, hidden })

export function parse(hash) {
  const [type, list = '', flag] = hash.slice(1).split('/')
  const table = { muscle: itemById, exercise: exerciseById }[type]
  if (!table) return null

  const entries = list.split(',').map((text) => ({ id: text.replace(/\*$/, ''), marked: text.endsWith('*') }))
  const known = entries.filter((e) => Object.hasOwn(table, e.id))
  let ids = [...new Set(known.map((e) => e.id))]
  if (type === 'exercise') ids = ids.slice(0, 1)
  if (!ids.length) return null

  const focus = known.find((e) => e.marked && ids.includes(e.id))?.id ?? ids[0]
  return make(type, ids, focus, flag === 'hide')
}

export function format({ type, ids, focus, hidden }) {
  const list = ids.map((id) => (id === focus && id !== ids[0] ? `${id}*` : id))
  return `#${type}/${list.join(',')}${hidden ? '/hide' : ''}`
}

export function add(selection, id) {
  if (!selection) return make('muscle', [id], id, false)
  if (selection.type !== 'muscle' || selection.ids.includes(id)) return selection
  return { ...selection, ids: [...selection.ids, id] }
}

export function remove(selection, id) {
  const ids = selection.ids.filter((other) => other !== id)
  if (!ids.length) return selection
  return { ...selection, ids, focus: selection.focus === id ? ids[0] : selection.focus }
}

export const focusOn = (selection, id) => ({ ...selection, focus: id })

/** A plain pick: read an item already selected, otherwise start over with it. */
export function pick(selection, id) {
  if (selection?.type === 'muscle' && selection.ids.includes(id)) return focusOn(selection, id)
  return make('muscle', [id], id, selection?.hidden ?? false)
}

export const pickExercise = (selection, id) => make('exercise', [id], id, selection?.hidden ?? false)

export const toggleHidden = (selection) => ({ ...selection, hidden: !selection.hidden })

/** Whether a stray tap on the background may clear the selection. */
export const canDismiss = (selection) => !!selection && !selection.hidden && selection.ids.length === 1

/** The camera stays put while anything from before is still selected. */
export const keepsCamera = (before, after) =>
  !!before && !!after && before.type === after.type && after.ids.some((id) => before.ids.includes(id))
