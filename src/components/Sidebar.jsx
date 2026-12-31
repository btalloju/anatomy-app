import { useEffect, useRef, useState } from 'react'
import { MUSCLES, GROUPS, EXERCISES, muscleById, exerciseById } from '../data'

const matches = (query, ...text) => text.join(' ').toLowerCase().includes(query)

const muscleMatches = (q, m) => !q || matches(q, m.name, m.latin, m.group)
const exerciseMatches = (q, e) => !q || matches(q, e.name, ...e.primary.map((id) => muscleById[id].name))

export default function Sidebar({ tab, onTab, selection, onSelect, onClose, searchRef, open }) {
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(selection)
  const listRef = useRef(null)
  const q = query.trim().toLowerCase()

  const muscles = MUSCLES.filter((m) => muscleMatches(q, m))
  const exercises = EXERCISES.filter((e) => exerciseMatches(q, e))

  // A selection made elsewhere must not stay hidden behind an old search.
  if (shown !== selection) {
    setShown(selection)
    const visible =
      !selection ||
      (selection.type === 'muscle'
        ? muscleMatches(q, muscleById[selection.id])
        : exerciseMatches(q, exerciseById[selection.id]))
    if (!visible) setQuery('')
  }

  useEffect(() => {
    listRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
    // `open`: a closed mobile drawer is display:none and cannot scroll.
  }, [selection, tab, open])

  const row = (type, item, hint) => {
    const active = selection?.type === type && selection.id === item.id
    return (
      <li key={item.id}>
        <button
          onClick={() => onSelect(type, item.id)}
          aria-pressed={active}
          className={`w-full rounded-lg px-3 py-1.5 text-left text-sm transition-colors ${
            active ? 'bg-orange-500/15 text-orange-300' : 'text-zinc-300 hover:bg-white/5'
          }`}
        >
          {item.name}
          {hint && <span className="block truncate text-xs text-zinc-500">{hint}</span>}
        </button>
      </li>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-3 p-3">
        <div className="flex items-center gap-2">
          <div className="grid flex-1 grid-cols-2 gap-1 rounded-lg bg-white/5 p-1">
            {['muscles', 'exercises'].map((t) => (
              <button
                key={t}
                onClick={() => onTab(t)}
                aria-pressed={tab === t}
                className={`rounded-md py-1.5 text-sm capitalize ${
                  tab === t ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <button
            onClick={onClose}
            aria-label="Close browser"
            className="p-2 text-2xl leading-none text-zinc-400 hover:text-white md:hidden"
          >
            ×
          </button>
        </div>
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${tab}…  ( / )`}
          aria-label={`Search ${tab}`}
          className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-base md:text-sm
            text-white placeholder-zinc-500 outline-none focus:border-orange-400/60"
        />
      </div>

      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {tab === 'muscles' ? (
          GROUPS.map((group) => {
            const inGroup = muscles.filter((m) => m.group === group)
            if (!inGroup.length) return null
            return (
              <section key={group} className="mb-3">
                <h2 className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  {group}
                </h2>
                <ul>{inGroup.map((m) => row('muscle', m))}</ul>
              </section>
            )
          })
        ) : (
          <ul>
            {exercises.map((e) =>
              row('exercise', e, e.primary.map((id) => muscleById[id].name).join(', ')),
            )}
          </ul>
        )}
        {!(tab === 'muscles' ? muscles : exercises).length && (
          <p className="py-8 text-center text-sm text-zinc-500">No matches</p>
        )}
      </div>

      <p className="border-t border-white/10 px-3 py-2 text-[11px] leading-relaxed text-zinc-500">
        3D model:{' '}
        <a className="underline" href="https://github.com/Charleeh/ecorche" target="_blank" rel="noreferrer">
          Écorché
        </a>
        ,{' '}
        <a className="underline" href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">
          CC BY-SA 4.0
        </a>
        . Based on BodyParts3D © DBCLS (CC BY 4.0) and Z-Anatomy by Gauthier Kervyn (CC
        BY-SA 4.0).{' '}
        <a className="underline" href="/models/ATTRIBUTION.md" target="_blank" rel="noreferrer">
          Details
        </a>
      </p>
    </div>
  )
}
