// Made-up workouts for the built site, which has no history of its own. They are
// dated back from `now`, so the body shows every band when they are loaded.
const HOUR = 3600e3

const done = (exercise, sets, reps, weightKg) => ({
  exercise,
  sets,
  assumed: false,
  reps,
  ...(weightKg !== undefined && { weightKg }),
})

/** [hours before `now`, source, rows], newest first. */
const SAMPLES = [
  [
    3,
    'assistant',
    [done('squat', 5, 5, 100), done('leg-extension', 3, 12, 45), { note: 'Stretching' }],
  ],
  [
    27,
    'form',
    [done('bench-press', 5, 5, 70), { exercise: 'push-up', sets: 3, assumed: true }],
  ],
  [
    52,
    'paste',
    [
      done('pull-up', 4, 6),
      { ...done('barbell-curl', 3, 10, 30), as: 'BB curls 3x10 @30' },
      {
        custom: 'Climbing',
        primary: ['lats', 'forearm-flexors'],
        secondary: ['biceps'],
        effort: 'moderate',
      },
    ],
  ],
]

export function sampleWorkouts(now) {
  return SAMPLES.map(([hoursAgo, source, rows], i) => ({
    id: `sample-${i + 1}`,
    performedAt: new Date(+now - hoursAgo * HOUR).toISOString(),
    source,
    rows,
  }))
}
