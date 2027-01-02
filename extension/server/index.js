// Claude Desktop extension. It only calls the local app's API.
// stdout carries the protocol, so log to stderr only.
import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import * as z from 'zod'
import { RULES } from './rules.js'
import { addWorkout, appUrl, getNames, listWorkouts, updateWorkout } from './tools.js'

const ctx = { baseUrl: appUrl(process.env), fetch }

const text = (description) => z.string().optional().describe(description)
const number = (description) => z.number().optional().describe(description)
const muscles = (description) => z.array(z.string()).optional().describe(description)

// Loose objects, so that a field the app does not know reaches it and is refused
// there, not silently dropped here. Ranges and values are the app's to check.
const row = z.looseObject({
  name: z.string().describe('A listed exercise name or alias, or what the activity is.'),
  sets: number(
    'The number of sets or rounds, a whole number from 1 to 30: a single logged set is 1. Leave out only when the photo does not say how many.',
  ),
  reps: number('A whole number from 1 to 1000.'),
  weightKg: number('Kilograms, 0 to 1000. For a pair of dumbbells, the weight of one.'),
  as: text('The text as written in the photo.'),
  effort: text('light, moderate or hard. Only for an activity that is not listed, which needs it.'),
  primary: muscles('Main muscle ids. Only for an activity that is not listed, which needs it.'),
  secondary: muscles('Assisting muscle ids. Only for an activity that is not listed.'),
  note: z
    .boolean()
    .optional()
    .describe('true keeps the row as a note, which counts for nothing and takes only "name" and "as".'),
})

// Loose for the same reason as a row.
const change = z.looseObject({
  id: z.string().describe('The id list_workouts shows for the workout.'),
  performedAt: text(
    'The new date and time: "2026-12-30T09:30:00+01:00", with the offset list_workouts shows for that day. A date alone does not keep the old time: it means 18:00 that day, or now if it is today. Leave out to keep the time.',
  ),
  exercises: z
    .array(row)
    .optional()
    .describe(
      'The new rows, 1 to 100. They replace the whole list, so include those that stay the same. Leave out to keep the rows.',
    ),
})

const workout = z.looseObject({
  performedAt: text(
    'When it was done. Send the date alone ("2026-12-30") when no time is shown. If a time is shown, add this computer\'s own offset ("2026-12-30T18:30:00+01:00", with yours), never a copied one; if you do not know it, send the date alone. A wrong offset can put a workout on another day, where a second copy is not noticed.',
  ),
  exercises: z.array(row).describe('1 to 100 rows.'),
  allowDuplicate: z
    .boolean()
    .optional()
    .describe('true saves a copy of a workout already saved. Only if the user says it was a second session.'),
  source: text('Leave out: the app records it as from an assistant.'),
})

const reply = ({ isError, text }) => ({ content: [{ type: 'text', text }], isError })

serveStdio(() => {
  const server = new McpServer({ name: 'anatomy-app', version: '1.1.0' })
  server.registerTool(
    'get_exercise_names',
    {
      title: 'Get exercise names',
      description: "The anatomy app's exercise names and aliases, and its muscle ids.",
      annotations: { readOnlyHint: true },
    },
    async () => reply(await getNames(ctx)),
  )
  server.registerTool(
    'list_workouts',
    {
      title: 'List workouts',
      description:
        'The workouts saved in the anatomy app, with their ids. Change one with update_workout. They can only be deleted in the app.',
      annotations: { readOnlyHint: true },
    },
    async () => reply(await listWorkouts(ctx)),
  )
  server.registerTool(
    'add_workout',
    {
      title: 'Add workout',
      description: `Save one workout in the anatomy app on this computer. In these rules, "me" is the user.

${RULES}

Call get_exercise_names first. After saving, report what was saved, including assumed sets.`,
      inputSchema: workout,
      annotations: { readOnlyHint: false },
    },
    async (payload) => reply(await addWorkout(payload, ctx)),
  )
  server.registerTool(
    'update_workout',
    {
      title: 'Edit workout',
      description: `Change one saved workout: its date and time, its exercises, or both. Send only what changes. In these rules, "me" is the user.

Call list_workouts first, for the id and what is saved now. Before changing anything, show me the workout as it is and as it will be, and wait for my OK.

When sending "exercises", keep each row's written text in "as", leave "sets" out of a row shown as "(assumed)", and follow these rules:

${RULES}`,
      inputSchema: change,
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async (payload) => reply(await updateWorkout(payload, ctx)),
  )
  return server
}, { onerror: (error) => console.error('anatomy-app:', error) })
