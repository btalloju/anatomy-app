// What "Copy instructions" puts on the clipboard: everything an assistant that
// cannot reach the app needs to turn a photo into JSON for Paste JSON.
import { EXERCISES, MUSCLES } from '../data/index.js'
import { RULES } from '../../extension/server/rules.js'
import { ALIASES } from './names.js'

const EXAMPLE = {
  performedAt: '2026-01-31',
  exercises: [
    { name: 'Squat', sets: 4, reps: 8, weightKg: 80 },
    { name: 'Romanian Deadlift', sets: 3, as: 'RDLs x3' },
    {
      name: 'Climbing',
      effort: 'moderate',
      primary: ['lats', 'forearm-flexors'],
      secondary: ['biceps'],
    },
    { name: 'Stretching', note: true },
  ],
}

function exerciseLine({ name }) {
  const aliases = Object.keys(ALIASES).filter((alias) => ALIASES[alias] === name)
  return aliases.length ? `- ${name} (also: ${aliases.join(', ')})` : `- ${name}`
}

export function copyInstructions() {
  return `I will send you a photo of a workout: a screenshot, a handwritten log or a whiteboard. Turn it into JSON that I can paste into my workout app.

Rules:
${RULES}

After my OK, reply with the JSON in one code block. I paste it into "Paste JSON" in the app.

Format:
- "exercises" is a list of 1 to 100 rows. Each row needs a "name".
- A row with a listed name may also have "sets" (1 to 30), "reps" (1 to 1000), "weightKg" (0 to 1000) and "as" (the text as written in the photo).
- An activity that is not listed also needs "primary" (a list of muscle ids) and "effort" ("light", "moderate" or "hard"), and may have "secondary" muscle ids.
- A note, which counts for nothing, is a "name" with "note": true, and no sets, reps or weight.
- "performedAt" is the day of the workout as "2026-01-31". Add a time only if the photo shows one, as "2026-01-31T18:30", with no offset and no "Z": the app reads it as my local time. It cannot be in the future. Leave it out only if the workout is from today and has no time.
- Do not add any other fields.

Example (use the real date, not this one):
${JSON.stringify(EXAMPLE, null, 2)}

Exercise names:
${EXERCISES.map(exerciseLine).join('\n')}

Muscle ids:
${MUSCLES.map(({ id, name }) => `- ${id} (${name})`).join('\n')}
`
}
