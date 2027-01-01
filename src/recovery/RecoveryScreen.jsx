import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Viewer from '../components/Viewer'
import ModeSwitch from '../components/ModeSwitch'
import Segmented from '../components/Segmented'
import Panel from './Panel'
import { useWorkouts } from './useWorkouts'
import { muscleById } from '../data'
import { contributions, recovery } from '../workouts/recovery'
import { recoveringList, uncolouredPhrase, underneathNote } from '../workouts/describe'

// One array, so that the viewer does not see a change on every render.
const NONE = []
const VIEWS = ['front', 'side', 'back']
const LAYERS = [
  ['all', 'Muscles'],
  ['deep', 'Deep'],
  ['skeleton', 'Skeleton'],
]

export default function RecoveryScreen() {
  const { workouts, loaded, now, error } = useWorkouts()
  // Never in the address: that would put what was trained into links and history.
  const [selected, setSelected] = useState(null)
  // Counts picks, so that picking the selected muscle again can bring it into view.
  const [asked, setAsked] = useState(0)
  const [layer, setLayer] = useState('all')
  // A new object on every request, so pressing the current view re-frames.
  const [view, setView] = useState({ name: 'front', ids: NONE })
  const [facing, setFacing] = useState(view.name)
  const scrollRef = useRef(null)
  const listRef = useRef(null)

  const state = useMemo(() => recovery(workouts, now), [workouts, now])
  const list = useMemo(() => recoveringList(state), [state])
  const bands = useMemo(
    () => Object.fromEntries(Object.entries(state).map(([id, { band }]) => [id, band])),
    [state],
  )
  const rows = useMemo(
    () => (selected ? contributions(workouts, selected, now) : NONE),
    [workouts, selected, now],
  )
  const uncoloured = useMemo(
    () => (selected && !bands[selected] ? uncolouredPhrase(workouts, selected, now) : null),
    [workouts, selected, bands, now],
  )
  const note = underneathNote(list)

  const select = useCallback((id) => {
    setSelected(id)
    setAsked((n) => n + 1)
    setView({ name: muscleById[id].view, ids: [id] })
  }, [])

  const clear = useCallback(() => {
    if (!selected) return
    setSelected(null)
    setView((v) => ({ name: v.name, ids: NONE }))
  }, [selected])

  const showList = () => {
    const box = scrollRef.current
    box.scrollTo({ top: listRef.current.offsetTop, behavior: 'smooth' })
    listRef.current.focus({ preventScroll: true })
  }

  // The explanation is at the top of the panel.
  useEffect(() => {
    if (selected) scrollRef.current.scrollTop = 0
  }, [selected, asked])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') clear()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [clear])

  return (
    // The browser's own focus ring is blue, and colour here means a band.
    <div className="flex h-dvh w-screen overflow-hidden text-zinc-100 **:focus-visible:outline-zinc-300">
      <main className="flex min-w-0 flex-1 flex-col lg:flex-row min-[800px]:landscape:flex-row">
        <div className="@container relative min-h-0 flex-1">
          <Viewer
            layer={layer}
            primary={NONE}
            secondary={NONE}
            added={NONE}
            hidden={false}
            canAdd={false}
            view={view}
            onPick={({ id }) => select(id)}
            onClear={clear}
            onFacing={setFacing}
            bands={bands}
            selected={selected}
            asked={asked}
            onNeedAllLayers={() => setLayer('all')}
          />

          {/* Too narrow for both, the title makes way for the mode switch. */}
          <h1 className="pointer-events-none absolute left-4 top-3 text-sm font-semibold text-zinc-300 @max-[350px]:sr-only">
            Muscle Anatomy Explorer
          </h1>
          <div className="absolute right-3 top-2">
            <ModeSwitch mode="recovery" />
          </div>

          {note && (
            <button
              onClick={showList}
              // Beside the head, where it covers none of the body on a phone.
              className="absolute right-3 top-12 max-w-32 rounded-lg bg-zinc-900 px-3 py-1.5 text-right
                text-xs text-zinc-200 ring-1 ring-white/15 hover:text-white"
            >
              {note}
            </button>
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex flex-wrap justify-center gap-2 px-2">
            <div className="pointer-events-auto">
              <Segmented label="Layers" options={LAYERS} value={layer} onChange={setLayer} />
            </div>
            <div className="pointer-events-auto">
              <Segmented
                label="View"
                options={VIEWS.map((v) => [v, v])}
                value={facing}
                onChange={(name) => setView({ name, ids: selected ? [selected] : NONE })}
              />
            </div>
          </div>
        </div>

        {/* A fixed size on phones, so the model is not resized (and re-framed). */}
        <aside
          className="h-[45dvh] min-h-0 shrink-0 border-t border-white/10 bg-zinc-900 lg:h-auto lg:w-80
            lg:border-l lg:border-t-0 min-[800px]:landscape:h-auto min-[800px]:landscape:w-80
            min-[800px]:landscape:border-l min-[800px]:landscape:border-t-0"
        >
          <Panel
            list={list}
            selected={selected}
            state={selected ? state[selected] : undefined}
            rows={rows}
            uncoloured={uncoloured}
            now={now}
            error={error}
            loaded={loaded}
            hasHistory={workouts.length > 0}
            onSelect={select}
            onClose={clear}
            scrollRef={scrollRef}
            listRef={listRef}
          />
        </aside>
      </main>
    </div>
  )
}
