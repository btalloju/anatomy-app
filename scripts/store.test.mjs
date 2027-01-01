// Temporary folders only: no test may reach the real data file.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { createStore, dataPath, StoreUnreadableError } from '../server/store.js'

const workout = (id) => ({
  id,
  performedAt: '2027-01-01T18:00:00.000Z',
  source: 'form',
  rows: [{ exercise: 'squat', sets: 4, assumed: false }],
})
const append = (id) => (workouts) => ({ workouts: [...workouts, workout(id)], result: id })
const ids = async (store) => (await store.list()).map((w) => w.id)

// A data file path in folders that do not exist yet.
async function tempPath(t) {
  const dir = await mkdtemp(join(tmpdir(), 'anatomy-store-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return join(dir, 'nested', 'workouts.json')
}

async function fileWith(t, text) {
  const path = await tempPath(t)
  await mkdir(dirname(path))
  await writeFile(path, text)
  return path
}

test('with no file the list is empty, and reading creates nothing', async (t) => {
  const path = await tempPath(t)
  assert.deepEqual(await createStore(path).list(), [])
  await assert.rejects(readFile(path), { code: 'ENOENT' })
})

test('the first update creates the folder and a version 1 file', async (t) => {
  const path = await tempPath(t)
  assert.equal(await createStore(path).update(append('a')), 'a')
  assert.deepEqual(JSON.parse(await readFile(path, 'utf8')), { version: 1, workouts: [workout('a')] })
  assert.deepEqual(await readdir(dirname(path)), ['workouts.json'])
})

test('20 updates at once all survive', async (t) => {
  const store = createStore(await tempPath(t))
  const wanted = Array.from({ length: 20 }, (_, i) => `w${i}`)
  assert.deepEqual(await Promise.all(wanted.map((id) => store.update(append(id)))), wanted)
  assert.deepEqual(await ids(store), wanted)
})

// Either store may lose the other's change; neither may damage the file.
test('two stores writing at once leave a file that parses', async (t) => {
  const path = await tempPath(t)
  const stores = [createStore(path), createStore(path)]
  const many = Array.from({ length: 200 }, (_, i) => workout(`many${i}`))
  for (let round = 0; round < 50; round++) {
    await Promise.all(
      [many, [workout('one')]].map((workouts, i) => stores[i].update(() => ({ workouts }))),
    )
    assert.doesNotThrow(() => JSON.parse(readFileSync(path, 'utf8')), `round ${round}`)
  }
  assert.deepEqual(await readdir(dirname(path)), ['workouts.json'])
})

test('a change made by someone else is kept by the next update', async (t) => {
  const path = await tempPath(t)
  const store = createStore(path)
  await store.update(append('a'))
  const outside = { version: 1, workouts: [workout('a'), workout('outside')], note: 'by hand' }
  await writeFile(path, JSON.stringify(outside))
  assert.deepEqual(await ids(store), ['a', 'outside'])
  await store.update(append('b'))
  assert.deepEqual(await ids(store), ['a', 'outside', 'b'])
  assert.equal(JSON.parse(await readFile(path, 'utf8')).note, 'by hand')
})

const unreadable = {
  'not json': 'not json',
  'a newer version': '{"version":2,"workouts":[]}',
  'no workouts': '{"version":1}',
  'workouts that are not a list': '{"version":1,"workouts":{}}',
  'a bare null': 'null',
  'an empty file': '',
  'text saved as Latin-1': Buffer.from('{"version":1,"workouts":[{"note":"Développé"}]}', 'latin1'),
}

for (const [what, text] of Object.entries(unreadable)) {
  test(`${what}: list and update refuse, and the file is untouched`, async (t) => {
    const path = await fileWith(t, text)
    const store = createStore(path)
    let called = false
    await assert.rejects(store.list(), StoreUnreadableError)
    await assert.rejects(
      store.update((workouts) => {
        called = true
        return { workouts }
      }),
      StoreUnreadableError,
    )
    assert.equal(called, false)
    assert.deepEqual(await readFile(path), Buffer.from(text))
    assert.deepEqual(await readdir(dirname(path)), ['workouts.json'])
  })
}

test('a read error other than a missing file is not taken as no history', async (t) => {
  const path = await tempPath(t)
  await mkdir(path, { recursive: true }) // a folder where the file should be
  const store = createStore(path)
  await assert.rejects(store.list(), StoreUnreadableError)
  await assert.rejects(store.update(append('a')), StoreUnreadableError)
})

test('the message says whether the file is damaged or from a newer version', async (t) => {
  const damaged = await fileWith(t, 'not json')
  const newer = await fileWith(t, '{"version":2,"workouts":[]}')
  await assert.rejects(createStore(damaged).list(), /damaged.*not been changed/s)
  await assert.rejects(createStore(newer).list(), /version 2.*not been changed/s)
})

test('a failed update writes nothing and does not block the next', async (t) => {
  const path = await tempPath(t)
  const store = createStore(path)
  await store.update(append('a'))
  const before = await readFile(path)
  const boom = new Error('boom')
  const fail = (workouts) => {
    workouts.length = 0
    throw boom
  }
  await assert.rejects(store.update(fail), (error) => error === boom)
  assert.deepEqual(await readFile(path), before)

  const failed = store.update(fail)
  const next = store.update(append('b'))
  await assert.rejects(failed, (error) => error === boom)
  await next
  assert.deepEqual(await ids(store), ['a', 'b'])
})

test('an update that returns no list of workouts leaves the file alone', async (t) => {
  const path = await tempPath(t)
  const store = createStore(path)
  await store.update(append('a'))
  const before = await readFile(path)
  await assert.rejects(store.update(() => ({ result: 1 })), TypeError)
  assert.deepEqual(await readFile(path), before)
})

test('dataPath follows ANATOMY_DATA_FILE, else the home folder', () => {
  assert.equal(dataPath({ ANATOMY_DATA_FILE: '/x' }), '/x')
  assert.ok(dataPath({}).endsWith(join('.anatomy-app', 'workouts.json')))
})

// An empty value would otherwise fall back to the real history without a word.
test('dataPath refuses an ANATOMY_DATA_FILE that is set but empty', () => {
  for (const value of ['', '   ']) {
    assert.throws(() => dataPath({ ANATOMY_DATA_FILE: value }), /ANATOMY_DATA_FILE is set but empty/)
  }
})
