// What the extension's tools do: call the local app's API and put its reply
// in words. No package is imported, so the tests run without installing any.
// Validation and the duplicate rules stay in the app.

export const DEFAULT_URL = 'http://127.0.0.1:5173'

/** The App address setting, which can arrive empty or as "${user_config.app_url}". */
export function appUrl(env) {
  const configured = (env.ANATOMY_APP_URL ?? '').trim()
  return configured && !configured.includes('${') ? configured : DEFAULT_URL
}

const NOT_SAVED = 'Nothing was saved.'
const NOT_CHANGED = 'Nothing was changed.'
const NOT_RUNNING =
  'The anatomy app is not running. Start it with `npm run dev` in the project folder, then try again.'

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const ok = (text) => ({ isError: false, text })
const failed = (text) => ({ isError: true, text })

/** For a workout that was sent with no readable reply: it may be in the file. */
function unknownResult(payload) {
  const check =
    payload?.allowDuplicate === true
      ? 'It was sent with "allowDuplicate", so one matching entry was already there: check list_workouts for a second copy before sending it again.'
      : 'Check with list_workouts before sending it again.'
  return failed(
    `The workout was sent, but no readable reply came back, so it may or may not have been saved. ${check} A later "Nothing was saved" speaks only for that later call.`,
  )
}

/** A failed tool, thrown from wherever the calls to the app go wrong. */
class Failure extends Error {}

