// The extension's tools, with a fake app and with the real API over a temporary
// file. No address here is the user's app, and no package is needed.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApiHandler } from '../server/api.js'
import { createStore } from '../server/store.js'
import { DEFAULT_URL, addWorkout, appUrl, getNames, listWorkouts } from '../extension/server/tools.js'

const URL_ = 'http://app.test:5180'
const CLOSED =
  'The anatomy app is not running. Start it with `npm run dev` in the project folder, then try again. Nothing was saved.'
const OTHER = `Something else is answering at ${URL_}. Nothing was saved.`
const PING = [200, { app: 'anatomy-app' }]
const ALL = [getNames, listWorkouts, (ctx) => addWorkout({ exercises: [{ name: 'Squat' }] }, ctx)]

const local = (...parts) => new Date(...parts).toISOString()

/** Answers each path with `[status, body]`. A string body is sent as it is. */
function fake(routes) {
  const calls = []
  const fetch = async (url, { method = 'GET', body } = {}) => {
    const path = new URL(url).pathname
    calls.push({ method, path, body })
    const route = routes[`${method} ${path}`]
    if (route instanceof Error) throw route
    assert.ok(route, `unexpected ${method} ${path}`)
    const [status, reply] = route
    return new Response(typeof reply === 'string' ? reply : JSON.stringify(reply), { status })
  }
  return { ctx: { baseUrl: URL_, fetch }, calls }
}

const app = (routes) => fake({ 'GET /api/ping': PING, ...routes })
const posted = (calls) => calls.filter((call) => call.method !== 'GET')

test('says how to start the app when nothing answers', async () => {
  for (const tool of ALL) {
    const { ctx, calls } = fake({ 'GET /api/ping': new TypeError('fetch failed') })
    assert.deepEqual(await tool(ctx), { isError: true, text: CLOSED })
    assert.equal(calls.length, 1)
  }
})

test('sends nothing to something else on the port', async () => {
  const replies = [
    [200, '<!doctype html><title>Another app</title>'],
    [200, { app: 'another' }],
    [200, 'null'],
    [404, 'Not Found'],
    [500, { app: 'anatomy-app' }],
    [403, { error: 'Forbidden' }],
  ]
  for (const reply of replies) {
    for (const tool of ALL) {
      const { ctx, calls } = fake({ 'GET /api/ping': reply })
      assert.deepEqual(await tool(ctx), { isError: true, text: OTHER })
      assert.equal(calls.length, 1)
    }
  }
})

test('refuses an address that is not a web address without calling it', async () => {
  for (const baseUrl of ['localhost:5180', 'not an address', 'file:///tmp']) {
    const result = await getNames({ baseUrl, fetch: () => assert.fail('called') })
    assert.equal(result.isError, true)
    assert.match(result.text, /not a web address.*Nothing was saved\./)
  }
})

test('uses the default address when the setting is not filled in', () => {
  assert.equal(DEFAULT_URL, 'http://127.0.0.1:5173')
  for (const value of [undefined, '', '   ', '${user_config.app_url}']) {
    assert.equal(appUrl({ ANATOMY_APP_URL: value }), DEFAULT_URL)
  }
  assert.equal(appUrl({ ANATOMY_APP_URL: ' http://127.0.0.1:5180 ' }), 'http://127.0.0.1:5180')
})

test('lists the names, aliases and muscle ids', async () => {
  const { ctx } = app({
    'GET /api/catalogue': [
      200,
      {
        exercises: [
          { name: 'Squat', aliases: ['Back Squat'] },
          { name: 'Plank', aliases: [] },
        ],
        muscles: [{ id: 'lats', name: 'Latissimus Dorsi' }],
      },
    ],
  })
  const result = await getNames(ctx)
  assert.equal(result.isError, false)
  assert.match(result.text, /^- Squat \(also: Back Squat\)$/m)
  assert.match(result.text, /^- Plank$/m)
  assert.match(result.text, /^- lats \(Latissimus Dorsi\)$/m)
})

test('lists workouts newest first, in local time', async () => {
  const { ctx } = app({
    'GET /api/workouts': [
      200,
      {
        workouts: [
          {
            id: 'old',
            performedAt: local(2027, 0, 1, 18),
            rows: [{ exercise: 'squat', sets: 3, assumed: true, reps: 8, weightKg: 80, as: 'SQ' }],
          },
          {
            id: 'new',
            performedAt: local(2027, 0, 2, 7, 5),
            rows: [
              { custom: 'Climbing', primary: ['lats'], secondary: ['biceps'], effort: 'moderate' },
              { note: 'Stretching' },
            ],
          },
        ],
      },
    ],
  })
  const { isError, text } = await listWorkouts(ctx)
  assert.equal(isError, false)
  assert.ok(text.indexOf('Sat Jan 02 2027 07:05') < text.indexOf('Fri Jan 01 2027 18:00'))
  assert.match(text, /squat: 3 sets \(assumed\), 8 reps, 80 kg, written "SQ"/)
  assert.match(text, /Climbing: moderate effort, main lats, assisting biceps/)
  assert.match(text, /Stretching: note, counts for nothing/)
})

