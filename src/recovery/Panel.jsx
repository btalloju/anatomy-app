import { muscleById } from '../data'
import { BANDS } from '../workouts/bands'
import { readyPhrase } from '../workouts/describe'
import { heading, strongButton, tag, when } from './ui'

function Swatch({ band }) {
  return (
    <i
      aria-hidden="true"
      className="inline-block size-2.5 shrink-0 rounded-full ring-1 ring-white/30"
      style={{ background: BANDS[band].color }}
    />
  )
}

const timeLeft = (hours) => (hours < 1 ? 'under 1 h left' : `${Math.round(hours)} h left`)

// A custom row's name and sets come from the file unchecked.
function done({ sets, effort, role }) {
  return [
    Number.isFinite(sets) && `${sets} ${sets === 1 ? 'set' : 'sets'}`,
    typeof effort === 'string' && `${effort.toLowerCase()} effort`,
    role,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Why a muscle has the colour it has. `state` is its entry from `recovery()`. */
function Explanation({ muscle, state, rows, uncoloured, now, onClose }) {
  const band = state?.band ?? 'none'
  return (
    <section aria-label={muscle.name} className="border-b border-white/10 p-4">
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-semibold text-white">{muscle.name}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-zinc-200">
            <Swatch band={band} />
            {BANDS[band].label}
            {muscle.buried && <span className={tag}>under other muscles</span>}
          </p>
        </div>
        <button
          onClick={onClose}
          aria-label="Clear selection"
          className="-m-1 p-2 text-2xl leading-none text-zinc-500 hover:text-white"
        >
          ×
        </button>
      </header>

      {state?.band && (
        <p className="mt-2 text-sm text-zinc-300">
          {timeLeft(state.hoursLeft)}, {readyPhrase(state.readyAt, now)}
        </p>
      )}
      {!state?.band && (
        <p className="mt-2 text-sm text-zinc-300">
          {rows.length ? uncoloured : 'Nothing logged for it in the last four days.'}
        </p>
      )}

      {rows.length > 0 && (
        <>
          <h3 className={`${heading} mt-4`}>Last four days</h3>
          <ul className="space-y-2">
            {/* Keyed by place: a hand-edited workout may have no id. */}
            {rows.map((row, i) => (
              <li key={i} className="text-sm">
                <p className="flex flex-wrap items-center gap-x-2 text-zinc-200">
                  {typeof row.label === 'string' && row.label ? row.label : 'Unnamed exercise'}
                  {row.assumed && <span className={tag}>assumed</span>}
                </p>
                <p className="text-xs text-zinc-400">{done(row)}</p>
                <p className="text-xs text-zinc-500">{when(row.performedAt)}</p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-zinc-500">Reps and weight are not counted.</p>
        </>
      )}
    </section>
  )
}

function Legend() {
  const ranges = { light: 'up to 24 h', moderate: 'up to 48 h', heavy: 'over 48 h' }
  return (
    <footer aria-label="Legend" className="shrink-0 border-t border-white/10 px-4 py-2 text-[11px] text-zinc-500">
      <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-zinc-300">
        {Object.entries(BANDS).map(([id, { label }]) => (
          <li key={id} className="flex items-center gap-1.5">
            <Swatch band={id} />
            {label}
            {ranges[id] && <span className="text-zinc-500">{ranges[id]}</span>}
          </li>
        ))}
      </ul>
      <p className="mt-1">Grey does not mean safe: only that nothing logged is still counting.</p>
      <p>Estimate, not medical advice.</p>
    </footer>
  )
}

export default function Panel({
  list,
  selected,
  state,
  rows,
  uncoloured,
  now,
  error,
  loaded,
  sample,
  hasHistory,
  onSelect,
  onClose,
  actions,
  sheet,
  onAdd,
  scrollRef,
  listRef,
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      {error && (
        <p role="alert" className="shrink-0 border-b border-white/10 bg-white/10 px-4 py-2 text-xs wrap-anywhere text-zinc-100">
          {error}
        </p>
      )}

      {/* Above the sheet, so that the history is labelled too. */}
      {sample && (
        <p className="shrink-0 border-b border-white/10 px-4 py-1.5 text-xs text-zinc-400">
          <strong className="font-semibold text-zinc-100">Sample data</strong> · made-up workouts,
          read-only
        </p>
      )}

      {/* A form or the history covers the panel. The legend stays in sight. */}
      {sheet && (
        <div key={sheet.key} className="min-h-0 flex-1 overflow-y-auto">
          {sheet}
        </div>
      )}
      {/* Only hidden meanwhile, so that it keeps its place. */}
      <div className={sheet ? 'hidden' : 'contents'}>
        {actions}
        <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-y-auto">
          {selected && (
            <Explanation
              muscle={muscleById[selected]}
              state={state}
              rows={rows}
              uncoloured={uncoloured}
              now={now}
              onClose={onClose}
            />
          )}

          <section
            ref={listRef}
            tabIndex={-1}
            aria-label="Still recovering"
            className="p-2 outline-none focus:ring-1 focus:ring-inset focus:ring-white/30"
          >
            <h2 className={`${heading} px-2 pt-2`}>Still recovering</h2>
            {loaded && !list.length && (
              <p className="px-2 py-1 text-sm text-zinc-400">
                {hasHistory
                  ? 'Nothing is still recovering'
                  : 'Log a workout to see which muscles are still recovering.'}
              </p>
            )}
            {loaded && !hasHistory && onAdd && (
              <button type="button" onClick={onAdd} className={`${strongButton} mx-2 mt-1`}>
                Add workout
              </button>
            )}
            <ul>
              {list.map((muscle) => (
                <li key={muscle.id}>
                  <button
                    onClick={() => onSelect(muscle.id)}
                    aria-pressed={selected === muscle.id}
                    className={`flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left ${
                      selected === muscle.id ? 'bg-white/10' : 'hover:bg-white/5'
                    }`}
                  >
                    <span className="pt-1.5">
                      <Swatch band={muscle.band} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 text-sm text-zinc-100">
                        {muscle.name}
                        {muscle.buried && <span className={tag}>under other muscles</span>}
                      </span>
                      <span className="block text-xs text-zinc-400">
                        {BANDS[muscle.band].label} · {readyPhrase(muscle.readyAt, now)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <Legend />
    </div>
  )
}
