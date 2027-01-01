// Styles and wording shared by the recovery view's panel and its forms.
// Neutral accents only: in this view a colour means a band.
export const tag = 'rounded border border-white/15 px-1.5 py-px text-[11px] font-normal text-zinc-400'
export const heading = 'mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500'
export const button =
  'rounded-md px-2.5 py-1.5 text-xs text-zinc-200 ring-1 ring-white/15 hover:bg-white/10 disabled:opacity-40 disabled:hover:bg-transparent'
export const strongButton =
  'rounded-md bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-900 hover:bg-white disabled:opacity-40'
export const field =
  'w-full min-w-0 rounded-md bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100 ring-1 ring-white/10 placeholder:text-zinc-500'
export const caption = 'mb-1 block text-xs text-zinc-400'

/** "Fri, Jan 1, 6:30 PM", or null if `performedAt` is not a date. */
export function when(performedAt) {
  const at = new Date(Date.parse(performedAt))
  if (Number.isNaN(at.getTime())) return null
  return at.toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: at.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}
