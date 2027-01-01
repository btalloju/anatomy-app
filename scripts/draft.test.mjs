import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { EXERCISES, MUSCLES } from '../src/data/index.js'
import {
  changeableIds,
  fromInputs,
  inputsFor,
  isLocalTime,
  parsePaste,
  toPayload,
} from '../src/workouts/draft.js'
import { copyInstructions } from '../src/workouts/instructions.js'
import { ALIASES } from '../src/workouts/names.js'
import { validateWorkout } from '../src/workouts/validate.js'
import { RULES } from '../extension/server/rules.js'

// Fixed, so the example dates are in the past whenever the tests run.
const now = new Date(2027, 0, 10, 12)

const EXAMPLE = {
  performedAt: '2027-01-01T18:30:00+00:00',
  exercises: [
    { name: 'Squat', sets: 4, reps: 8, weightKg: 80 },
    { name: 'Romanian Deadlift', sets: 3, as: 'RDLs x3' },
    { name: 'Climbing', effort: 'moderate', primary: ['lats', 'forearm-flexors'], secondary: ['biceps'] },
    { name: 'Stretching', note: true },
  ],
}
const JSON_TEXT = JSON.stringify(EXAMPLE, null, 2)
const PASTED = { ...EXAMPLE, source: 'paste' }

test('pasted JSON is read on its own, fenced, or among sentences', () => {
  for (const text of [
    JSON_TEXT,
    `  ${JSON.stringify(EXAMPLE)}\n`,
    `\`\`\`json\n${JSON_TEXT}\n\`\`\``,
    `Here is your workout:\n${JSON_TEXT}\nPaste it into the app.`,
    `Here {as promised} is "it":\n\`\`\`\n${JSON_TEXT}\n\`\`\`\nSay if {anything} is off.`,
    `An opening brace { on its own, then ${JSON_TEXT}`,
  ]) {
    assert.deepEqual(parsePaste(text), { ok: true, draft: PASTED }, text)
  }
})

test('braces and quotes inside the text of a workout do not cut it short', () => {
  const odd = { exercises: [{ name: 'Squat', as: 'squat } {x4 "heavy" \\' }] }
  const read = parsePaste(`Done: ${JSON.stringify(odd)}`)
  assert.deepEqual(read.draft.exercises, odd.exercises)
})

test('text with no workout in it is refused with a message', () => {
  for (const text of [
    'hello',
    '',
    '{"a": 1}',
    '[{"name": "Squat"}]',
    '{"exercises": "squat"}',
    '{"exercises": [{"name": "Squat"},]}',
    JSON_TEXT.slice(0, -1),
    'null',
  ]) {
    const read = parsePaste(text)
    assert.equal(read.ok, false, text)
    assert.match(read.message, /No workout found/)
  }
})

test('two workouts in one paste are refused, not half read', () => {
  const read = parsePaste(`${JSON_TEXT}\nand the day before:\n${JSON_TEXT}`)
  assert.equal(read.ok, false)
  assert.match(read.message, /one at a time/)
})

test('a paste keeps what is wrong with it, so the review can say so', () => {
  const read = parsePaste('{"exercises": [{"name": "Squat", "weight": 80, "sets": "100x5"}], "notes": "x"}')
  const result = validateWorkout(read.draft, { now })
  assert.deepEqual(
    result.errors.map((e) => e.row),
    [null, 0, 0],
  )
  assert.match(result.errors[1].message, /"weight"/)
})

test('a paste is marked as pasted, and cannot allow its own duplicate', () => {
  const read = parsePaste('{"source": "form", "allowDuplicate": true, "exercises": [{"name": "Squat"}]}')
  assert.deepEqual(read.draft, { source: 'paste', exercises: [{ name: 'Squat' }] })
})

const saved = (payload) => ({ id: 'w1', ...validateWorkout(payload, { now }).workout })

test('a saved workout turns back into a payload that saves the same', () => {
  const workout = saved({
    ...EXAMPLE,
    source: 'assistant',
    exercises: [...EXAMPLE.exercises, { name: 'RDL', as: 'rdl' }],
  })
  const payload = toPayload(workout)
  const again = validateWorkout(payload, { now })
  assert.deepEqual(again.workout.rows, workout.rows)
  assert.equal(again.workout.performedAt, workout.performedAt)
  assert.equal(again.workout.source, 'assistant')
  // Assumed sets are left out, so that they stay assumed.
  assert.equal('sets' in payload.exercises.at(-1), false)
  assert.equal(payload.exercises[1].sets, 3)
  assert.equal(again.workout.rows.at(-1).assumed, true)
})

