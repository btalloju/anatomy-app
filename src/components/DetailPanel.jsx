import { muscleById, exerciseById, itemById, exercisesFor } from '../data'
import { bonesFor, musclesOn, COMPLETE_BONES } from '../data/attachments'

function Section({ title, children }) {
  return (
    <section>
      <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{title}</h3>
      {children}
    </section>
  )
}

const chip = `border border-white/10 bg-white/5 text-xs text-zinc-200
  hover:border-orange-400/50 hover:text-orange-200`

/** With `onToggle`, each chip also gets a button to add it to the selection. */
function Chips({ items, type, onSelect, selected = [], onToggle }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => {
        const has = selected.includes(item.id)
        return (
          <span key={item.id} className="flex">
            <button
              onClick={() => onSelect(type, item.id)}
              className={`${chip} px-2.5 py-1 ${onToggle ? 'rounded-l-full' : 'rounded-full'}`}
            >
              {item.name}
              {item.parts && <span className="text-zinc-500"> · {item.parts}</span>}
            </button>
            {onToggle && (
              <button
                onClick={() => onToggle(item.id)}
                aria-label={`${has ? 'Remove' : 'Add'} ${item.name}`}
                className={`${chip} -ml-px rounded-r-full px-2 ${has ? 'text-sky-300' : ''}`}
              >
                {has ? '✓' : '+'}
              </button>
            )}
          </span>
        )
      })}
    </div>
  )
}

const named = (list) => list.map(({ id, parts }) => ({ ...itemById[id], parts }))

/** The bones a muscle attaches to, and what else is on its shoulder girdle bones. */
function Attachments({ muscle, ...chips }) {
  const bones = bonesFor(muscle.id)
  if (!bones.length) return null
  const shared = bones.filter(({ id }) => COMPLETE_BONES.includes(id))
  return (
    <>
      <Section title="Attaches to">
        <Chips items={named(bones)} type="muscle" {...chips} />
      </Section>
      {shared.map(({ id }) => (
        <Section key={id} title={`Also on the ${itemById[id].name.toLowerCase()}`}>
          <Chips items={named(musclesOn(id, muscle.id))} type="muscle" {...chips} />
        </Section>
      ))}
    </>
  )
}

function MuscleInfo({ muscle, selected, onSelect, onToggle }) {
  const { primary, secondary } = exercisesFor(muscle.id)
  return (
    <>
      <Section title="What it does">
        <p className="text-sm leading-relaxed text-zinc-200">{muscle.role}</p>
      </Section>
      {primary.length > 0 && (
        <Section title="Main exercises">
          <Chips items={primary} type="exercise" onSelect={onSelect} />
        </Section>
      )}
      {secondary.length > 0 && (
        <Section title="Also worked by">
          <Chips items={secondary} type="exercise" onSelect={onSelect} />
        </Section>
      )}
      <Attachments muscle={muscle} selected={selected} onSelect={onSelect} onToggle={onToggle} />
      {muscle.antagonists.length > 0 && (
        <Section title="Opposing muscles">
          <Chips
            items={muscle.antagonists.map((id) => muscleById[id])}
            type="muscle"
            onSelect={onSelect}
            selected={selected}
            onToggle={onToggle}
          />
        </Section>
      )}
      {muscle.injuries.length > 0 && (
        <Section title="Common problems">
          <ul className="list-disc space-y-0.5 pl-4 text-sm text-zinc-300 marker:text-orange-400/60">
            {muscle.injuries.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </Section>
      )}
      {muscle.care && (
        <Section title="Looking after it">
          <p className="text-sm leading-relaxed text-zinc-300">{muscle.care}</p>
        </Section>
      )}
    </>
  )
}

function ExerciseInfo({ exercise, onSelect }) {
  const list = (ids) => ids.map((id) => muscleById[id])
  return (
    <>
      <Section title="Primary muscles">
        <Chips items={list(exercise.primary)} type="muscle" onSelect={onSelect} />
      </Section>
      {exercise.secondary.length > 0 && (
        <Section title="Assisting muscles">
          <Chips items={list(exercise.secondary)} type="muscle" onSelect={onSelect} />
        </Section>
      )}
      <div className="flex gap-4 text-xs text-zinc-400">
        <span className="flex items-center gap-1.5">
          <i className="size-2.5 rounded-full bg-[#ff6a1f]" /> Primary
        </span>
        <span className="flex items-center gap-1.5">
          <i className="size-2.5 rounded-full bg-[#f5c542]" /> Assisting
        </span>
      </div>
    </>
  )
}

/** The selection as one row of chips: tap a name to read it, × to remove it. */
function SelectedChips({ selection, onFocus, onToggle }) {
  return (
    <div role="group" aria-label="Selected" className="flex shrink-0 gap-1.5 overflow-x-auto px-4 pb-3 md:flex-wrap">
      {selection.ids.map((id) => {
        const reading = id === selection.focus
        const { name } = itemById[id]
        return (
          <span
            key={id}
            className={`flex shrink-0 items-center rounded-full border text-xs ${
              reading ? 'border-orange-400/60 bg-orange-500/15' : 'border-sky-400/40 bg-sky-500/10'
            }`}
          >
            <button onClick={() => onFocus(id)} aria-pressed={reading} className="flex items-center gap-1.5 py-1 pl-2.5">
              <i className={`size-2 rounded-full ${reading ? 'bg-[#ff6a1f]' : 'bg-[#3b9eff]'}`} />
              {name}
            </button>
            <button onClick={() => onToggle(id)} aria-label={`Remove ${name}`} className="px-2 py-1 text-zinc-400 hover:text-white">
              ×
            </button>
          </span>
        )
      })}
    </div>
  )
}

const action = 'rounded-md border border-white/10 px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-white/5'

export default function DetailPanel({ selection, isolated, onSelect, onToggle, onFocus, onHide, onFit, onClose }) {
  const { type, focus, ids } = selection
  const item = (type === 'muscle' ? itemById : exerciseById)[focus]

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-start gap-3 p-4 pb-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-orange-400">{type === 'exercise' ? 'Exercise' : item.bone ? 'Bone' : item.group}</p>
          <h2 className="text-xl font-semibold text-white">{item.name}</h2>
          {item.latin && <p className="text-sm italic text-zinc-400">{item.latin}</p>}
        </div>
        <button
          onClick={onClose}
          aria-label="Clear selection"
          className="-m-1 p-2 text-2xl leading-none text-zinc-500 hover:text-white"
        >
          ×
        </button>
      </header>
      {ids.length > 1 && <SelectedChips selection={selection} onFocus={onFocus} onToggle={onToggle} />}
      <div className="flex shrink-0 gap-2 px-4 pb-3">
        <button onClick={onHide} aria-pressed={isolated} className={`${action} ${isolated ? 'bg-white/10' : ''}`}>
          {isolated ? 'Show other muscles' : 'Hide other muscles'}
        </button>
        <button onClick={onFit} className={action}>
          Fit selected
        </button>
      </div>
      {/* Keyed, so reading a different item starts at the top. */}
      <div key={`${type}/${focus}`} className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pb-5">
        {type === 'exercise' ? (
          <ExerciseInfo exercise={item} onSelect={onSelect} />
        ) : item.bone ? (
          <p className="text-sm leading-relaxed text-zinc-300">Both sides are selected together.</p>
        ) : (
          <MuscleInfo muscle={item} selected={ids} onSelect={onSelect} onToggle={onToggle} />
        )}
        <p className="text-[11px] text-zinc-600">For learning only, not medical advice.</p>
      </div>
    </div>
  )
}
