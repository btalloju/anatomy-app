import { useState } from 'react'
import { parsePaste } from '../workouts/draft'
import { button, field, heading, strongButton } from './ui'

/** A box for an assistant's reply. What is read from it goes to review, not to the app. */
export default function PasteJson({ onDraft, onCancel }) {
  const [text, setText] = useState('')
  const [message, setMessage] = useState(null)

  const review = () => {
    const read = parsePaste(text)
    if (read.ok) onDraft(read.draft)
    else setMessage(read.message)
  }

  return (
    <section aria-label="Paste JSON" className="p-3">
      <h2 className={heading}>Paste JSON</h2>
      <p className="mb-2 text-xs text-zinc-400">
        Paste the assistant's reply. Nothing is saved until you have checked it.
      </p>
      <textarea
        aria-label="Assistant's reply"
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setMessage(null)
        }}
        rows={6}
        autoFocus
        spellCheck={false}
        className={`${field} font-mono text-xs!`}
      />
      {message && (
        <p role="alert" className="mt-2 border-l-2 border-zinc-300 pl-2 text-xs text-zinc-100">
          {message}
        </p>
      )}
      <div className="mt-2 flex gap-2">
        <button type="button" disabled={!text.trim()} onClick={review} className={strongButton}>
          Review
        </button>
        <button type="button" onClick={onCancel} className={button}>
          Cancel
        </button>
      </div>
    </section>
  )
}
