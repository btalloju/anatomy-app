// The API's requests and replies. It has no key, so it answers only this
// computer, and refuses what a web page from somewhere else could send.
import { randomUUID } from 'node:crypto'
import { EXERCISES, MUSCLES } from '../src/data/index.js'
import { ALIASES } from '../src/workouts/names.js'
import { findDuplicate, validateChange, validateWorkout } from '../src/workouts/validate.js'
import { StoreUnreadableError } from './store.js'

const LOOPBACK = ['127.0.0.1', '::1', '::ffff:127.0.0.1']
const HOST = /^(localhost|127\.0\.0\.1)(:\d+)?$/i
const WRITES = ['POST', 'PUT', 'PATCH', 'DELETE']
const MAX_BYTES = 64 * 1024
// Fails on bad bytes; reading them loosely would save replacement characters.
const utf8 = new TextDecoder('utf-8', { fatal: true })

const catalogue = {
  exercises: EXERCISES.map(({ name, primary, secondary }) => ({
    name,
    aliases: Object.keys(ALIASES).filter((alias) => ALIASES[alias] === name),
    primary,
    secondary,
  })),
  muscles: MUSCLES.map(({ id, name }) => ({ id, name })),
}

/** Ends a request with this status and JSON body. Thrown so that nothing is saved. */
class Reply extends Error {
  constructor(status, body) {
    super(`Reply ${status}`)
    this.status = status
    this.body = body
  }
}

const refuse = (status, error) => new Reply(status, { error })
const notFound = () => refuse(404, 'Not found.')

function guard({ socket, headers, method }) {
  const { host = '', origin } = headers
  if (!LOOPBACK.includes(socket.remoteAddress)) {
    throw refuse(403, 'Only this computer can use the app.')
  }
  // Another name for this computer could be one a website has pointed here.
  if (!HOST.test(host)) throw refuse(403, 'Open the app as localhost or 127.0.0.1.')
  if (origin !== undefined && origin !== `http://${host}`) {
    throw refuse(403, 'Requests from other websites are refused.')
  }
  // A page elsewhere cannot send this type without asking first.
  const type = (headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
  if (WRITES.includes(method) && type !== 'application/json') {
    throw refuse(415, 'Send "Content-Type: application/json".')
  }
}

async function readJson(req) {
  const chunks = []
  let bytes = 0
  // Read to the end even when it is too long, or the reply would not arrive.
  for await (const chunk of req) {
    bytes += chunk.length
    if (bytes <= MAX_BYTES) chunks.push(chunk)
  }
  if (bytes > MAX_BYTES) throw refuse(413, 'The request is over 64 KB.')
  try {
    return JSON.parse(utf8.decode(Buffer.concat(chunks)))
  } catch {
    throw refuse(400, 'The request is not valid JSON in UTF-8.')
  }
}

// The id in `/workouts/<id>`, or null for any other path.
function idIn(path) {
  const [, encoded] = /^\/workouts\/([^/]+)$/.exec(path) ?? []
  try {
    return encoded ? decodeURIComponent(encoded) : null
  } catch {
    return null
  }
}

// Entries in the file are not checked, so any of them may be null or malformed.
function indexOf(workouts, id) {
  const index = workouts.findIndex((workout) => workout?.id === id)
  if (index < 0) throw notFound()
  // A hand-edited file can repeat an id. Which one is meant cannot be told.
  if (workouts.findLastIndex((workout) => workout?.id === id) !== index) {
    throw refuse(
      409,
      'More than one workout has this id, so nothing was changed. Give each its own id in the workout file.',
    )
  }
  return index
}

/**
 * A `(req, res)` handler for the paths under `/api`, given without that prefix.
 * `store` is from `createStore`.
 */
export function createApiHandler(store, { now = () => new Date() } = {}) {
  async function readValid(req, validate) {
    const result = validate(await readJson(req), { now: now() })
    if (!result.ok) throw new Reply(422, { errors: result.errors })
    return result
  }

  async function add(req) {
    const { workout, allowDuplicate, assumed } = await readValid(req, validateWorkout)
    const saved = { id: randomUUID(), ...workout }
    // Looked for inside the update, so two requests at once cannot both save.
    await store.update((workouts) => {
      const same = !allowDuplicate && findDuplicate(workouts, workout)
      if (same) throw new Reply(200, { workout: same, duplicate: true, assumed: [] })
      return { workouts: [...workouts, saved] }
    })
    return new Reply(201, { workout: saved, duplicate: false, assumed })
  }

  async function replace(req, id) {
    const { workout, assumed } = await readValid(req, validateWorkout)
    const saved = { id, ...workout }
    await store.update((workouts) => ({ workouts: workouts.with(indexOf(workouts, id), saved) }))
    return new Reply(200, { workout: saved, assumed })
  }

  // Only what was sent is replaced, so a hand-edited entry keeps the rest.
  async function change(req, id) {
    const { changes, assumed } = await readValid(req, validateChange)
    const reply = await store.update((workouts) => {
      const index = indexOf(workouts, id)
      const before = workouts[index]
      const workout = { ...before, ...changes }
      return { workouts: workouts.with(index, workout), result: { workout, before, assumed } }
    })
    return new Reply(200, reply)
  }

  async function remove(id) {
    await store.update((workouts) => ({ workouts: workouts.toSpliced(indexOf(workouts, id), 1) }))
    return new Reply(204)
  }

  async function route(req) {
    guard(req)
    const path = req.url.split('?')[0]
    const request = `${req.method} ${path}`
    if (request === 'GET /ping') return new Reply(200, { app: 'anatomy-app' })
    if (request === 'GET /catalogue') return new Reply(200, catalogue)
    if (request === 'GET /workouts') return new Reply(200, { workouts: await store.list() })
    if (request === 'POST /workouts') return add(req)

    const id = idIn(path)
    if (id !== null && req.method === 'PUT') return replace(req, id)
    if (id !== null && req.method === 'PATCH') return change(req, id)
    if (id !== null && req.method === 'DELETE') return remove(id)
    throw notFound()
  }

  function failure(error) {
    if (error instanceof Reply) return error
    if (error instanceof StoreUnreadableError) return refuse(409, error.message)
    console.error('anatomy-app:', error)
    return refuse(500, `Something went wrong (${error?.code ?? error?.name}). Nothing was changed.`)
  }

  // Nothing is left to reject: that would stop the dev server.
  return async (req, res) => {
    const { status, body } = await route(req).catch(failure)
    if (body === undefined) res.writeHead(status).end()
    else res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
  }
}
