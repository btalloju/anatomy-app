// What an assistant must do before it saves a workout. No imports: the extension
// is packaged on its own, and the app copies the same rules into its instructions.
export const RULES = `1. Use only exercise names and muscle ids from the app's list.
2. Before saving, show me every row, with the date and anything you could not read clearly, and wait for my OK.
3. Never guess an exercise. If a name is not listed, ask me: then use the listed one I choose, or give primary and secondary muscles and an effort (light, moderate or hard), or keep it as a note.
4. Weights are in kilograms. Convert pounds, and keep the original text in "as".
5. Leave "sets" out if the photo does not say.
6. If the day or year is unclear, ask.`
