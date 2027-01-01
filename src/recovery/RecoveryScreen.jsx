import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Viewer from '../components/Viewer'
import ModeSwitch from '../components/ModeSwitch'
import Segmented from '../components/Segmented'
import Panel from './Panel'
import ReviewForm from './ReviewForm'
import PasteJson from './PasteJson'
import History from './History'
import { button, field, heading } from './ui'
import { useWorkouts } from './useWorkouts'
import { muscleById } from '../data'
import { contributions, recovery } from '../workouts/recovery'
import { recoveringList, uncolouredPhrase, underneathNote } from '../workouts/describe'
import { toPayload } from '../workouts/draft'
import { copyInstructions } from '../workouts/instructions'

// One array, so that the viewer does not see a change on every render.
const NONE = []
const VIEWS = ['front', 'side', 'back']
const LAYERS = [
  ['all', 'Muscles'],
  ['deep', 'Deep'],
  ['skeleton', 'Skeleton'],
]
const HISTORY = { type: 'history', key: 'history' }
const NEW_WORKOUT = { source: 'form', exercises: [{ name: '' }] }

export default function RecoveryScreen() {
  const { workouts, loaded, now, error, readOnly, add, replace, remove } = useWorkouts()
  // The form or list over the panel, if any. It keeps its own copy of what it
  // shows, so a poll cannot reset it.
  const [sheet, setSheet] = useState(null)
  const opened = useRef(0)
  // True while a write is running. What started it then stays open, or its
  // outcome would be lost, and a "cancelled" workout saved all the same.
  const writing = useRef(false)
  const [copied, setCopied] = useState(false)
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
    // The explanation is under the history. An open form is left alone.
    setSheet((open) => (open?.type === 'history' && !writing.current ? null : open))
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

  const covered = sheet !== null

  // The explanation is at the top of the panel.
  useEffect(() => {
    if (selected && !covered) scrollRef.current.scrollTop = 0
  }, [selected, asked, covered])

  const openSheet = (next) => setSheet({ key: ++opened.current, ...next })
  // Editing starts from the history, and goes back to it.
  const closeSheet = useCallback(
    () => setSheet((open) => (open?.type === 'edit' ? HISTORY : null)),
    [],
  )

  // Escape closes what is on top first.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.isComposing || writing.current) return
      if (covered) closeSheet()
      else clear()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [covered, closeSheet, clear])

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(copyInstructions())
      setCopied(true)
    } catch {
      // Some browsers refuse. Then the text is shown, to be copied by hand.
      openSheet({ type: 'instructions' })
    }
  }

  const during = async (write) => {
    writing.current = true
    try {
      return await write()
    } finally {
      writing.current = false
    }
  }

  const actions = (
    <div className="flex shrink-0 flex-wrap gap-1.5 border-b border-white/10 p-2">
      {!readOnly && (
        <>
          <button type="button" onClick={() => openSheet({ type: 'add' })} className={button}>
            Add workout
          </button>
          <button type="button" onClick={() => openSheet({ type: 'paste' })} className={button}>
            Paste JSON
          </button>
          <button type="button" onClick={copy} aria-live="polite" className={button}>
            {copied ? 'Copied' : 'Copy instructions'}
          </button>
        </>
      )}
      <button type="button" onClick={() => setSheet(HISTORY)} className={button}>
        History
      </button>
    </div>
  )

  const save = (payload) => during(() => add(payload))

  const form = (title, draft, onSave) => (
    <ReviewForm
      key={sheet.key}
      title={title}
      draft={draft}
      onSave={onSave}
      onDone={closeSheet}
      onCancel={closeSheet}
    />
  )

  const sheets = {
    add: () => form('Add workout', NEW_WORKOUT, save),
    review: () => form('Check before saving', sheet.draft, save),
    edit: () =>
      form('Edit workout', sheet.draft, (payload) => during(() => replace(sheet.id, payload))),
    paste: () => (
      <PasteJson
        key={sheet.key}
        onDraft={(draft) => openSheet({ type: 'review', draft })}
        onCancel={closeSheet}
      />
    ),
    history: () => (
      <History
        key={sheet.key}
        workouts={workouts}
        loaded={loaded}
        readOnly={readOnly}
        onEdit={(workout) => openSheet({ type: 'edit', id: workout.id, draft: toPayload(workout) })}
        onDelete={(id) => during(() => remove(id))}
        onClose={closeSheet}
      />
    ),
    instructions: () => (
      <section key={sheet.key} aria-label="Instructions" className="p-3">
        <h2 className={heading}>Copy instructions</h2>
        <p className="mb-2 text-xs text-zinc-400">
          Copying was refused. Select the text below and copy it.
        </p>
        <textarea
          aria-label="Instructions for an assistant"
          readOnly
          value={copyInstructions()}
          onFocus={(e) => e.target.select()}
          rows={6}
          autoFocus
          className={`${field} font-mono text-xs!`}
        />
        <button type="button" onClick={closeSheet} className={`${button} mt-2`}>
          Close
        </button>
      </section>
    ),
  }

  return (
    // The browser's own focus ring and highlights are blue, and colour here
    // means a band. The date fields' own highlight is in index.css.
    <div className="recovery flex h-dvh w-screen overflow-hidden text-zinc-100 selection:bg-zinc-600 selection:text-white **:focus-visible:outline-zinc-300">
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

          {note && !covered && (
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
            sample={readOnly}
            hasHistory={workouts.length > 0}
            onSelect={select}
            onClose={clear}
            actions={actions}
            sheet={sheet && sheets[sheet.type]()}
            onAdd={readOnly ? undefined : () => openSheet({ type: 'add' })}
            scrollRef={scrollRef}
            listRef={listRef}
          />
        </aside>
      </main>
    </div>
  )
}
