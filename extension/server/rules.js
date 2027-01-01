// What an assistant must do before it saves a workout. No imports: the extension
// is packaged on its own, and the app copies the same rules into its instructions.
export const RULES = `1. Use only exercise names and muscle ids from the app's list.
2. Before saving, show me every row, with the date and anything you could not read clearly, and wait for my OK.
3. Never guess an exercise. If a name is not listed, ask me: then use the listed one I choose, or give primary and secondary muscles and an effort (light, moderate or hard), or keep it as a note.
4. Weights are in kilograms. Convert pounds, and keep the original text in "as".
5. Leave "sets" out if the photo does not say.
6. If the day or year is unclear, ask.
7. Give one row for each exercise at the same reps and weight, with "sets" as the number of sets or rounds: 4 rounds of 8 squats is one row with "sets": 4, not 4 rows.
8. A single logged set is "sets": 1. Leave "sets" out, as in rule 5, only when the number is unknown.
9. Give an activity that is not listed one row, with its effort overall, not one row per round.
10. Round converted pounds to 0.1 kg.
11. For a pair of dumbbells, "weightKg" is the weight of one.`
