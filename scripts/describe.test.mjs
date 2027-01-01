import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  readyPhrase,
  recoveringList,
  rowSummary,
  timeLeft,
  uncolouredPhrase,
  underneathNote,
} from '../src/workouts/describe.js'
import { recovery } from '../src/workouts/recovery.js'

const NOW = new Date('2027-01-10T12:00:00Z')
const after = (...rows) =>
  recovery([{ id: 'w', performedAt: NOW.toISOString(), source: 'form', rows }], NOW)
const crunches = after({ exercise: 'cable-crunch', sets: 3, assumed: false })

// Local times, so the days and parts of the day hold in any time zone.
// 1 January 2027 is a Friday.
const at = (day, hour, minute = 0) => new Date(2027, 0, day, hour, minute)

test('the list has every recovering muscle, longest wait first', () => {
  const list = recoveringList(crunches)
  assert.deepEqual(
    list.map((m) => [m.id, m.name, m.band, Math.round(m.hoursLeft), m.buried]),
    [
      ['abs', 'Abs', 'moderate', 38, true],
      ['obliques', 'Obliques', 'light', 14, false],
    ],
  )
  assert.equal(list[0].readyAt, crunches.abs.readyAt)
})

test('the list is ordered by time left, not by the order muscles were trained', () => {
  const list = recoveringList(
    after({ exercise: 'standing-calf-raise', sets: 2 }, { exercise: 'squat', sets: 8 }),
  )
  const hours = list.map((m) => m.hoursLeft)
  assert.deepEqual(hours, [...hours].sort((a, b) => b - a))
  assert.equal(list.at(-1).id, 'calves')
})

test('a muscle with nothing left counting is not listed', () => {
  assert.deepEqual(recoveringList(after({ exercise: 'squat', sets: 1 })), [])
  assert.deepEqual(recoveringList({}), [])
})

test('the ready phrase names the day and the part of it', () => {
  const now = at(1, 9)
  assert.equal(readyPhrase(at(1, 11, 59), now), 'ready around this morning')
  assert.equal(readyPhrase(at(1, 12), now), 'ready around this afternoon')
  assert.equal(readyPhrase(at(1, 16, 59), now), 'ready around this afternoon')
  assert.equal(readyPhrase(at(1, 17), now), 'ready around this evening')
  assert.equal(readyPhrase(at(2, 8), now), 'ready around tomorrow morning')
  assert.equal(readyPhrase(at(3, 13), now), 'ready around Sunday afternoon')
  assert.equal(readyPhrase(at(4, 23), now), 'ready around Monday evening')
})

test('tomorrow is the next calendar day, however few hours away', () => {
  assert.equal(readyPhrase(at(2, 0, 30), at(1, 23, 30)), 'ready around tomorrow morning')
  assert.equal(readyPhrase(at(2, 23), at(1, 1)), 'ready around tomorrow evening')
})

test('the note counts the recovering muscles that are underneath', () => {
  assert.equal(underneathNote(recoveringList(crunches)), '1 recovering muscle is underneath')
  assert.equal(
    underneathNote([{ buried: true }, { buried: false }, { buried: true }]),
    '2 recovering muscles are underneath',
  )
  assert.equal(underneathNote([{ buried: false }]), null)
  assert.equal(underneathNote([]), null)
})

const benched = (hoursAgo, sets) => ({
  id: `bench-${hoursAgo}`,
  performedAt: new Date(NOW - hoursAgo * 3600e3).toISOString(),
  source: 'form',
  rows: [{ exercise: 'bench-press', sets, assumed: false }],
})
// Why the chest has no colour now, having been trained.
const chest = (...workouts) => {
  assert.equal(recovery(workouts, NOW).chest.band, null, 'not coloured now')
  return uncolouredPhrase(workouts, 'chest', NOW)
}
const TOO_LIGHT = 'Logged, too light to colour.'

test('a single set never coloured the muscle', () => {
  assert.equal(chest(benched(10, 1)), TOO_LIGHT)
  assert.equal(chest(benched(0, 1)), TOO_LIGHT)
})

test('a hard session long enough ago has recovered', () => {
  assert.equal(chest(benched(80, 4)), 'Recovered.')
})

test('light sessions that coloured it together have recovered', () => {
  assert.equal(chest(benched(30, 1), benched(29, 1)), 'Recovered.')
})

test('what is left of a set from weeks ago does not count as colour', () => {
  assert.equal(chest(benched(720, 1), benched(20, 1)), TOO_LIGHT)
})

test('time left is rounded up, so it never reads as less than its band', () => {
  assert.equal(timeLeft(0.4), 'under 1 h left')
  assert.equal(timeLeft(1), '1 h left')
  assert.equal(timeLeft(1.2), '2 h left')
  assert.equal(timeLeft(24.3), '25 h left')
  assert.equal(timeLeft(48), '48 h left')
  assert.equal(timeLeft(48.3), '49 h left')
})

test('floating-point noise does not add an hour', () => {
  assert.equal(timeLeft(48.00000000000001), '48 h left')
  assert.equal(timeLeft(24.000000000004), '24 h left')
})

test('the hours shown agree with the band, either side of its limit', () => {
  const hard = { custom: 'X', effort: 'hard', primary: ['lats'] }
  // A load of 8 has 48 h left after a day, and a load of 4 has 24 h.
  for (const row of [hard, { exercise: 'squat', sets: 4 }]) {
    for (const minutes of [-1, 0, 1]) {
      const at = new Date(+NOW - 24 * 3600e3 + minutes * 60e3)
      const workouts = [{ id: 'w', performedAt: at.toISOString(), rows: [row] }]
      for (const { band, hoursLeft } of Object.values(recovery(workouts, NOW))) {
        // Under an hour has no number to compare.
        if (!band || hoursLeft < 1) continue
        const shown = Number.parseInt(timeLeft(hoursLeft), 10)
        const limit = { light: 24, moderate: 48, heavy: 72 }[band]
        assert.ok(shown <= limit && shown > limit - 24, `${band} ${hoursLeft} read as ${shown}`)
      }
    }
  }
})

test('a saved row is named in one line', () => {
  assert.equal(
    rowSummary({ exercise: 'squat', sets: 4, reps: 8, weightKg: 80, as: 'SQ' }),
    'Squat · 4 sets · 8 reps · 80 kg',
  )
  assert.equal(rowSummary({ exercise: 'squat', sets: 1, reps: 1 }), 'Squat · 1 set · 1 rep')
  assert.equal(rowSummary({ custom: 'Climbing', effort: 'Hard', primary: ['lats'] }), 'Climbing · hard effort')
  assert.equal(rowSummary({ note: 'Stretching' }), 'Stretching')
})

test('a hand-edited row is named without failing', () => {
  assert.equal(rowSummary(null), 'Unreadable row')
  assert.equal(rowSummary('junk'), 'Unreadable row')
  assert.equal(rowSummary({}), 'Unreadable row')
  assert.equal(rowSummary({ exercise: 'constructor', sets: '4' }), 'Unknown exercise')
  assert.equal(rowSummary({ custom: 7, effort: {} }), 'Unnamed activity')
})
