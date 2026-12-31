import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Viewer from './components/Viewer'
import Sidebar from './components/Sidebar'
import DetailPanel from './components/DetailPanel'
import { muscleById, exerciseById } from './data'

const NONE = []
const VIEWS = ['front', 'side', 'back']
const LAYERS = [
  ['all', 'Muscles'],
  ['deep', 'Deep'],
  ['skeleton', 'Skeleton'],
]

// The selection lives in the URL (#muscle/lats), so links and Back work.
function readHash() {
  const [type, id] = window.location.hash.slice(1).split('/')
  const table = { muscle: muscleById, exercise: exerciseById }[type]
  return table && Object.hasOwn(table, id) ? { type, id } : null
}

function viewFor(selection) {
  if (selection?.type === 'muscle') return muscleById[selection.id].view
  if (selection?.type === 'exercise') return muscleById[exerciseById[selection.id].primary[0]].view
  return 'front'
}

function Segmented({ options, value, onChange, label }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-lg bg-zinc-900/90 p-1 ring-1 ring-white/10">
      {options.map(([id, text]) => (
        <button
          key={id}
          onClick={() => onChange(id)}
          aria-pressed={value === id}
          className={`rounded-md px-3 py-1.5 text-xs capitalize ${
            value === id ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

export default function App() {
  const [selection, setSelection] = useState(readHash)
  const [tab, setTab] = useState(() => (readHash()?.type === 'exercise' ? 'exercises' : 'muscles'))
  const [layer, setLayer] = useState('all')
  // A new object on every request, so pressing the current view re-frames.
  const [view, setView] = useState(() => ({ name: viewFor(readHash()) }))
  // The side the camera is on, which dragging can change without a new request.
  const [facing, setFacing] = useState(view.name)
  const [menuOpen, setMenuOpen] = useState(false)
  const searchRef = useRef(null)

  const show = useCallback((next) => {
    setSelection(next)
    if (!next) return
    setTab(next.type === 'exercise' ? 'exercises' : 'muscles')
    setView({ name: viewFor(next) })
  }, [])

  const select = useCallback(
    (type, id) => {
      const hash = `#${type}/${id}`
      // An unchanged hash fires no event, so show it again directly.
      if (window.location.hash === hash) show({ type, id })
      else window.location.hash = hash
      setMenuOpen(false)
    },
    [show],
  )

  const clear = useCallback(() => {
    if (window.location.hash) {
      window.history.pushState(null, '', window.location.pathname + window.location.search)
    }
    show(null)
  }, [show])

  const pickOnModel = useCallback((id) => select('muscle', id), [select])

  useEffect(() => {
    const sync = () => show(readHash())
    window.addEventListener('hashchange', sync)
    window.addEventListener('popstate', sync)
    return () => {
      window.removeEventListener('hashchange', sync)
      window.removeEventListener('popstate', sync)
    }
  }, [show])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false)
        clear()
      } else if (e.key === '/' && e.target.tagName !== 'INPUT') {
        e.preventDefault()
        setMenuOpen(true)
        requestAnimationFrame(() => searchRef.current?.focus())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [clear])

  const [primary, secondary] = useMemo(() => {
    if (selection?.type === 'muscle') return [[selection.id], NONE]
    if (selection?.type === 'exercise') {
      const e = exerciseById[selection.id]
      return [e.primary, e.secondary]
    }
    return [NONE, NONE]
  }, [selection])

  return (
    <div className="flex h-dvh w-screen overflow-hidden text-zinc-100">
      {menuOpen && (
        <div className="fixed inset-0 z-10 md:hidden" onClick={() => setMenuOpen(false)} />
      )}

      <aside
        className={`${menuOpen ? 'flex' : 'hidden'} fixed inset-x-0 bottom-0 z-20 h-[70dvh] flex-col
          rounded-t-2xl border-t border-white/10 bg-zinc-900
          md:static md:flex md:h-full md:w-64 md:shrink-0 md:rounded-none md:border-r md:border-t-0`}
      >
        <Sidebar
          tab={tab}
          onTab={setTab}
          selection={selection}
          onSelect={select}
          onClose={() => setMenuOpen(false)}
          searchRef={searchRef}
          open={menuOpen}
        />
      </aside>

      <main className="flex min-w-0 flex-1 flex-col lg:flex-row min-[800px]:landscape:flex-row">
        <div className="@container relative min-h-0 flex-1">
          <Viewer
            layer={layer}
            primary={primary}
            secondary={secondary}
            view={view}
            onPick={pickOnModel}
            onClear={clear}
            onFacing={setFacing}
          />

          <h1 className="pointer-events-none absolute left-4 top-3 text-sm font-semibold text-zinc-300">
            Muscle Anatomy Explorer
          </h1>

          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex flex-wrap justify-center gap-2 px-2">
            <div className="pointer-events-auto">
              <Segmented label="Layers" options={LAYERS} value={layer} onChange={setLayer} />
            </div>
            <div className="pointer-events-auto">
              <Segmented
                label="View"
                options={VIEWS.map((v) => [v, v])}
                value={facing}
                onChange={(name) => setView({ name })}
              />
            </div>
            <button
              onClick={() => setMenuOpen(true)}
              aria-expanded={menuOpen}
              className="pointer-events-auto rounded-lg bg-orange-600 px-4 text-xs font-medium py-2 md:hidden"
            >
              Browse
            </button>
          </div>
        </div>

        {selection && (
          <aside
            className="max-h-[45dvh] min-h-0 shrink-0 border-t border-white/10 bg-zinc-900 flex flex-col
              lg:max-h-none lg:w-80 lg:border-l lg:border-t-0
              min-[800px]:landscape:max-h-none min-[800px]:landscape:w-80
              min-[800px]:landscape:border-l min-[800px]:landscape:border-t-0"
          >
            <DetailPanel key={selection.id} selection={selection} onSelect={select} onClose={clear} />
          </aside>
        )}
      </main>
    </div>
  )
}
