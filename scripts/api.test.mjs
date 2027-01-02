// Temporary folders only: no test may reach the real data file.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, request } from 'node:http'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { createApiHandler } from '../server/api.js'
import { createStore } from '../server/store.js'
import { EXERCISES, MUSCLES } from '../src/data/index.js'

// Fixed, so the spec's example is in the past and no test crosses midnight.
const now = () => new Date(2027, 0, 10, 12)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const JSON_TYPE = { 'content-type': 'application/json' }

const EXAMPLE = {
  performedAt: '2027-01-01T18:30:00+00:00',
  exercises: [
    { name: 'Squat', sets: 4, reps: 8, weightKg: 80 },
    { name: 'Romanian Deadlift', sets: 3, as: 'RDLs x3' },
    { name: 'Climbing', effort: 'moderate', primary: ['lats', 'forearm-flexors'], secondary: ['biceps'] },
    { name: 'Stretching', note: true },
  ],
}
const SQUAT = { exercises: [{ name: 'Squat' }] }

async function serve(t, handler) {
  const server = createServer(handler)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise((resolve) => server.close(resolve)))
  return server.address().port
}

// `node:http` rather than fetch, which will not send a Host of our choosing.
function client(port) {
  return (method, path, { body, headers } = {}) =>
    new Promise((resolve, reject) => {
      const raw = typeof body === 'string' || Buffer.isBuffer(body)
      const sent = raw ? body : (JSON.stringify(body) ?? '')
      const req = request(
        {
          host: '127.0.0.1',
          port,
          method,
          path,
          // Without a length, the client sends a DELETE body the server cannot read.
          headers: {
            ...(method !== 'GET' && { ...JSON_TYPE, 'content-length': Buffer.byteLength(sent) }),
            ...headers,
          },
          agent: false,
        },
        (res) => {
          const chunks = []
          res.on('data', (chunk) => chunks.push(chunk))
          res.on('end', () => {
            const text = Buffer.concat(chunks).toString()
            resolve({ status: res.statusCode, text, body: text ? JSON.parse(text) : undefined })
          })
        },
      )
      req.on('error', reject)
      req.end(sent)
    })
}

