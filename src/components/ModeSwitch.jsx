const MODES = [
  ['explore', 'Explore', '#'],
  ['recovery', 'Recovery', '#recovery'],
]

/** Links between the two views. The address is all that says which one is open. */
export default function ModeSwitch({ mode }) {
  return (
    <nav aria-label="Mode" className="flex rounded-lg bg-zinc-900/90 p-1 ring-1 ring-white/10">
      {MODES.map(([id, text, href]) => (
        <a
          key={id}
          href={href}
          aria-current={mode === id ? 'page' : undefined}
          className={`rounded-md px-2.5 py-1 text-xs ${
            mode === id ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          {text}
        </a>
      ))}
    </nav>
  )
}
