// The add form, the review of pasted JSON and the edit form. It works on the
// payload itself and checks it with the API's own rules, so nothing pasted is
// dropped without being seen.
import { useEffect, useId, useRef, useState } from 'react'
import { EXERCISES, MUSCLES, muscleById } from '../data'
import { matchExercise } from '../workouts/names'
import { validateWorkout } from '../workouts/validate'
import { button, caption, field, heading, strongButton, tag } from './ui'

const KINDS = { exercise: 'Listed exercise', custom: 'Custom activity', note: 'Note' }
const FIELDS = {
  exercise: ['name', 'sets', 'reps', 'weightKg', 'as', 'note'],
  custom: ['name', 'sets', 'reps', 'weightKg', 'as', 'note', 'effort', 'primary', 'secondary'],
  note: ['name', 'as', 'note'],
}
const NUMBERS = [
  ['sets', 'Sets', 'numeric'],
  ['reps', 'Reps', 'numeric'],
  ['weightKg', 'Weight (kg)', 'decimal'],
]
const EFFORTS = ['light', 'moderate', 'hard']
const DECIMAL = /^\s*\d+(\.\d+)?\s*$/
const NO_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

const kindOf = (row) => {
  if (row.note === true) return 'note'
  const custom = ['effort', 'primary', 'secondary'].some((key) => row[key] !== undefined)
  return custom ? 'custom' : 'exercise'
}

/** The row as another kind, without the fields that kind cannot have. */
function asKind({ note, effort, primary, secondary, ...row }, kind) {
  if (kind === 'custom') {
    return { ...row, effort: effort ?? '', primary: primary ?? [], secondary: secondary ?? [] }
  }
  if (kind === 'exercise') return row
  const { sets, reps, weightKg, ...rest } = row
  return { ...rest, note: true }
}

/** Fields no control here can put right, which so need a button to remove them. */
function strayFields(row) {
  const allowed = FIELDS[kindOf(row)]
  return Object.keys(row).filter((key) => {
    if (!allowed.includes(key)) return true
    if (key === 'note') return typeof row.note !== 'boolean'
    if (key === 'as') return typeof row.as !== 'string'
    if (key === 'primary' || key === 'secondary') return !Array.isArray(row[key])
    return false
  })
}

const pad = (n) => String(n).padStart(2, '0')
const localDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** What the date and time inputs show, in local time. */
function inputsFor(performedAt) {
  if (performedAt === undefined) return { date: localDate(new Date()), time: '' }
  if (/^\d{4}-\d{2}-\d{2}$/.test(performedAt)) return { date: performedAt, time: '' }
  const at = new Date(Date.parse(performedAt))
  if (Number.isNaN(at.getTime())) return { date: '', time: '' }
  return { date: localDate(at), time: `${pad(at.getHours())}:${pad(at.getMinutes())}` }
}

// A time with no offset is local time. The form shows it as that, and so sends
// it as that. Not one that rolls over, such as 30 February.
const isLocalTime = (performedAt) =>
  NO_OFFSET.test(performedAt) && inputsFor(performedAt).date === performedAt.slice(0, 10)

function fromInputs({ date, time }) {
  // A date alone is sent as it is. So is a missing one, to be refused.
  if (!date || !time) return date
  const [year, month, day] = date.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  return new Date(year, month - 1, day, hour, minute).toISOString()
}

const removeText = (object, key) => `Remove "${key}": ${JSON.stringify(object[key])}`

