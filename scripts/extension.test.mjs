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
import {
  DEFAULT_URL,
  addWorkout,
  appUrl,
  getNames,
  listWorkouts,
  updateWorkout,
} from '../extension/server/tools.js'

const URL_ = 'http://app.test:5180'
const DOWN =
  'The anatomy app is not running. Start it with `npm run dev` in the project folder, then try again.'
const ELSE = `Something else is answering at ${URL_}.`
// A listing says nothing about saving: after a lost reply to an add, it would be
// taken as the answer about that add.
const CLAIM = /saved|changed/i
const PING = [200, { app: 'anatomy-app' }]
// Each tool, and what it adds to a failure.
const ALL = [
  [getNames, ' Nothing was saved.'],
  [listWorkouts, ''],
  [(ctx) => addWorkout({ exercises: [{ name: 'Squat' }] }, ctx), ' Nothing was saved.'],
  [(ctx) => updateWorkout({ id: 'w1', performedAt: '2027-01-01' }, ctx), ' Nothing was changed.'],
]

const local = (...parts) => new Date(...parts).toISOString()
const pad = (n) => String(n).padStart(2, '0')
/** This computer's offset at that time, as a time sent to the app carries it. */
function offset(iso) {
  const minutes = -new Date(iso).getTimezoneOffset()
  const size = Math.abs(minutes)
  return `${minutes < 0 ? '-' : '+'}${pad(Math.floor(size / 60))}:${pad(size % 60)}`
}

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
  for (const [tool, claim] of ALL) {
    const { ctx, calls } = fake({ 'GET /api/ping': new TypeError('fetch failed') })
    assert.deepEqual(await tool(ctx), { isError: true, text: `${DOWN}${claim}` })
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
    for (const [tool, claim] of ALL) {
      const { ctx, calls } = fake({ 'GET /api/ping': reply })
      assert.deepEqual(await tool(ctx), { isError: true, text: `${ELSE}${claim}` })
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

test('lists each time with the offset a change needs', async () => {
  const performedAt = local(2027, 0, 2, 16, 39)
  const { ctx } = app({
    'GET /api/workouts': [200, { workouts: [{ id: 'w1', performedAt, rows: [] }] }],
  })
  const { text } = await listWorkouts(ctx)
  assert.ok(text.includes(`Sat Jan 02 2027 16:39 (UTC${offset(performedAt)}) (id w1)`), text)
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

test('asks which exercise and says to show other changes when both are wrong', async () => {
  const unknown = { row: 0, message: 'Unknown exercise "Front Squat". Use a listed name.', suggestions: ['Squat'] }
  const field = 'Unknown field "weight". Send weights in kilograms as "weightKg".'
  for (const row of [0, 1]) {
    const errors = [{ row, message: field }, unknown]
    const { ctx } = app({ 'POST /api/workouts': [422, { errors }] })
    const { text } = await addWorkout({ exercises: [{ name: 'Front Squat' }, { name: 'Squat' }] }, ctx)
    assert.match(text, /Ask the user which they meant\./)
    assert.match(text, /Tell the user about any change to what they approved before sending it again\./)
  }
  const { ctx } = app({ 'POST /api/workouts': [422, { errors: [unknown] }] })
  assert.doesNotMatch((await addWorkout({ exercises: [] }, ctx)).text, /Tell the user/)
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
  const error = 'The request is over 64 KB.'
  const expected = { isError: true, text: `${error} Nothing was saved.` }
  const add = app({ 'POST /api/workouts': [413, { error }] })
  assert.deepEqual(await addWorkout({ exercises: [] }, add.ctx), expected)
  const names = app({ 'GET /api/catalogue': [500, { error }] })
  assert.deepEqual(await getNames(names.ctx), expected)
  const list = app({ 'GET /api/workouts': [403, { error }] })
  assert.deepEqual(await listWorkouts(list.ctx), { isError: true, text: error })

  const unreadable = app({ 'POST /api/workouts': [502, '<html>Bad gateway</html>'] })
  const result = await addWorkout({ exercises: [] }, unreadable.ctx)
  assert.equal(result.isError, true)
  assert.match(result.text, /502.*Nothing was saved\./)
})

test("leaves out the server's word on what changed when a listing fails", async () => {
  const replies = [
    [409, 'The workout file w.json is damaged (not valid JSON). It has not been changed.', 'The workout file w.json is damaged (not valid JSON).'],
    [500, 'Something went wrong (EACCES). Nothing was changed.', 'Something went wrong (EACCES).'],
  ]
  for (const [status, error, text] of replies) {
    const { ctx } = app({ 'GET /api/workouts': [status, { error }] })
    assert.deepEqual(await listWorkouts(ctx), { isError: true, text })
  }
  const { ctx } = app({ 'GET /api/workouts': [502, '<html>Bad gateway</html>'] })
  assert.deepEqual(await listWorkouts(ctx), { isError: true, text: 'The app replied with status 502.' })
})

test('does not claim nothing was saved when the reply to a send is lost', async () => {
  const lost = [
    new TypeError('fetch failed'),
    new DOMException('timed out', 'TimeoutError'),
    [201, 'cut off{'],
    [200, '<html></html>'],
  ]
  for (const reply of lost) {
    for (const allowDuplicate of [undefined, false, true]) {
      const { ctx, calls } = app({ 'POST /api/workouts': reply })
      const { isError, text } = await addWorkout({ exercises: [{ name: 'Squat' }], allowDuplicate }, ctx)
      assert.equal(isError, true)
      assert.match(text, /may or may not have been saved.*list_workouts/)
      assert.match(text, /A later "Nothing was saved" speaks only for that later call\./)
      // One matching entry is there already, so finding one proves nothing.
      if (allowDuplicate) assert.match(text, /one matching entry was already there.*second copy/)
      else assert.doesNotMatch(text, /second copy|already there/)
      assert.equal(posted(calls).length, 1)
    }
  }
})

test('a listing after a lost reply and a stopped app says nothing about the add', async () => {
  const routes = { 'GET /api/ping': PING, 'POST /api/workouts': new TypeError('fetch failed') }
  const { ctx } = fake(routes)
  const add = await addWorkout({ exercises: [{ name: 'Squat' }] }, ctx)
  assert.match(add.text, /may or may not have been saved/)
  routes['GET /api/ping'] = new TypeError('fetch failed')
  const list = await listWorkouts(ctx)
  assert.deepEqual(list, { isError: true, text: DOWN })
  assert.doesNotMatch(list.text, CLAIM)
})

const saved = (performedAt, rows) => ({ id: 'w 1', performedAt, source: 'assistant', rows })
const SQUATS = [{ exercise: 'squat', sets: 4, assumed: false }]

test('sends only the changes, and reports the workout before and after', async () => {
  const before = saved(local(2027, 0, 2, 16, 39), SQUATS)
  const workout = saved(local(2027, 0, 2, 9, 30), SQUATS)
  const { ctx, calls } = app({ 'PATCH /api/workouts/w%201': [200, { workout, before, assumed: [] }] })
  const performedAt = '2027-01-02T09:30:00+00:00'
  const { isError, text } = await updateWorkout({ id: 'w 1', performedAt }, ctx)
  assert.equal(isError, false, text)
  assert.deepEqual(JSON.parse(calls[1].body), { performedAt })
  assert.match(text, /^Changed/)
  assert.match(text, /Before: Sat Jan 02 2027 16:39.*\n {2}1\. squat: 4 sets/)
  assert.match(text, /Now: Sat Jan 02 2027 09:30.*\n {2}1\. squat: 4 sets/)
  assert.doesNotMatch(text, /Assumed/)
})

test('a refused change says nothing was changed, once', async () => {
  const cases = [
    [422, { errors: [{ row: 0, message: 'Unknown exercise "Front Squat".', suggestions: ['Squat'] }] }, /refused this change.*Row 1 \("Front Squat"\).*Ask the user which/s],
    [404, { error: 'Not found.' }, /No workout has that id.*list_workouts/],
    [409, { error: 'The workout file w.json is damaged (not valid JSON). It has not been changed.' }, /is damaged/],
    [500, { error: 'Something went wrong (EACCES). Nothing was changed.' }, /EACCES/],
  ]
  for (const [status, reply, expected] of cases) {
    const { ctx } = app({ 'PATCH /api/workouts/w1': [status, reply] })
    const { isError, text } = await updateWorkout({ id: 'w1', exercises: [{ name: 'Front Squat' }] }, ctx)
    assert.equal(isError, true)
    assert.match(text, expected)
    assert.equal(text.match(/Nothing was changed\./g)?.length, 1, text)
    assert.doesNotMatch(text, /saved|has not been changed/)
  }
})

test('does not claim nothing changed when the reply to a change is lost', async () => {
  for (const reply of [new TypeError('fetch failed'), [200, 'cut off{'], [200, {}]]) {
    const { ctx, calls } = app({ 'PATCH /api/workouts/w1': reply })
    const { isError, text } = await updateWorkout({ id: 'w1', performedAt: '2027-01-01' }, ctx)
    assert.equal(isError, true)
    assert.match(text, /may or may not have been changed.*list_workouts/)
    assert.doesNotMatch(text, /Nothing was/)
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

test('with the real API: a listed workout is moved to 9:30 and keeps its rows', async (t) => {
  const { ctx, saved } = await real(t)
  const rows = [{ name: 'Bench' }, { name: 'Squat', sets: 4 }]
  await addWorkout({ performedAt: '2027-01-09', exercises: rows }, ctx)
  const first = JSON.parse(await saved()).workouts[0]

  const listed = (await listWorkouts(ctx)).text
  const [, zone, id] = /\(UTC([+-]\d\d:\d\d)\) \(id ([^)]+)\)/.exec(listed)
  const result = await updateWorkout({ id, performedAt: `2027-01-09T09:30:00${zone}` }, ctx)
  assert.equal(result.isError, false, result.text)
  assert.match(result.text, /Now: Sat Jan 09 2027 09:30/)
  const [moved] = JSON.parse(await saved()).workouts
  assert.deepEqual(moved, { ...first, performedAt: new Date(2027, 0, 9, 9, 30).toISOString() })

  // A row sent back under its listed id is not named twice.
  const again = await updateWorkout({ id, exercises: [{ name: 'squat', sets: 5 }] }, ctx)
  assert.match(again.text, /Now: .*\n {2}1\. squat: 5 sets$/m)


  const file = await saved()
  const refused = await updateWorkout({ id, source: 'form' }, ctx)
  assert.match(refused.text, /Nothing was changed\..*Unknown field "source"/s)
  assert.equal(await saved(), file)
})

test('with the real API: a damaged file is reported and kept', async (t) => {
  const { ctx, saved } = await real(t, 'not json')
  const add = await addWorkout({ exercises: [{ name: 'Squat' }] }, ctx)
  assert.equal(add.isError, true)
  assert.match(add.text, /is damaged.*Nothing was saved\./)
  const list = await listWorkouts(ctx)
  assert.equal(list.isError, true)
  assert.match(list.text, /is damaged \(not valid JSON\)\.$/)
  assert.doesNotMatch(list.text, CLAIM)
  assert.equal(await saved(), 'not json')
})

test('the manifest lists the tools the server registers', async () => {
  const source = (name) => readFile(new URL(`../extension/${name}`, import.meta.url), 'utf8')
  const registered = [...(await source('server/index.js')).matchAll(/registerTool\(\s*'([^']+)'/g)]
  assert.deepEqual(
    JSON.parse(await source('manifest.json')).tools.map((tool) => tool.name),
    registered.map(([, name]) => name),
  )
  assert.ok(registered.some(([, name]) => name === 'update_workout'))
})

// Claude Desktop only sees an update if the version rises, and it is repeated.
test('the extension states version 1.1.0 everywhere', async () => {
  const source = (name) => readFile(new URL(`../extension/${name}`, import.meta.url), 'utf8')
  const json = async (name) => JSON.parse(await source(name))
  const lock = await json('package-lock.json')
  const [, served] = /new McpServer\(\{ name: 'anatomy-app', version: '([^']+)' \}\)/.exec(
    await source('server/index.js'),
  )
  assert.deepEqual(
    [
      (await json('manifest.json')).version,
      (await json('package.json')).version,
      lock.version,
      lock.packages[''].version,
      served,
    ],
    Array(5).fill('1.1.0'),
  )
})
