import { muscleById, exerciseById, exercisesFor } from '../data'

function Section({ title, children }) {
  return (
    <section>
      <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{title}</h3>
      {children}
    </section>
  )
}

function Chips({ items, type, onSelect }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <button
          key={item.id}
          onClick={() => onSelect(type, item.id)}
          className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-zinc-200
            hover:border-orange-400/50 hover:text-orange-200"
        >
          {item.name}
        </button>
      ))}
    </div>
  )
}

function MuscleInfo({ muscle, onSelect }) {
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
      {muscle.antagonists.length > 0 && (
        <Section title="Opposing muscles">
          <Chips items={muscle.antagonists.map((id) => muscleById[id])} type="muscle" onSelect={onSelect} />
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

export default function DetailPanel({ selection, onSelect, onClose }) {
  const isMuscle = selection.type === 'muscle'
  const item = (isMuscle ? muscleById : exerciseById)[selection.id]

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-start gap-3 p-4 pb-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-orange-400">{isMuscle ? item.group : 'Exercise'}</p>
          <h2 className="text-xl font-semibold text-white">{item.name}</h2>
          {isMuscle && <p className="text-sm italic text-zinc-400">{item.latin}</p>}
        </div>
        <button
          onClick={onClose}
          aria-label="Close details"
          className="-m-1 p-2 text-2xl leading-none text-zinc-500 hover:text-white"
        >
          ×
        </button>
      </header>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pb-5">
        {isMuscle ? (
          <MuscleInfo muscle={item} onSelect={onSelect} />
        ) : (
          <ExerciseInfo exercise={item} onSelect={onSelect} />
        )}
        <p className="text-[11px] text-zinc-600">For learning only, not medical advice.</p>
      </div>
    </div>
  )
}