function Muscles({ label, ids, onChange }) {
  return (
    <div role="group" aria-label={label} className="mt-2">
      <span className={caption}>{label}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {ids.map((id, i) => {
          const name = Object.hasOwn(muscleById, id) ? muscleById[id].name : JSON.stringify(id)
          return (
            <button
              key={i}
              type="button"
              aria-label={`Remove ${name}`}
              onClick={() => onChange(ids.toSpliced(i, 1))}
              className={button}
            >
              {name} ×
            </button>
          )
        })}
        <select
          aria-label={`Add to ${label.toLowerCase()}`}
          value=""
          onChange={(e) => onChange([...ids, e.target.value])}
          className={`${field} w-auto! text-xs`}
        >
          <option value="">Add muscle…</option>
          {MUSCLES.filter((muscle) => !ids.includes(muscle.id)).map((muscle) => (
            <option key={muscle.id} value={muscle.id}>
              {muscle.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}

function Row({ number, row, typed, errors, listId, onChange, onRemove }) {
  const remove = (
    <button type="button" onClick={onRemove} aria-label={`Remove row ${number}`} className={button}>
      Remove
    </button>
  )
  const problems = errors.map((error, i) => (
    <li key={i}>
      {error.message}
      {error.suggestions && (
        <span className="mt-1 flex flex-wrap gap-1.5">
          {error.suggestions.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => onChange({ ...asKind(row, 'exercise'), name })}
              className={button}
            >
              Use {name}
            </button>
          ))}
        </span>
      )}
    </li>
  ))
  const problemList = errors.length > 0 && (
    <ul className="mt-2 space-y-1 border-l-2 border-zinc-300 pl-2 text-xs wrap-anywhere text-zinc-100">
      {problems}
    </ul>
  )

  if (!isObject(row)) {
    return (
      <li className="rounded-lg border border-white/10 p-2.5">
        <div className="flex items-start gap-2">
          <code className="min-w-0 flex-1 text-xs wrap-anywhere text-zinc-300">{JSON.stringify(row)}</code>
          {remove}
        </div>
        {problemList}
      </li>
    )
  }

  const kind = kindOf(row)
  const name = typeof row.name === 'string' ? row.name : ''
  const listed = kind === 'exercise' ? matchExercise(name) : null
  const label = { exercise: 'Exercise', custom: 'Activity', note: 'Note' }[kind]
  const effort = typeof row.effort === 'string' ? row.effort.toLowerCase() : ''
  const stray = strayFields(row)

  return (
    <li aria-label={`Row ${number}`} className="rounded-lg border border-white/10 p-2.5">
      <div className="flex items-center gap-2">
        <select
          aria-label="Type"
          value={kind}
          onChange={(e) => onChange(asKind(row, e.target.value))}
          className={`${field} flex-1 text-xs`}
        >
          {Object.entries(KINDS).map(([id, text]) => (
            <option key={id} value={id}>
              {text}
            </option>
          ))}
        </select>
        {remove}
      </div>

      <label className="mt-2 block">
        <span className={caption}>{label}</span>
        <input
          list={kind === 'exercise' ? listId : undefined}
          value={name}
          onChange={(e) => onChange({ ...row, name: e.target.value })}
          autoComplete="off"
          className={field}
        />
      </label>
      {typeof row.as === 'string' && (
        <p className="mt-1 text-xs wrap-anywhere text-zinc-400">As written: {row.as}</p>
      )}
      {listed && listed.name.toLowerCase() !== name.trim().toLowerCase() && (
        <p className="mt-1 text-xs text-zinc-400">Counts as {listed.name}</p>
      )}

      {kind !== 'note' && (
        <div className="mt-2 grid grid-cols-3 gap-2">
          {NUMBERS.map(([key, text, inputMode]) => (
            <label key={key} className="min-w-0">
              <span className={caption}>{text}</span>
              <input
                type="text"
                inputMode={inputMode}
                // What was typed is kept, so that "82." is not rewritten to "82".
                // Pasted text keeps its quotes, which show why "4" is not a number.
                value={typed[key] ?? (row[key] === undefined ? '' : JSON.stringify(row[key]))}
                placeholder={key === 'sets' && listed ? '3 assumed' : undefined}
                onChange={(e) => {
                  const text = e.target.value
                  const { [key]: _, ...rest } = row
                  const value = DECIMAL.test(text) ? Number(text) : text
                  onChange(text === '' ? rest : { ...row, [key]: value }, { [key]: text })
                }}
                autoComplete="off"
                className={field}
              />
            </label>
          ))}
        </div>
      )}

      {kind === 'custom' && (
        <>
          <label className="mt-2 block">
            <span className={caption}>Effort</span>
            <select
              value={EFFORTS.includes(effort) ? effort : ''}
              onChange={(e) => onChange({ ...row, effort: e.target.value })}
              className={`${field} capitalize`}
            >
              <option value="">Choose…</option>
              {EFFORTS.map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </select>
          </label>
          {[
            ['primary', 'Main muscles'],
            ['secondary', 'Assisting muscles'],
          ].map(([key, text]) => (
            <Muscles
              key={key}
              label={text}
              ids={Array.isArray(row[key]) ? row[key] : []}
              onChange={(ids) => onChange({ ...row, [key]: ids })}
            />
          ))}
        </>
      )}

      {problemList}
      {stray.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {stray.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                const { [key]: _, ...rest } = row
                onChange(rest)
              }}
              className={`${button} wrap-anywhere`}
            >
              {removeText(row, key)}
            </button>
          ))}
        </div>
      )}
    </li>
  )
}

/**
 * `draft` is read once, so that nothing arriving later resets what is typed.
 * `onSave(payload)` resolves to `{ ok, duplicate?, errors?, error? }`.
 */