/** `{ status, body }`, where body is undefined if the reply is not JSON. Throws if there is none. */
async function call({ baseUrl, fetch }, path, { payload, method = 'POST', timeout = 10_000 } = {}) {
  const response = await fetch(new URL(path, baseUrl), {
    ...(payload !== undefined && {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
    signal: AbortSignal.timeout(timeout),
  })
  const text = await response.text()
  let body
  try {
    body = JSON.parse(text)
  } catch {
    body = undefined
  }
  return { status: response.status, body }
}

const isSuccess = (status) => status >= 200 && status < 300

function refusal({ status, body }) {
  const error = typeof body?.error === 'string' ? body.error : `The app replied with status ${status}.`
  return new Failure(error)
}

/** Throws unless the anatomy app is what answers at the address. */
async function ping(ctx) {
  let protocol
  try {
    protocol = new URL(ctx.baseUrl).protocol
  } catch {
    protocol = null
  }
  if (protocol !== 'http:' && protocol !== 'https:') {
    throw new Failure(
      `"${ctx.baseUrl}" is not a web address. Set the extension's App address to ${DEFAULT_URL}.`,
    )
  }
  let reply
  try {
    reply = await call(ctx, '/api/ping', { timeout: 5000 })
  } catch {
    throw new Failure(NOT_RUNNING)
  }
  // Another web server on the port can also answer 200, so check who it is.
  if (!isSuccess(reply.status) || reply.body?.app !== 'anatomy-app') {
    throw new Failure(`Something else is answering at ${ctx.baseUrl}.`)
  }
}

async function read(ctx, path) {
  await ping(ctx)
  let reply
  try {
    reply = await call(ctx, path)
  } catch {
    throw new Failure(NOT_RUNNING)
  }
  if (!isSuccess(reply.status) || !isObject(reply.body)) throw refusal(reply)
  return reply.body
}

const notSaved = (message) => `${message} ${NOT_SAVED}`

// A listing says nothing about saving: after a lost reply to an add, that would
// be taken as the answer about the add. The server's own such words go too.
const noClaim = (message) => message.replace(/ (Nothing was changed|It has not been changed)\./g, '')

// The server's own words on this are dropped, so that it is said once.
const notChanged = (message) => `${noClaim(message)} ${NOT_CHANGED}`

const tool =
  (run, word = notSaved) =>
  async (...args) => {
    try {
      return await run(...args)
    } catch (error) {
      if (error instanceof Failure) return failed(word(error.message))
      throw error
    }
  }

// Saved workouts can have been edited by hand, so nothing in them is assumed.

const list = (value) => (Array.isArray(value) ? value.join(', ') : '')

/**
 * The time on this computer, which the app also uses to tell which day it was,
 * with the offset that a time sent back to the app has to carry.
 */
function when(performedAt) {
  const at = new Date(typeof performedAt === 'string' ? performedAt : NaN)
  if (Number.isNaN(at.getTime())) return 'unknown date'
  const time = [at.getHours(), at.getMinutes()].map((part) => String(part).padStart(2, '0'))
  const ahead = -at.getTimezoneOffset()
  const size = Math.abs(ahead)
  const offset = [Math.floor(size / 60), size % 60].map((part) => String(part).padStart(2, '0'))
  return `${at.toDateString()} ${time.join(':')} (UTC${ahead < 0 ? '-' : '+'}${offset.join(':')})`
}

/** One saved row in words. `sent` is the name it was sent with, if that is known. */
function describeRow(row, sent) {
  if (!isObject(row)) return 'a row that could not be read'
  if (row.note !== undefined) return `${row.note}: note, counts for nothing`

  const parts = []
  let name
  if (row.custom !== undefined) {
    name = row.custom
    if (row.effort !== undefined) parts.push(`${row.effort} effort`)
    parts.push(`main ${list(row.primary) || 'none'}`)
    if (list(row.secondary)) parts.push(`assisting ${list(row.secondary)}`)
  } else if (row.exercise !== undefined) {
    name = sent && sent !== row.exercise ? `${sent} (${row.exercise})` : row.exercise
  } else {
    return 'a row that could not be read'
  }
  if (row.sets !== undefined) {
    parts.push(`${row.sets} ${row.sets === 1 ? 'set' : 'sets'}${row.assumed ? ' (assumed)' : ''}`)
  }
  if (row.reps !== undefined) parts.push(`${row.reps} reps`)
  if (row.weightKg !== undefined) parts.push(`${row.weightKg} kg`)
  if (row.as !== undefined) parts.push(`written "${row.as}"`)
  return `${name}: ${parts.join(', ')}`
}

function describeRows(workout, sent = []) {
  const rows = Array.isArray(workout?.rows) ? workout.rows : null
  if (!rows) return '  (its rows could not be read)'
  return rows.map((row, i) => `  ${i + 1}. ${describeRow(row, sent[i]?.name)}`).join('\n')
}

export const getNames = tool(async (ctx) => {
  const { exercises, muscles } = await read(ctx, '/api/catalogue')
  const names = exercises.map(({ name, aliases }) =>
    aliases.length ? `- ${name} (also: ${aliases.join(', ')})` : `- ${name}`,
  )
  const ids = muscles.map(({ id, name }) => `- ${id} (${name})`)
  return ok(`Exercise names:\n${names.join('\n')}\n\nMuscle ids:\n${ids.join('\n')}`)
})

export const listWorkouts = tool(async (ctx) => {
  const { workouts } = await read(ctx, '/api/workouts')
  if (!Array.isArray(workouts)) throw new Failure('The app sent no list of workouts.')
  if (!workouts.length) return ok('No workouts are saved yet.')
  const time = (workout) => Date.parse(workout?.performedAt) || 0
  const entries = workouts
    .toSorted((a, b) => time(b) - time(a))
    .map((workout) =>
      isObject(workout)
        ? `${when(workout.performedAt)} (id ${workout.id ?? 'none'})\n${describeRows(workout)}`
        : 'An entry that could not be read.',
    )
  return ok(`Saved workouts, newest first, in this computer's time:\n\n${entries.join('\n\n')}`)
}, noClaim)

const ASK = 'Ask the user which they meant.'
const TELL = 'Tell the user about any change to what they approved before sending it again.'

/** The API's reasons for a 422, and what to do about them. */
function rejection(errors, payload, opening) {
  const next = new Set()
  const lines = errors.map(({ row, message, suggestions }) => {
    const unknown = Boolean(suggestions) || String(message).startsWith('Unknown exercise')
    next.add(unknown ? ASK : TELL)
    const name = payload?.exercises?.[row]?.name
    const where = Number.isInteger(row) ? `Row ${row + 1}${name ? ` ("${name}")` : ''}: ` : ''
    return `- ${where}${message}${suggestions ? ` Suggestions: ${list(suggestions)}.` : ''}`
  })
  return `${opening}\n${lines.join('\n')}\n${[...next].sort().join('\n')}`
}

export const addWorkout = tool(async (payload, ctx) => {
  await ping(ctx)
  let reply
  try {
    reply = await call(ctx, '/api/workouts', { payload })
  } catch {
    return unknownResult(payload)
  }
  const { status, body } = reply
  if (status === 422 && Array.isArray(body?.errors)) return failed(rejection(body.errors, payload, `The app refused this workout. ${NOT_SAVED}`))
  if (!isSuccess(status)) throw refusal(reply)
  if (!isObject(body?.workout)) return unknownResult(payload)

  const { workout, duplicate, assumed } = body
  if (duplicate) {
    // The saved rows can be in another order, so they are not matched to the sent names.
    return ok(
      `Already saved, nothing added. It matches this workout of ${when(workout.performedAt)}:\n${describeRows(workout)}\nOnly if the user says this was a second session, send it again with "allowDuplicate": true.`,
    )
  }
  const lines = [
    `Saved to the anatomy app, dated ${when(workout.performedAt)} (this computer's time):`,
    describeRows(workout, payload?.exercises),
  ]
  if (assumed?.length) lines.push(`Assumed 3 sets, as none were given: ${assumed.join(', ')}.`)
  return ok(lines.join('\n'))
})

/** For a change that was sent with no readable reply: it may be in the file. */
const unknownChange = () =>
  failed(
    'The change was sent, but no readable reply came back, so the workout may or may not have been changed. Check with list_workouts before sending it again.',
  )

export const updateWorkout = tool(async ({ id, ...changes }, ctx) => {
  await ping(ctx)
  let reply
  try {
    const path = `/api/workouts/${encodeURIComponent(id)}`
    reply = await call(ctx, path, { method: 'PATCH', payload: changes })
  } catch {
    return unknownChange()
  }
  const { status, body } = reply
  if (status === 422 && Array.isArray(body?.errors)) {
    return failed(rejection(body.errors, changes, `The app refused this change. ${NOT_CHANGED}`))
  }
  if (status === 404) throw new Failure('No workout has that id. Check list_workouts.')
  if (!isSuccess(status)) throw refusal(reply)
  const { workout, before, assumed } = body ?? {}
  if (!isObject(workout) || !isObject(before)) return unknownChange()

  const lines = [
    "Changed in the anatomy app (times are this computer's).",
    `Before: ${when(before.performedAt)}`,
    describeRows(before),
    `Now: ${when(workout.performedAt)}`,
    describeRows(workout, changes.exercises),
  ]
  if (assumed?.length) lines.push(`Assumed 3 sets, as none were given: ${assumed.join(', ')}.`)
  return ok(lines.join('\n'))
}, notChanged)