test('lists a hand-edited history without failing', async () => {
  const { ctx } = app({
    'GET /api/workouts': [
      200,
      {
        workouts: [
          null,
          'junk',
          { id: 'a' },
          { id: 'b', performedAt: null, rows: [null, {}, { custom: 'X', primary: 'lats' }] },
          { id: 'c', performedAt: 'yesterday', rows: 'none' },
        ],
      },
    ],
  })
  const { isError, text } = await listWorkouts(ctx)
  assert.equal(isError, false)
  assert.match(text, /unknown date/)
  assert.match(text, /could not be read/)
  assert.doesNotMatch(text, /1970|undefined|\[object/)
})

test('says when nothing is saved yet', async () => {
  const { ctx } = app({ 'GET /api/workouts': [200, { workouts: [] }] })
  assert.deepEqual(await listWorkouts(ctx), { isError: false, text: 'No workouts are saved yet.' })
})

const FRONT_SQUAT = {
  performedAt: '2027-01-01',
  exercises: [{ name: 'Squat', sets: 4 }, { name: 'Front Squat' }],
}

test('passes an unknown exercise back with its suggestions', async () => {
  const errors = [
    { row: 1, message: 'Unknown exercise "Front Squat". Use a listed name.', suggestions: ['Squat'] },
  ]
  const { ctx, calls } = app({ 'POST /api/workouts': [422, { errors }] })
  const { isError, text } = await addWorkout(FRONT_SQUAT, ctx)
  assert.equal(isError, true)
  assert.match(text, /Row 2 \("Front Squat"\): Unknown exercise/)
  assert.match(text, /Suggestions: Squat/)
  assert.match(text, /Ask the user which they meant\./)
  assert.match(text, /Nothing was saved\./)
  assert.equal(posted(calls).length, 1)
})

test('asks about an unknown exercise that has no suggestion', async () => {
  const errors = [{ row: 0, message: 'Unknown exercise "Running". Use a listed name.' }]
  const { ctx } = app({ 'POST /api/workouts': [422, { errors }] })
  const { text } = await addWorkout({ exercises: [{ name: 'Running' }] }, ctx)
  assert.match(text, /Ask the user which they meant\./)
})

test('reports other invalid fields without asking which exercise', async () => {
  const errors = [{ row: null, message: 'Unknown field "date".' }]
  const { ctx } = app({ 'POST /api/workouts': [422, { errors }] })
  const { isError, text } = await addWorkout({ date: 'x', exercises: [] }, ctx)
  assert.equal(isError, true)
  assert.match(text, /Unknown field "date"\./)
  assert.match(text, /Nothing was saved\./)
  assert.doesNotMatch(text, /which they meant|Row/)
})

test('sends the payload as it is and reports what was saved', async () => {
  const payload = {
    performedAt: '2027-01-01',
    exercises: [
      { name: 'Bench', reps: 8, weightKg: 60, as: 'bench 8x60' },
      { name: 'Squat', sets: 4 },
    ],
    extra: 'kept, so that the app can refuse it',
  }
  const workout = {
    id: 'w1',
    performedAt: local(2027, 0, 1, 18),
    rows: [
      { exercise: 'bench-press', sets: 3, assumed: true, reps: 8, weightKg: 60, as: 'bench 8x60' },
      { exercise: 'squat', sets: 4, assumed: false },
    ],
  }
  const { ctx, calls } = app({
    'POST /api/workouts': [201, { workout, duplicate: false, assumed: ['Bench Press'] }],
  })
  const { isError, text } = await addWorkout(payload, ctx)
  assert.equal(isError, false)
  assert.deepEqual(calls.map((c) => `${c.method} ${c.path}`), ['GET /api/ping', 'POST /api/workouts'])
  assert.deepEqual(JSON.parse(calls[1].body), payload)
  assert.match(text, /^Saved/)
  assert.match(text, /Fri Jan 01 2027 18:00/)
  assert.match(text, /Bench \(bench-press\): 3 sets \(assumed\), 8 reps, 60 kg, written "bench 8x60"/)
  assert.match(text, /Squat \(squat\): 4 sets$/m)
  assert.match(text, /Assumed 3 sets, as none were given: Bench Press\./)
})

test('says when the workout was already saved', async () => {
  const workout = {
    id: 'w1',
    performedAt: local(2027, 0, 1, 18),
    rows: [{ exercise: 'squat', sets: 4, assumed: false }],
  }
  const { ctx } = app({
    'POST /api/workouts': [200, { workout, duplicate: true, assumed: [] }],
  })
  const { isError, text } = await addWorkout({ exercises: [{ name: 'Squat', sets: 4 }] }, ctx)
  assert.equal(isError, false)
  assert.match(text, /^Already saved, nothing added/)
  assert.match(text, /squat: 4 sets/)
  assert.match(text, /allowDuplicate/)
})

test("passes on the server's error for any other refusal", async () => {
  const error = 'The workout file is damaged. It has not been changed.'
  const expected = { isError: true, text: `${error} Nothing was saved.` }
  const add = app({ 'POST /api/workouts': [409, { error }] })
  assert.deepEqual(await addWorkout({ exercises: [] }, add.ctx), expected)
  const list = app({ 'GET /api/workouts': [409, { error }] })
  assert.deepEqual(await listWorkouts(list.ctx), expected)
  const names = app({ 'GET /api/catalogue': [500, { error }] })
  assert.deepEqual(await getNames(names.ctx), expected)
  const unreadable = app({ 'POST /api/workouts': [502, '<html>Bad gateway</html>'] })
  const result = await addWorkout({ exercises: [] }, unreadable.ctx)
  assert.equal(result.isError, true)
  assert.match(result.text, /502.*Nothing was saved\./)
})

test('does not claim nothing was saved when the reply to a send is lost', async () => {
  const lost = [
    new TypeError('fetch failed'),
    new DOMException('timed out', 'TimeoutError'),
    [201, 'cut off{'],
    [200, '<html></html>'],
  ]
  for (const reply of lost) {
    const { ctx, calls } = app({ 'POST /api/workouts': reply })
    const { isError, text } = await addWorkout({ exercises: [{ name: 'Squat' }] }, ctx)
    assert.equal(isError, true)
    assert.match(text, /may or may not have been saved.*list_workouts/)
    assert.doesNotMatch(text, /Nothing was saved/)
    assert.equal(posted(calls).length, 1)
  }
})

// The real API, so that the replies read above are the ones it sends.
async function real(t, initial) {
  const dir = await mkdtemp(join(tmpdir(), 'anatomy-extension-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const path = join(dir, 'workouts.json')
  if (initial !== undefined) await writeFile(path, initial)
  const handler = createApiHandler(createStore(path), { now: () => new Date(2027, 0, 10, 12) })
  // The dev server mounts the handler under /api, which takes the prefix off.
  const server = createServer((req, res) => {
    req.url = req.url.replace(/^\/api/, '')
    handler(req, res)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise((resolve) => server.close(resolve)))
  const ctx = { baseUrl: `http://127.0.0.1:${server.address().port}`, fetch }
  const saved = () => readFile(path, 'utf8').catch(() => null)
  return { ctx, saved }
}

test('with the real API: names, add, duplicate and list', async (t) => {
  const { ctx, saved } = await real(t)
  assert.match((await getNames(ctx)).text, /^- Bench Press \(also: Bench\)$/m)

  const payload = { performedAt: '2027-01-01', exercises: [{ name: 'Bench' }] }
  const first = await addWorkout(payload, ctx)
  assert.equal(first.isError, false, first.text)
  assert.match(first.text, /Fri Jan 01 2027 18:00/)
  assert.match(first.text, /Bench \(bench-press\): 3 sets \(assumed\)/)
  assert.match(first.text, /as none were given: Bench Press\./)
  const file = await saved()

  assert.match((await addWorkout(payload, ctx)).text, /^Already saved, nothing added/)
  assert.equal(await saved(), file)
  assert.match((await listWorkouts(ctx)).text, /bench-press: 3 sets \(assumed\)/)
})

test('with the real API: a refused workout changes nothing', async (t) => {
  const { ctx, saved } = await real(t)

  const unknown = await addWorkout(FRONT_SQUAT, ctx)
  assert.equal(unknown.isError, true)
  assert.match(unknown.text, /Row 2 \("Front Squat"\)/)
  assert.match(unknown.text, /Suggestions: Squat/)
  assert.match(unknown.text, /Ask the user which they meant\./)

  const pounds = await addWorkout({ exercises: [{ name: 'Squat', weightLb: 135 }] }, ctx)
  assert.equal(pounds.isError, true)
  assert.match(pounds.text, /"weightLb".*"weightKg"/)

  assert.equal(await saved(), null)
})

test('with the real API: a damaged file is reported and kept', async (t) => {
  const { ctx, saved } = await real(t, 'not json')
  for (const result of [await addWorkout({ exercises: [{ name: 'Squat' }] }, ctx), await listWorkouts(ctx)]) {
    assert.equal(result.isError, true)
    assert.match(result.text, /is damaged.*Nothing was saved\./)
  }
  assert.equal(await saved(), 'not json')
})