export default function ReviewForm({ title, draft, onSave, onDone, onCancel }) {
  const listId = useId()
  const [rows, setRows] = useState(() => draft.exercises.map((row, key) => ({ key, row, typed: {} })))
  const nextKey = useRef(draft.exercises.length)
  const [top, setTop] = useState(() => {
    const { exercises, performedAt, ...rest } = draft
    return rest
  })
  const [at, setAt] = useState(() => ({
    ...inputsFor(draft.performedAt),
    changed: draft.performedAt === undefined || isLocalTime(draft.performedAt),
  }))
  const [busy, setBusy] = useState(false)
  const [reply, setReply] = useState(null)
  const open = useRef(true)
  const timeInput = useRef(null)

  useEffect(() => {
    open.current = true
    return () => {
      open.current = false
    }
  }, [])

  // Until the date or time is touched, it is sent exactly as it came.
  const performedAt = at.changed ? fromInputs(at) : draft.performedAt
  const payload = { ...top, performedAt, exercises: rows.map((r) => r.row) }
  const checked = validateWorkout(payload)
  const errors = checked.errors ?? []

  const dateErrors = errors.filter((e) => e.message.startsWith('"performedAt"'))
  const otherErrors = errors.filter((e) => e.row === null && !dateErrors.includes(e))
  const strayTop = Object.keys(top).filter((key) => key !== 'source' && key !== 'allowDuplicate')

  // Any change makes the last reply out of date, its "Save anyway" included.
  const change = (setter, value) => {
    setReply(null)
    setter(value)
  }
  // Typed text goes with its value: a change of type that drops one drops both.
  const changeRow = (key, row, text) =>
    change(setRows, (all) =>
      all.map((r) => {
        if (r.key !== key) return r
        const kept = Object.entries({ ...r.typed, ...text }).filter(([f]) => row[f] !== undefined)
        return { key, row, typed: Object.fromEntries(kept) }
      }),
    )
  const addRow = () =>
    change(setRows, (all) => [...all, { key: nextKey.current++, row: { name: '' }, typed: {} }])

  async function save(extra) {
    // A half-typed time reads as no time at all, and would quietly be left out.
    if (timeInput.current.validity.badInput) {
      setReply({ ok: false, error: 'Finish the time or clear it.' })
      return
    }
    setBusy(true)
    setReply(null)
    const result = await onSave({ ...payload, ...extra })
    // Closed meanwhile, and perhaps another form opened: leave that one alone.
    if (!open.current) return
    setBusy(false)
    if (result.ok && !result.duplicate) onDone()
    else setReply(result)
  }

  return (
    <section aria-label={title} className="flex min-h-full flex-col">
      <fieldset disabled={busy} className="min-w-0 flex-1 p-3">
        <h2 className={heading}>{title}</h2>

        <div className="grid grid-cols-[3fr_2fr] gap-2">
          <label className="min-w-0">
            <span className={caption}>Date</span>
            <input
              type="date"
              value={at.date}
              max={localDate(new Date())}
              onChange={(e) => change(setAt, { ...at, date: e.target.value, changed: true })}
              className={field}
            />
          </label>
          <label className="min-w-0">
            <span className={caption}>Time (optional)</span>
            <input
              ref={timeInput}
              type="time"
              value={at.time}
              onChange={(e) => change(setAt, { ...at, time: e.target.value, changed: true })}
              className={field}
            />
          </label>
        </div>
        {dateErrors.length > 0 && (
          <p className="mt-2 border-l-2 border-zinc-300 pl-2 text-xs wrap-anywhere text-zinc-100">
            Choose a day, and a time that is not in the future.
            {!at.changed && draft.performedAt && ` It was given as ${JSON.stringify(draft.performedAt)}.`}
          </p>
        )}

        {otherErrors.length > 0 && (
          <ul className="mt-2 space-y-1 border-l-2 border-zinc-300 pl-2 text-xs wrap-anywhere text-zinc-100">
            {otherErrors.map((error, i) => (
              <li key={i}>{error.message}</li>
            ))}
          </ul>
        )}
        {strayTop.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {strayTop.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  const { [key]: _, ...rest } = top
                  change(setTop, rest)
                }}
                className={`${button} wrap-anywhere`}
              >
                {removeText(top, key)}
              </button>
            ))}
          </div>
        )}

        <ol className="mt-3 space-y-2">
          {rows.map(({ key, row, typed }, i) => (
            <Row
              key={key}
              number={i + 1}
              row={row}
              typed={typed}
              errors={errors.filter((e) => e.row === i)}
              listId={listId}
              onChange={(next, text) => changeRow(key, next, text)}
              onRemove={() => change(setRows, (all) => all.filter((r) => r.key !== key))}
            />
          ))}
        </ol>
        <datalist id={listId}>
          {EXERCISES.map((exercise) => (
            <option key={exercise.id} value={exercise.name} />
          ))}
        </datalist>
        <button type="button" onClick={addRow} className={`${button} mt-2`}>
          Add row
        </button>
      </fieldset>

      <div className="sticky bottom-0 border-t border-white/10 bg-zinc-900 px-3 py-2">
        <div role="status" className="text-xs wrap-anywhere text-zinc-100">
          {reply?.duplicate && (
            <p className="mb-2 flex flex-wrap items-center gap-2">
              Already saved for that day
              <button type="button" onClick={() => save({ allowDuplicate: true })} className={button}>
                Save anyway
              </button>
            </p>
          )}
          {reply && !reply.ok && (
            <ul className="mb-2">
              {(reply.errors?.map((e) => e.message) ?? [reply.error ?? 'Not saved.']).map((message, i) => (
                <li key={i}>{message}</li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" disabled={busy || !checked.ok} onClick={() => save()} className={strongButton}>
            Save
          </button>
          <button type="button" disabled={busy} onClick={onCancel} className={button}>
            Cancel
          </button>
          {!checked.ok && <span className={`${tag} ml-auto`}>Not ready to save</span>}
        </div>
      </div>
    </section>
  )
}
