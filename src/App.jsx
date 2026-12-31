import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Viewer from './components/Viewer'
import Sidebar from './components/Sidebar'
import DetailPanel from './components/DetailPanel'
import { muscleById, exerciseById, itemById } from './data'
import * as selections from './data/selection'

const NONE = []
const VIEWS = ['front', 'side', 'back']
const LAYERS = [
  ['all', 'Muscles'],
  ['deep', 'Deep'],
  ['skeleton', 'Skeleton'],
]

// The selection lives in the URL (see data/selection.js), so links and Back work.
const readHash = () => selections.parse(window.location.hash)

const idsOf = (selection) => {
  if (!selection) return NONE
  if (selection.type === 'muscle') return selection.ids
  const e = exerciseById[selection.focus]
  return [...e.primary, ...e.secondary]
}

/** Where the camera should go to show a selection. */
function viewFor(selection) {
  let name = 'front'
  if (selection?.type === 'muscle') name = itemById[selection.focus].view
  if (selection?.type === 'exercise') name = muscleById[exerciseById[selection.focus].primary[0]].view
  return { name, ids: idsOf(selection) }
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
  const [view, setView] = useState(() => viewFor(readHash()))
  // The side the camera is on, which dragging can change without a new request.
  const [facing, setFacing] = useState(view.name)
  const [menuOpen, setMenuOpen] = useState(false)
  // A bone tapped on the model, waiting for the user to add it.
  const [offer, setOffer] = useState(null)
  const searchRef = useRef(null)
  const shown = useRef(selection)

  const show = useCallback((next) => {
    const before = shown.current
    shown.current = next
    setSelection(next)
    setOffer(null)
    if (!next) {
      if (before) setView((v) => ({ name: v.name, ids: NONE }))
      return
    }
    setTab(next.type === 'exercise' ? 'exercises' : 'muscles')
    if (!selections.keepsCamera(before, next)) setView(viewFor(next))
  }, [])

  // `replace` is for changes that Back should not step through.
  const go = useCallback(
    (next, { replace = false } = {}) => {
      const hash = selections.format(next)
      if (replace) window.history.replaceState(null, '', hash)
      // An unchanged hash fires no event, so show it directly.
      if (replace || window.location.hash === hash) show(next)
      else window.location.hash = hash
    },
    [show],
  )

  const select = useCallback(
    (type, id) => {
      const pick = type === 'exercise' ? selections.pickExercise : selections.pick
      const next = pick(selection, id)
      const reading = selection?.type === type && next.ids === selection.ids
      const again = window.location.hash === selections.format(next)
      go(next, { replace: reading })
      // Picking the only selected item again re-frames it.
      if (again && next.ids.length === 1) setView(viewFor(next))
      setMenuOpen(false)
    },
    [selection, go],
  )

  // Adds or removes an item without closing the list or moving the camera.
  const toggle = useCallback(
    (id) => {
      const has = selection?.type === 'muscle' && selection.ids.includes(id)
      go(has ? selections.remove(selection, id) : selections.add(selection, id))
    },
    [selection, go],
  )

  const clear = useCallback(() => {
    if (window.location.hash) {
      window.history.pushState(null, '', window.location.pathname + window.location.search)
    }
    show(null)
  }, [show])

  const dismiss = useCallback(() => {
    if (offer) setOffer(null)
    else if (selections.canDismiss(selection)) clear()
  }, [offer, selection, clear])

  const canAdd = selection?.type === 'muscle'
  // Hiding the others looks like the skeleton layer, and the two stay in step.
  const hidden = selection?.hidden ?? false
  const isolated = hidden || layer === 'skeleton'

  const chooseLayer = (next) => {
    setLayer(next)
    if (hidden && next !== 'skeleton') go(selections.toggleHidden(selection))
  }

  const toggleOthers = () => {
    if (isolated && layer === 'skeleton') setLayer('all')
    if (hidden || !isolated) go(selections.toggleHidden(selection))
  }

  const pickOnModel = useCallback(
    ({ id, bone, name }) => {
      if (!bone) select('muscle', id)
      else if (canAdd && selection.ids.includes(id)) select('muscle', id)
      else if (canAdd) setOffer({ id, name })
    },
    [canAdd, selection, select],
  )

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
        // Close whatever is open on top before clearing the selection.
        if (menuOpen) setMenuOpen(false)
        else if (offer) setOffer(null)
        else clear()
      } else if (e.key === '/' && e.target.tagName !== 'INPUT') {
        e.preventDefault()
        setMenuOpen(true)
        requestAnimationFrame(() => searchRef.current?.focus())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [clear, menuOpen, offer])

  const focus = selection?.focus
  const [primary, secondary, added] = useMemo(() => {
    if (selection?.type === 'muscle') {
      return [[selection.focus], NONE, selection.ids.filter((id) => id !== selection.focus)]
    }
    if (selection?.type === 'exercise') {
      const e = exerciseById[focus]
      return [e.primary, e.secondary, NONE]
    }
    return [NONE, NONE, NONE]
  }, [selection, focus])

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
          onToggle={toggle}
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
            added={added}
            hidden={hidden}
            canAdd={canAdd}
            view={view}
            onPick={pickOnModel}
            onClear={dismiss}
            onFacing={setFacing}
          />

          <h1 className="pointer-events-none absolute left-4 top-3 text-sm font-semibold text-zinc-300">
            Muscle Anatomy Explorer
          </h1>

          {offer && (
            <div
              role="group"
              aria-label="Add a bone"
              className="absolute inset-x-0 bottom-28 mx-auto flex w-fit items-center gap-2 rounded-lg bg-zinc-900
                py-1.5 pl-3 pr-1.5 text-xs ring-1 ring-white/10 md:bottom-16"
            >
              <span className="first-letter:uppercase">{offer.name}</span>
              <button
                onClick={() => toggle(offer.id)}
                className="rounded-md bg-orange-600 px-3 py-1.5 font-medium"
              >
                Add {itemById[offer.id].name.toLowerCase()}
              </button>
              <button onClick={() => setOffer(null)} aria-label="Dismiss" className="px-2 text-lg leading-none text-zinc-400">
                ×
              </button>
            </div>
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex flex-wrap justify-center gap-2 px-2">
            <div className="pointer-events-auto">
              <Segmented label="Layers" options={LAYERS} value={hidden ? 'skeleton' : layer} onChange={chooseLayer} />
            </div>
            <div className="pointer-events-auto">
              <Segmented
                label="View"
                options={VIEWS.map((v) => [v, v])}
                value={facing}
                onChange={(name) => setView({ name, ids: idsOf(selection) })}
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

        {/* A muscle panel has a fixed height on phones, so adding to it does
            not resize (and so re-frame) the model. */}
        {selection && (
          <aside
            className={`${canAdd ? 'h-[45dvh]' : 'max-h-[45dvh]'} min-h-0 shrink-0 border-t border-white/10
              bg-zinc-900 flex flex-col lg:h-auto lg:max-h-none lg:w-80 lg:border-l lg:border-t-0
              min-[800px]:landscape:h-auto min-[800px]:landscape:max-h-none min-[800px]:landscape:w-80
              min-[800px]:landscape:border-l min-[800px]:landscape:border-t-0`}
          >
            <DetailPanel
              selection={selection}
              onSelect={select}
              onToggle={toggle}
              onFocus={(id) => go(selections.focusOn(selection, id), { replace: true })}
              isolated={isolated}
              onHide={toggleOthers}
              onFit={() => setView({ name: facing, ids: idsOf(selection), keepAngle: true })}
              onClose={clear}
            />
          </aside>
        )}
      </main>
    </div>
  )
}
