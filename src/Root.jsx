import { useEffect, useState } from 'react'
import App from './App'
import RecoveryScreen from './recovery/RecoveryScreen'

// Exactly this: muscle and exercise links, and anything else, open Explore.
const readMode = () => (window.location.hash === '#recovery' ? 'recovery' : 'explore')

export default function Root() {
  const [mode, setMode] = useState(readMode)

  useEffect(() => {
    const sync = () => setMode(readMode())
    window.addEventListener('hashchange', sync)
    window.addEventListener('popstate', sync)
    return () => {
      window.removeEventListener('hashchange', sync)
      window.removeEventListener('popstate', sync)
    }
  }, [])

  return mode === 'recovery' ? <RecoveryScreen /> : <App />
}