test('editing keeps where a workout came from', () => {
  for (const source of ['assistant', 'paste', 'form']) {
    assert.equal(toPayload(saved({ source, exercises: [{ name: 'Squat' }] })).source, source)
  }
})

test('hand-edited entries give a payload that says what is wrong', () => {
  const payload = toPayload({
    id: 'w1',
    source: 'by hand',
    rows: [null, { exercise: 'front-squat', sets: 2 }, { exercise: 'constructor' }],
  })
  // A workout with no date must not be saved as if it were done now.
  assert.equal(payload.performedAt, '')
  assert.equal(payload.source, 'form')
  assert.equal(payload.exercises[1].name, 'front-squat')
  assert.equal(payload.exercises[2].name, 'constructor')
  const result = validateWorkout(payload, { now })
  assert.deepEqual(
    result.errors.map((e) => e.row),
    [null, 0, 1, 2],
  )
  assert.deepEqual(toPayload({ id: 'w2', rows: null }).exercises, [])
})

test('only an id that one entry has can be edited or deleted', () => {
  const ids = changeableIds([
    { id: 'once' },
    { id: 'twice' },
    null,
    'text',
    {},
    { id: '' },
    { id: 7 },
    { id: 'twice', rows: null },
  ])
  assert.deepEqual([...ids], ['once'])
})

test('the rules are numbered in order, one to a line', () => {
  const numbers = RULES.split('\n').map((line) => Number(/^(\d+)\. /.exec(line)?.[1]))
  assert.deepEqual(numbers, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
})

// The app adds up what it is sent, so the shape of the rows changes the count.
test('the rules say how sets, rounds and weights become rows', () => {
  assert.match(RULES, /Leave "sets" out if the photo does not say\./)
  assert.match(RULES, /one row for each exercise at the same reps and weight/)
  assert.match(RULES, /"sets" as the number of sets or rounds/)
  assert.match(RULES, /A single logged set is "sets": 1/)
  assert.match(RULES, /only when the number is unknown/)
  assert.match(RULES, /activity that is not listed one row.*not one row per round/)
  assert.match(RULES, /Round converted pounds to 0\.1 kg/)
  assert.match(RULES, /pair of dumbbells, "weightKg" is the weight of one/)
})

test('the logging guide quotes the rules word for word', () => {
  const guide = readFileSync(new URL('../docs/logging-workouts.md', import.meta.url), 'utf8')
  assert.ok(guide.includes(`\n${RULES}\n\n`))
})

test('the copied instructions carry the rules, the names and a valid example', () => {
  const text = copyInstructions()
  assert.ok(text.includes(RULES))
  for (const { name } of EXERCISES) assert.ok(text.includes(name), name)
  for (const alias of Object.keys(ALIASES)) assert.ok(text.includes(alias), alias)
  for (const { id } of MUSCLES) assert.ok(text.includes(id), id)
  assert.doesNotMatch(text, /\bsore/i)
  // A date left out means the moment of saving, which can save twice across midnight.
  assert.doesNotMatch(text, /leave it out/i)

  const read = parsePaste(text)
  assert.equal(read.ok, true)
  assert.deepEqual(validateWorkout(read.draft, { now }).errors, undefined)
})

// The assistant there cannot know this computer's offset, and a wrong one moves
// the workout to another day.
test('the copied instructions give no time with an offset', () => {
  const text = copyInstructions()
  assert.doesNotMatch(text, /T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2})/)
  assert.match(parsePaste(text).draft.performedAt, /^\d{4}-\d{2}-\d{2}$/)
})

// The review form turns such a time into one with an offset. The API does not.
test('a time pasted as the instructions ask is saved as local time', () => {
  const [time] = copyInstructions().match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/)
  const { draft } = parsePaste(JSON.stringify({ performedAt: time, exercises: [{ name: 'Squat' }] }))
  assert.ok(validateWorkout(draft, { now }).errors)
  assert.equal(isLocalTime(draft.performedAt), true)
  const performedAt = fromInputs(inputsFor(draft.performedAt))
  const result = validateWorkout({ ...draft, performedAt }, { now })
  assert.equal(result.errors, undefined)
  assert.equal(result.workout.performedAt, new Date(2026, 0, 31, 18, 30).toISOString())
})
