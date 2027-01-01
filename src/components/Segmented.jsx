export default function Segmented({ options, value, onChange, label }) {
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
