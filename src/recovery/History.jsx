// Every saved workout, newest first. The file can be edited by hand, so nothing
// in it is shown without checking what it is.
import { useState } from 'react'
import { exerciseById } from '../data'
import { changeableIds } from '../workouts/draft'
import { button, heading, strongButton, tag, when } from './ui'

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const text = (value, otherwise) => (typeof value === 'string' && value ? value : otherwise)

const title = (row) => {
  if (!isObject(row)) return 'Unreadable row'
  if (row.exercise !== undefined) {
    if (Object.hasOwn(exerciseById, row.exercise)) return exerciseById[row.exercise].name
    return 'Unknown exercise'
  }
  if (row.custom !== undefined) return text(row.custom, 'Unnamed activity')
  return text(row.note, 'Unreadable row')
}

function amounts({ sets, reps, weightKg, effort }) {
  return [
    Number.isFinite(sets) && `${sets} ${sets === 1 ? 'set' : 'sets'}`,
    Number.isFinite(reps) && `${reps} ${reps === 1 ? 'rep' : 'reps'}`,
    Number.isFinite(weightKg) && `${weightKg} kg`,
    typeof effort === 'string' && `${effort.toLowerCase()} effort`,
  ]
    .filter(Boolean)
    .join(' · ')
}

function HistoryRow({ row }) {
  const known = isObject(row)
  return (
    <li className="text-sm">
      <p className="flex flex-wrap items-center gap-x-2 wrap-anywhere text-zinc-200">
        {title(row)}
        {known && row.note !== undefined && <span className={tag}>note</span>}
        {known && Boolean(row.assumed) && <span className={tag}>assumed</span>}
      </p>
      {known && amounts(row) && <p className="text-xs text-zinc-400">{amounts(row)}</p>}
      {known && typeof row.as === 'string' && (
        <p className="text-xs wrap-anywhere text-zinc-500">As written: {row.as}</p>
      )}
    </li>
  )
}

const time = (workout) => Date.parse(workout?.performedAt) || 0

/** `onDelete(id)` resolves to `{ ok, error? }`. */
export default function History({ workouts, loaded, readOnly, onEdit, onDelete, onClose }) {
  // Held by id, since a poll can move the entries.
  const [asking, setAsking] = useState(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(null)
  const newestFirst = [...workouts].sort((a, b) => time(b) - time(a))
  const changeable = changeableIds(workouts)

  async function remove(id) {
    setBusy(true)
    setFailed(null)
    const result = await onDelete(id)
    setBusy(false)
    setAsking(null)
    if (!result.ok) setFailed(result.error ?? 'Not deleted.')
  }

  return (
    <section aria-label="History" className="p-3">
      <header className="flex items-center justify-between gap-2">
        <h2 className={`${heading} mb-0!`}>History</h2>
        <button type="button" disabled={busy} onClick={onClose} className={button}>
          Close
        </button>
      </header>
      {failed && (
        <p role="alert" className="mt-2 border-l-2 border-zinc-300 pl-2 text-xs wrap-anywhere text-zinc-100">
          {failed}
        </p>
      )}
      {!newestFirst.length && (
        <p className="mt-2 text-sm text-zinc-400">
          {loaded ? 'No workouts yet.' : 'The history has not loaded.'}
        </p>
      )}
      <ul className="mt-2 space-y-2">
        {newestFirst.map((workout, i) => {
          const id = text(workout?.id, null)
          // Without an id of its own, an entry cannot be replaced or deleted.
          const canChange = !readOnly && changeable.has(id)
          const date = when(workout?.performedAt)
          return (
            <li key={`${i} ${id}`} className="rounded-lg border border-white/10 p-2.5">
              <h3 className="text-xs font-semibold text-zinc-300">
                {date ?? (isObject(workout) ? 'No readable date' : 'Unreadable entry')}
              </h3>
              {Array.isArray(workout?.rows) ? (
                <ul className="mt-1.5 space-y-1.5">
                  {workout.rows.map((row, n) => (
                    <HistoryRow key={n} row={row} />
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 text-sm text-zinc-400">No readable exercises.</p>
              )}
              {canChange && asking !== id && (
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onEdit(workout)}
                    aria-label={`Edit workout of ${date ?? 'unknown date'}`}
                    className={button}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setAsking(id)}
                    aria-label={`Delete workout of ${date ?? 'unknown date'}`}
                    className={button}
                  >
                    Delete
                  </button>
                </div>
              )}
              {canChange && asking === id && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-100">
                  Delete this workout?
                  <button type="button" disabled={busy} onClick={() => remove(id)} className={strongButton}>
                    Delete
                  </button>
                  <button type="button" disabled={busy} onClick={() => setAsking(null)} className={button}>
                    Keep
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