// An API over a temporary data file. `initial` is the file's text, if it has one.
async function api(t, initial) {
  const dir = await mkdtemp(join(tmpdir(), 'anatomy-api-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const path = join(dir, 'workouts.json')
  if (initial !== undefined) await writeFile(path, initial)
  const port = await serve(t, createApiHandler(createStore(path), { now }))
  const call = client(port)
  return {
    port,
    path,
    call,
    post: (body, headers) => call('POST', '/workouts', { body, headers }),
    stored: async () => (await call('GET', '/workouts')).body.workouts,
    file: () => readFile(path, 'utf8').catch((error) => error.code),
  }
}

test('ping says which app is answering', async (t) => {
  const { call } = await api(t)
  const { status, body } = await call('GET', '/ping')
  assert.equal(status, 200)
  assert.deepEqual(body, { app: 'anatomy-app' })
})

test('the catalogue lists every exercise with its aliases, and every muscle', async (t) => {
  const { call } = await api(t)
  const { status, body } = await call('GET', '/catalogue')
  assert.equal(status, 200)
  assert.equal(body.exercises.length, EXERCISES.length)
  assert.deepEqual(body.muscles, MUSCLES.map(({ id, name }) => ({ id, name })))
  const named = (name) => body.exercises.find((e) => e.name === name)
  const { primary, secondary } = EXERCISES.find((e) => e.name === 'Squat')
  assert.deepEqual(named('Squat'), { name: 'Squat', aliases: ['Back Squat'], primary, secondary })
  assert.deepEqual(named('Incline Press').aliases, ['Incline Bench', 'Incline Bench Press'])
  assert.ok(body.exercises.every((e) => Array.isArray(e.aliases)))
})

test('a posted workout is saved with an id and listed', async (t) => {
  const { post, stored } = await api(t)
  const { status, body } = await post(EXAMPLE)
  assert.equal(status, 201)
  assert.equal(body.duplicate, false)
  assert.deepEqual(body.assumed, [])
  assert.match(body.workout.id, UUID)
  assert.equal(body.workout.performedAt, '2027-01-01T18:30:00.000Z')
  assert.equal(body.workout.source, 'assistant')
  assert.equal(body.workout.rows.length, 4)
  assert.deepEqual(await stored(), [body.workout])
})

test('the reply names the exercises whose sets were assumed', async (t) => {
  const { post } = await api(t)
  const { body } = await post(SQUAT)
  assert.deepEqual(body.assumed, ['Squat'])
  assert.equal(body.workout.rows[0].sets, 3)
})

for (const [what, payload] of [
  ['with a time', EXAMPLE],
  ['without one', { exercises: EXAMPLE.exercises }],
]) {
  test(`the same workout ${what} is saved once, unless duplicates are allowed`, async (t) => {
    const { post, stored, file } = await api(t)
    const first = (await post(payload)).body.workout
    const before = await file()

    const again = await post(payload)
    assert.equal(again.status, 200)
    assert.deepEqual(again.body, { workout: first, duplicate: true, assumed: [] })
    assert.equal(await file(), before)

    const second = await post({ ...payload, allowDuplicate: true })
    assert.equal(second.status, 201)
    assert.notEqual(second.body.workout.id, first.id)
    assert.equal((await stored()).length, 2)
  })
}

test('the same workout sent twice at once is saved once', async (t) => {
  const { post, stored } = await api(t)
  const replies = await Promise.all([post(EXAMPLE), post(EXAMPLE)])
  assert.deepEqual(replies.map((r) => r.status).sort(), [200, 201])
  assert.equal((await stored()).length, 1)
})

test('fetch without an Origin, as the extension and scripts send it, is allowed', async (t) => {
  const { port } = await api(t)
  const url = `http://127.0.0.1:${port}`
  assert.equal((await fetch(`${url}/ping`)).status, 200)
  const posted = await fetch(`${url}/workouts`, {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify(EXAMPLE),
  })
  assert.equal(posted.status, 201)
})

test('an Origin that matches the Host is allowed', async (t) => {
  const { port, post, stored } = await api(t)
  for (const name of ['localhost', '127.0.0.1']) {
    const host = `${name}:${port}`
    const { status } = await post(
      { ...EXAMPLE, allowDuplicate: true },
      { host, origin: `http://${host}` },
    )
    assert.equal(status, 201, name)
  }
  assert.equal((await stored()).length, 2)
})

test('another website is refused, and nothing changes', async (t) => {
  const { port, call, file } = await api(t)
  const origins = [
    'http://evil.example',
    'http://127.0.0.1:1',
    `http://localhost:${port}`, // the Host below is 127.0.0.1
    `https://127.0.0.1:${port}`,
    'null',
  ]
  for (const origin of origins) {
    for (const [method, path] of [['GET', '/workouts'], ['GET', '/ping'], ['POST', '/workouts'], ['OPTIONS', '/workouts']]) {
      const { status, body } = await call(method, path, {
        body: method === 'POST' ? EXAMPLE : undefined,
        headers: { origin },
      })
      assert.equal(status, 403, `${method} ${path} from ${origin}`)
      assert.equal(typeof body.error, 'string')
    }
  }
  assert.equal(await file(), 'ENOENT')
})

test('a Host other than localhost or 127.0.0.1 is refused', async (t) => {
  const { post, call, file } = await api(t)
  const hosts = [
    'evil.example',
    'evil.example:5173',
    'localhost.evil.example',
    '127.0.0.1.evil.example',
    'localhost@evil.example',
  ]
  for (const host of hosts) {
    assert.equal((await call('GET', '/workouts', { headers: { host } })).status, 403, host)
    assert.equal((await post(EXAMPLE, { host })).status, 403, host)
  }
  assert.equal(await file(), 'ENOENT')
})

// A request no test client can make: from another computer, or with no Host.
async function fake(handler, remoteAddress, headers = { host: '127.0.0.1:5173' }) {
  const req = Object.assign(Readable.from([]), {
    method: 'GET',
    url: '/ping',
    headers,
    socket: { remoteAddress },
  })
  let status
  await new Promise((resolve) => {
    const res = {
      writeHead: (code) => ((status = code), res),
      setHeader: () => res,
      end: resolve,
    }
    handler(req, res)
  })
  return status
}

test('only this computer is answered', async () => {
  const handler = createApiHandler({})
  for (const address of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) {
    assert.equal(await fake(handler, address), 200, address)
  }
  for (const address of ['192.168.1.5', '::ffff:192.168.1.5', undefined]) {
    assert.equal(await fake(handler, address), 403, String(address))
  }
  assert.equal(await fake(handler, '127.0.0.1', {}), 403, 'no Host')
})

test('a write that is not JSON is refused', async (t) => {
  const { post, call, stored, file } = await api(t)
  const { id } = (await post(EXAMPLE)).body.workout
  const before = await file()
  const headers = { 'content-type': 'text/plain' }
  assert.equal((await post({ ...SQUAT }, headers)).status, 415)
  assert.equal((await call('PUT', `/workouts/${id}`, { body: SQUAT, headers })).status, 415)
  assert.equal((await call('PATCH', `/workouts/${id}`, { body: SQUAT, headers })).status, 415)
  assert.equal((await call('DELETE', `/workouts/${id}`, { headers })).status, 415)
  assert.equal((await post(SQUAT, { 'content-type': 'application/jsonp' })).status, 415)
  assert.equal((await post(SQUAT, { 'content-type': '' })).status, 415)
  assert.equal(await file(), before)
  assert.equal((await stored()).length, 1)
})

test('a workout with an unknown exercise is not saved, and gets suggestions', async (t) => {
  const { post, file } = await api(t)
  const { status, body } = await post({ exercises: [{ name: 'Squat' }, { name: 'Front Squat' }] })
  assert.equal(status, 422)
  assert.equal(body.errors.length, 1)
  assert.equal(body.errors[0].row, 1)
  assert.deepEqual(body.errors[0].suggestions, ['Squat'])
  assert.equal(await file(), 'ENOENT')
})

test('a body that is not JSON is refused', async (t) => {
  const { post, file } = await api(t)
  const latin1 = Buffer.from('{"exercises":[{"name":"Squat","as":"Développé"}]}', 'latin1')
  for (const body of ['not json', '', latin1]) {
    const reply = await post(body)
    assert.equal(reply.status, 400, String(body))
    assert.equal(typeof reply.body.error, 'string')
  }
  assert.equal(await file(), 'ENOENT')
})

test('characters of several bytes are kept', async (t) => {
  const { post, stored } = await api(t)
  const as = 'Développé 💪 '.repeat(2000) // long enough to arrive in pieces
  assert.equal((await post({ exercises: [{ name: 'Squat', as }] })).status, 201)
  assert.equal((await stored())[0].rows[0].as, as)
})

test('a body over 64 KB is refused', async (t) => {
  const { post, file } = await api(t)
  const json = JSON.stringify(SQUAT)
  const padded = (bytes) => json + ' '.repeat(bytes - Buffer.byteLength(json))
  for (const size of [64 * 1024 + 1, 5e6]) {
    const reply = await post(padded(size))
    assert.equal(reply.status, 413, String(size))
    assert.equal(typeof reply.body.error, 'string')
  }
  assert.equal(await file(), 'ENOENT')
  assert.equal((await post(padded(64 * 1024))).status, 201)
})

test('a workout can be replaced, keeping its id and place, with no duplicate check', async (t) => {
  const { post, call, stored } = await api(t)
  const first = (await post(EXAMPLE)).body.workout
  const second = (await post({ ...SQUAT, source: 'form' })).body.workout
  const { status, body } = await call('PUT', `/workouts/${first.id}`, {
    body: { ...SQUAT, source: 'form', performedAt: second.performedAt },
  })
  assert.equal(status, 200)
  assert.deepEqual(body.assumed, ['Squat'])
  assert.equal(body.workout.id, first.id)
  assert.deepEqual(body.workout.rows, second.rows)
  assert.deepEqual(await stored(), [body.workout, second])
})

test('a replacement that does not validate changes nothing', async (t) => {
  const { post, call, file } = await api(t)
  const { id } = (await post(EXAMPLE)).body.workout
  const before = await file()
  const reply = await call('PUT', `/workouts/${id}`, { body: { exercises: [] } })
  assert.equal(reply.status, 422)
  assert.equal(await file(), before)
})

test('a time change leaves the rows, source and assumed marks as they were', async (t) => {
  const { post, call, stored } = await api(t)
  const first = (await post({ ...SQUAT, source: 'paste' })).body.workout
  const second = (await post(EXAMPLE)).body.workout
  const { status, body } = await call('PATCH', `/workouts/${first.id}`, {
    body: { performedAt: '2027-01-02T09:30:00+00:00' },
  })
  assert.equal(status, 200)
  assert.deepEqual(body, {
    workout: { ...first, performedAt: '2027-01-02T09:30:00.000Z' },
    before: first,
    assumed: [],
  })
  assert.deepEqual(await stored(), [body.workout, second])
})

test('an exercise change replaces the rows and leaves the time and source', async (t) => {
  const { post, call, stored } = await api(t)
  const first = (await post({ ...EXAMPLE, source: 'form' })).body.workout
  const { status, body } = await call('PATCH', `/workouts/${first.id}`, { body: SQUAT })
  assert.equal(status, 200)
  assert.deepEqual(body.assumed, ['Squat'])
  assert.deepEqual(body.workout, { ...first, rows: [{ exercise: 'squat', sets: 3, assumed: true }] })
  assert.deepEqual(await stored(), [body.workout])
})

test('a hand-edited row the app would refuse does not stop a time change', async (t) => {
  const odd = { id: 'odd', performedAt: '2027-01-01T12:00:00.000Z', rows: [{ exercise: 'gone' }], mine: 1 }
  const { call, stored } = await api(t, JSON.stringify({ version: 1, workouts: [odd] }))
  const reply = await call('PATCH', '/workouts/odd', { body: { performedAt: '2027-01-03' } })
  assert.equal(reply.status, 200)
  assert.deepEqual(await stored(), [{ ...odd, performedAt: new Date(2027, 0, 3, 18).toISOString() }])
})

test('a change that does not validate changes nothing', async (t) => {
  const { post, call, file } = await api(t)
  const { id } = (await post(EXAMPLE)).body.workout
  const before = await file()
  const changes = [
    {},
    { source: 'form' },
    { performedAt: '2027-02-01' },
    { performedAt: '2027-01-02T09:30:00' },
    { exercises: [{ name: 'Front Squat' }] },
  ]
  for (const body of changes) {
    const reply = await call('PATCH', `/workouts/${id}`, { body })
    assert.equal(reply.status, 422, JSON.stringify(body))
    assert.ok(reply.body.errors.length)
  }
  assert.equal(await file(), before)
})

test('a workout can be deleted', async (t) => {
  const { post, call, stored } = await api(t)
  const first = (await post(EXAMPLE)).body.workout
  const second = (await post(SQUAT)).body.workout
  const reply = await call('DELETE', `/workouts/${first.id}`)
  assert.equal(reply.status, 204)
  assert.equal(reply.text, '')
  assert.deepEqual(await stored(), [second])
})

test('an unknown id or path is not found, and changes nothing', async (t) => {
  const { post, call, file } = await api(t)
  const { id } = (await post(EXAMPLE)).body.workout
  const before = await file()
  const requests = [
    ['PUT', '/workouts/nope'],
    ['PATCH', '/workouts/nope'],
    ['PATCH', '/workouts'],
    ['DELETE', '/workouts/nope'],
    ['DELETE', '/workouts/%'],
    ['DELETE', '/workouts'],
    ['DELETE', `/workouts/${id}/rows`],
    ['PUT', '/workouts'],
    ['POST', `/workouts/${id}`],
    ['GET', `/workouts/${id}`],
    ['GET', '/nope'],
    ['GET', '/'],
    ['POST', '/ping'],
  ]
  for (const [method, path] of requests) {
    const reply = await call(method, path, { body: method === 'GET' ? undefined : SQUAT })
    assert.equal(reply.status, 404, `${method} ${path}`)
    assert.equal(typeof reply.body.error, 'string')
  }
  assert.equal(await file(), before)
})

test('an id that two entries share is neither replaced nor deleted', async (t) => {
  const entry = (id, day) => ({
    id,
    performedAt: `2027-01-0${day}T12:00:00.000Z`,
    source: 'form',
    rows: [{ exercise: 'squat', sets: day, assumed: false }],
  })
  const workouts = [entry('twice', 1), entry('once', 2), entry('twice', 3)]
  const { call, file } = await api(t, JSON.stringify({ version: 1, workouts }))
  const before = await file()

  for (const [method, body] of [['PUT', SQUAT], ['PATCH', SQUAT], ['DELETE']]) {
    const reply = await call(method, '/workouts/twice', { body })
    assert.equal(reply.status, 409, method)
    assert.match(reply.body.error, /more than one workout has this id/i)
    assert.equal(await file(), before, method)
  }

  assert.equal((await call('PUT', '/workouts/once', { body: SQUAT })).status, 200)
  assert.equal((await call('DELETE', '/workouts/once')).status, 204)
})

test('a query string is ignored', async (t) => {
  const { call } = await api(t)
  assert.equal((await call('GET', '/workouts?t=1')).status, 200)
})

test('damaged entries in the file are passed over and kept', async (t) => {
  const damaged = [
    null,
    {},
    'text',
    { id: 'odd', performedAt: 'never', rows: [null] },
    { id: 'half', performedAt: '2027-01-10T11:00:00.000Z', rows: 'none' },
  ]
  const { post, call, stored } = await api(t, JSON.stringify({ version: 1, workouts: damaged }))
  const saved = await post(SQUAT)
  assert.equal(saved.status, 201)
  const { id } = saved.body.workout
  assert.equal((await post(SQUAT)).status, 200)
  assert.equal((await call('PUT', '/workouts/nope', { body: SQUAT })).status, 404)
  assert.equal((await call('PUT', `/workouts/${id}`, { body: SQUAT })).status, 200)
  assert.equal((await call('DELETE', `/workouts/${id}`)).status, 204)
  assert.deepEqual(await stored(), damaged)
  // A damaged entry with an id can still be cleared away.
  assert.equal((await call('DELETE', '/workouts/odd')).status, 204)
  assert.deepEqual(await stored(), damaged.filter((w) => w?.id !== 'odd'))
})

test('an unreadable file is reported and left as it is', async (t) => {
  const { post, call, file } = await api(t, 'not json')
  const replies = [
    await call('GET', '/workouts'),
    await post(EXAMPLE),
    await call('PUT', '/workouts/a', { body: SQUAT }),
    await call('PATCH', '/workouts/a', { body: SQUAT }),
    await call('DELETE', '/workouts/a'),
  ]
  for (const reply of replies) {
    assert.equal(reply.status, 409)
    assert.match(reply.body.error, /damaged.*not been changed/s)
  }
  assert.equal((await call('GET', '/ping')).status, 200)
  assert.equal(await file(), 'not json')
})

test('a failed write is answered with 500, and the server carries on', async (t) => {
  const logged = t.mock.method(console, 'error', () => {})
  const full = async () => {
    throw Object.assign(new Error('no space left on device'), { code: 'ENOSPC' })
  }
  const call = client(await serve(t, createApiHandler({ list: async () => [], update: full }, { now })))
  for (const [method, path] of [['POST', '/workouts'], ['PUT', '/workouts/a'], ['DELETE', '/workouts/a']]) {
    const reply = await call(method, path, { body: SQUAT })
    assert.equal(reply.status, 500, method)
    assert.match(reply.body.error, /ENOSPC/)
  }
  assert.equal(logged.mock.callCount(), 3)
  assert.equal((await call('GET', '/workouts')).status, 200)
})
