// The workout history: one JSON file outside the repo. It is the only copy, so
// anything unexpected stops with an error instead of being written over.
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

const VERSION = 1
// Fails on bad bytes; reading them loosely would save replacement characters.
const utf8 = new TextDecoder('utf-8', { fatal: true })

export class StoreUnreadableError extends Error {
  constructor(path, reason, options) {
    super(`The workout file ${path} ${reason}. It has not been changed.`, options)
    this.name = 'StoreUnreadableError'
  }
}

/** Where the history is kept. An empty setting is refused: it was meant to name another file. */
export function dataPath(env) {
  const path = env.ANATOMY_DATA_FILE
  if (path === undefined) return join(homedir(), '.anatomy-app', 'workouts.json')
  if (!path.trim()) {
    throw new Error(
      'ANATOMY_DATA_FILE is set but empty. Give it a file path, or unset it to use ~/.anatomy-app/workouts.json.',
    )
  }
  return path
}

async function read(path) {
  let data
  try {
    data = JSON.parse(utf8.decode(await readFile(path)))
  } catch (cause) {
    // Only a missing file means there is no history yet.
    if (cause.code === 'ENOENT') return { version: VERSION, workouts: [] }
    let reason = `could not be read (${cause.code})`
    if (cause instanceof SyntaxError) reason = 'is damaged (not valid JSON)'
    if (cause.code === 'ERR_ENCODING_INVALID_ENCODED_DATA') reason = 'is damaged (not valid UTF-8)'
    throw new StoreUnreadableError(path, reason, { cause })
  }
  if (data?.version > VERSION) {
    throw new StoreUnreadableError(path, `is version ${data.version}, from a newer copy of the app`)
  }
  if (data?.version !== VERSION || !Array.isArray(data.workouts)) {
    throw new StoreUnreadableError(path, 'is damaged (not a list of workouts)')
  }
  return data
}

// Replaces the file in one step, so a crash leaves the old one or the new one.
async function write(path, data) {
  // One name per write: a shared one lets two writers mix their bytes.
  const temp = `${path}.${process.pid}.${randomUUID()}.tmp`
  await mkdir(dirname(path), { recursive: true })
  try {
    await writeFile(temp, `${JSON.stringify(data, null, 2)}\n`, { flush: true })
    await rename(temp, path)
  } catch (error) {
    await rm(temp, { force: true })
    throw error
  }
}

// Updates from one store run one at a time. Two running copies of the app do not
// share this queue.
export function createStore(path) {
  let queue = Promise.resolve()

  async function apply(fn) {
    const data = await read(path)
    const { workouts, result } = await fn(data.workouts)
    if (!Array.isArray(workouts)) throw new TypeError('An update must return a list of workouts')
    await write(path, { ...data, workouts })
    return result
  }

  return {
    list: async () => (await read(path)).workouts,
    update(fn) {
      const run = queue.then(() => apply(fn))
      queue = run.catch(() => {})
      return run
    },
  }
}
