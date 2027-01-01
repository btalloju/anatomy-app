// Calls to the local API (see server/api.js). Neither function throws.

/** A poll that takes this long counts as no reply. */
const TIMEOUT_MS = 5000
const NO_REPLY = 'The app is not responding.'

// Every write needs this type, a DELETE with no body included.
const JSON_TYPE = { 'Content-Type': 'application/json' }

const workoutPath = (id) => (id === undefined ? '' : `/${encodeURIComponent(id)}`)

/** `{ ok: true, workouts }`, or `{ ok: false, status?, error? }`. */
export async function listWorkouts() {
  try {
    const res = await fetch('/api/workouts', {
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const text = await res.text()
    const { workouts, error } = JSON.parse(text)
    if (res.ok && Array.isArray(workouts)) return { ok: true, workouts, text }
    return { ok: false, status: res.status, error }
  } catch {
    return { ok: false }
  }
}

/** `{ ok, workout?, duplicate?, errors?, error? }`. A write is never given up on early. */
export async function writeWorkout(method, id, payload) {
  try {
    const res = await fetch(`/api/workouts${workoutPath(id)}`, {
      method,
      headers: JSON_TYPE,
      body: payload && JSON.stringify(payload),
    })
    // A deletion is answered with no body.
    const { workout, duplicate, errors, error } = res.status === 204 ? {} : await res.json()
    return { ok: res.ok, workout, duplicate, errors, error }
  } catch {
    return { ok: false, error: NO_REPLY }
  }
}
