import { useCallback, useEffect, useRef, useState } from 'react'
import { listWorkouts, writeWorkout } from './api'
import { sampleWorkouts } from '../workouts/sample'

const POLL_MS = 3000
const TICK_MS = 60e3
const STALE = 'The app is not responding. Showing the last data loaded.'
const DEMO = { ok: false, error: 'The demo cannot be changed.' }

// The built site is a demo with no API, so it must not try to call one.
const readOnly = !import.meta.env.DEV

/**
 * The saved workouts, kept up to date, and the time they are read at.
 * `loaded` is false until there is a first reply to show.
 */
export function useWorkouts() {
  const [workouts, setWorkouts] = useState(() => (readOnly ? sampleWorkouts(new Date()) : []))
  const [loaded, setLoaded] = useState(readOnly)
  const [error, setError] = useState(null)
  const [now, setNow] = useState(() => new Date())
  // Replies can arrive out of order, so one older than what is shown is dropped.
  const sent = useRef(0)
  const applied = useRef(0)
  // Unchanged history keeps the same list, so the body is not repainted.
  const shown = useRef(null)

  const refresh = useCallback(async () => {
    if (!import.meta.env.DEV) return
    const request = ++sent.current
    const reply = await listWorkouts()
    if (request <= applied.current) return
    applied.current = request

    if (!reply.ok) {
      // A 409 says what is wrong with the file, which only the user can put right.
      setError(reply.status === 409 && reply.error ? reply.error : STALE)
      return
    }
    setError(null)
    setLoaded(true)
    if (reply.text === shown.current) return
    shown.current = reply.text
    setWorkouts(reply.workouts)
    // A workout just saved must not read as being in the future.
    setNow(new Date())
  }, [])

  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), TICK_MS)
    const poll = setInterval(refresh, POLL_MS)
    // Timers slow down in a hidden tab, so catch up on the way back.
    const onVisible = () => {
      if (document.hidden) return
      setNow(new Date())
      refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    refresh()
    return () => {
      clearInterval(tick)
      clearInterval(poll)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  const write = useCallback(
    async (method, id, payload) => {
      if (!import.meta.env.DEV) return DEMO
      const result = await writeWorkout(method, id, payload)
      // A poll sent before the write finished may not include it.
      applied.current = sent.current
      await refresh()
      return result
    },
    [refresh],
  )

  const add = useCallback((payload) => write('POST', undefined, payload), [write])
  const replace = useCallback((id, payload) => write('PUT', id, payload), [write])
  const remove = useCallback((id) => write('DELETE', id), [write])

  return { workouts, loaded, now, error, readOnly, add, replace, remove }
}
