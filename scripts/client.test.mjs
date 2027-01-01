// The app's calls to its own API, with a fake reply.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { writeWorkout } from '../src/recovery/api.js'

const reply = (t, status, body) =>
  t.mock.method(globalThis, 'fetch', async () =>
    new Response(body === undefined ? null : JSON.stringify(body), { status }),
  )

// Without it, the form cannot say which saved workout matched.
test('a duplicate reply keeps the workout it matched', async (t) => {
  const workout = { id: 'a', performedAt: '2027-01-01T18:00:00.000Z', rows: [] }
  reply(t, 200, { workout, duplicate: true, assumed: [] })
  const result = await writeWorkout('POST', undefined, { exercises: [] })
  assert.equal(result.ok, true)
  assert.equal(result.duplicate, true)
  assert.deepEqual(result.workout, workout)
})

test('a deletion, answered with no body, is ok', async (t) => {
  reply(t, 204)
  assert.equal((await writeWorkout('DELETE', 'a')).ok, true)
})
