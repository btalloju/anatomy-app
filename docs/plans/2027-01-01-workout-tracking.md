# Workout Tracking and Recovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Log workouts through an API in the locally running app (from Claude Desktop, Claude Code, pasted JSON or a form) and show on the 3D body which muscles are still recovering.

**Architecture:** Pure, dependency-free modules in `src/workouts/` hold the rules and are shared by the server, the browser and the tests. A Vite dev-server plugin in `server/` stores workouts in one JSON file and serves `/api`. A small Claude Desktop extension in `extension/` only calls that API.

**Tech Stack:** Node 26, Vite 7, React 19, React Three Fiber, `node:test`. Extension only: `@modelcontextprotocol/server`, `zod`, `@anthropic-ai/mcpb`.

**Spec:** [docs/specs/2027-01-01-workout-tracking-design.md](../specs/2027-01-01-workout-tracking-design.md)

## Global Constraints

- No new dependencies for the app or API. The extension has its own `package.json`.
- The built site is a demo: it makes no `/api` request. Choose with `import.meta.env.DEV`.
- Data file: `~/.anatomy-app/workouts.json`, overridden by `ANATOMY_DATA_FILE`. **Every dev or test run while building sets the override**, never the real file:
  `ANATOMY_DATA_FILE="$TMPDIR/anatomy-dev.json" npm run dev -- --port 5180`
- The server binds `127.0.0.1`, port `5173`, `strictPort: true`.
- Band colours: none `#d6d6da`, light `#ea8c98` (up to 24 h), moderate `#c03247` (up to 48 h), heavy `#74101f` (over 48 h). The Recovery view shows no orange, yellow or blue.
- UI copy never says "sore".
- The repo is public. Extension author is `btalloju`. No real name, email or home-folder paths in code, docs or fixtures.
- All work is on branch `workout-tracking`. **Do not merge or push to `main`**: that deploys the public site and needs the user's go-ahead.

## Review Focus

1. An assistant sends `weight` or `weightLb` → rejected naming the field, never silently dropped (Task 3).
2. Pasted reply wraps the JSON in code fences or adds a sentence → still read (Task 9).
3. `100x5` misread as 100 sets → rejected (Task 3).
4. App closed, or something else on its port → the extension says so and saves nothing (Task 6).
5. Data file hand-edited, unreadable, or naming an exercise that no longer exists → app still renders; file never overwritten (Tasks 2 and 4).

## Shared shapes

```js
// Stored. Exactly one of exercise / custom / note per row.
Row = { exercise: 'squat', sets: 4, assumed: false, reps?, weightKg?, as? }
    | { custom: 'Climbing', primary: ['lats'], secondary: ['biceps'], effort: 'moderate', sets?, reps?, weightKg?, as? }
    | { note: 'Stretching', as? }
Workout = { id, performedAt /* ISO UTC */, source: 'assistant' | 'paste' | 'form', rows: Row[] }
// File: { version: 1, workouts: Workout[] }
// Payload (API and Paste JSON): see the spec's example.
```

---

### Task 1: Gate — bare extension reaches the local app

**Files:**
- Create: `server/vite-plugin.js`, `extension/package.json`, `extension/manifest.json`, `extension/server/index.js`
- Modify: `vite.config.js`, `.gitignore` (add `*.mcpb`)

**Interfaces:**
- Produces: `workoutApi()` Vite plugin (`apply: 'serve'`); `GET /api/ping` → `{"app":"anatomy-app"}`.

- [ ] **Step 1: Branch and commit the documents**

```bash
git switch -c workout-tracking
git add docs/specs docs/plans
git commit -m "Add the workout tracking spec and plan"
```

- [ ] **Step 2: Add `workoutApi()` with `/api/ping`**, register it in `vite.config.js` and set `server: { host: '127.0.0.1', port: 5173, strictPort: true }`.
- [ ] **Step 3: Check it.** With the dev command from Global Constraints, `curl -s http://127.0.0.1:5180/api/ping` prints `{"app":"anatomy-app"}`. A second copy on 5180 exits with "Port 5180 is already in use".
- [ ] **Step 4: Confirm the packages.** Run `npm view @modelcontextprotocol/server version`, `npm view zod version`, `npm view @anthropic-ai/mcpb version`. Read the installed server package's README before writing code; these names were read from docs, not installed.
- [ ] **Step 5: Write the extension** (`extension/package.json` needs `"type": "module"`) with one tool, `check_connection`, which fetches `/api/ping` and replies "Connected to the anatomy app" or why not. Log to stderr only.

```json
{
  "manifest_version": "0.3",
  "name": "anatomy-app",
  "version": "0.1.0",
  "description": "Log workouts to the anatomy app running on this computer",
  "author": { "name": "btalloju" },
  "server": {
    "type": "node",
    "entry_point": "server/index.js",
    "mcp_config": {
      "command": "node",
      "args": ["${__dirname}/server/index.js"],
      "env": { "ANATOMY_APP_URL": "${user_config.app_url}" }
    }
  },
  "user_config": {
    "app_url": { "type": "string", "title": "App address", "description": "Where the anatomy app runs", "default": "http://127.0.0.1:5173" }
  }
}
```

- [ ] **Step 6: Pack and inspect**

```bash
cd extension && npm install && npx @anthropic-ai/mcpb pack . ../anatomy-app.mcpb
```

Then `unzip -l ../anatomy-app.mcpb | grep node_modules/@modelcontextprotocol` must list files.

- [ ] **Step 7: User step.** Ask them to install `anatomy-app.mcpb` (Claude Desktop → Settings → Extensions → Advanced settings → Install Extension), start the app with a scratch data file on port 5173, and ask a chat to check the connection.
- [ ] **Step 8: Gate.** "Connected" → commit (`Add a bare Claude Desktop extension and check it reaches the app`). Anything else that a code fix cannot solve → **stop and ask the user**, as the spec requires.

---

### Task 2: Recovery model

**Files:**
- Create: `src/workouts/recovery.js`, `src/workouts/bands.js`
- Modify: `package.json` (`check` runs `node scripts/check-data.mjs && node --test scripts/*.test.mjs`)
- Test: `scripts/recovery.test.mjs`

**Interfaces:**
- Consumes: `exerciseById` from `src/data/index.js`.
- Produces:
  - `BANDS = { none, light, moderate, heavy }`, each `{ color, label }`
  - `doseOf(row) → { [muscleId]: number }`
  - `recovery(workouts, now: Date) → { [muscleId]: { load, hoursLeft, readyAt: Date, band: 'light'|'moderate'|'heavy'|null } }`
  - `contributions(workouts, muscleId, now) → [{ workoutId, performedAt, label, sets, effort, role: 'main'|'assisting', assumed }]`, last 96 h, newest first

- [ ] **Step 1: Write the failing tests**

```js
const H = 3600e3, T = new Date('2027-01-10T12:00:00Z')
const ex = (exercise, sets) => ({ exercise, sets, assumed: false })
const w = (hoursAgo, ...rows) => ({ id: `w${hoursAgo}`, performedAt: new Date(T - hoursAgo * H).toISOString(), source: 'form', rows })
const hours = (ws, id, at = T) => Math.round(recovery(ws, at)[id]?.hoursLeft ?? 0)

// Worked example A
const legs = [w(0, ex('squat', 4), ex('romanian-deadlift', 3), ex('leg-curl', 3))]
// at T, T+24h, T+48h:
// glutes 67,43,19 · hamstrings 62,38,14 · quads 48,24,0 · erectors 43,19,0
// adductors 24,0,0 · abs 24,0,0 · calves, sartorius, forearm-flexors 14,0,0
// B: [w(24, ex('bench-press',4)), w(0, ex('push-up',3))] → chest 56, triceps 48, front-delt 32, serratus 14, abs 14
// C: [w(0, {exercise:'squat', sets:3, assumed:true})] → quads 38, glutes 38, adductors 14, erectors 14, abs 14
// D: [w(0, ex('bench-press',10))] → chest 72, front-delt 56, triceps 56
```

Also assert:
- `[w(0, ex('squat',4))]` deep-equals `[w(0, ex('squat',2), ex('squat',2))]` (criterion 13).
- `[w(72, ex('bench-press',30))]` gives no muscle a band (criterion 14).
- Bands: 2 sets → `light`, 4 → `moderate`, 5 → `heavy`, 1 → `null`.
- Custom `hard` row: main `load` 8, assisting 4; its `sets` do not change the dose.
- A note row, and an unknown exercise id, count nothing and do not throw.

- [ ] **Step 2: Run** `node --test scripts/recovery.test.mjs`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement.** Per muscle, walk workouts oldest first: `load = min(8, load * 2^(-Δh/24) + dose)`, then decay to `now`. `hoursLeft = load > 1 ? 24 * log2(load) : 0`. A workout up to 5 minutes after `now` counts as now.
- [ ] **Step 4: Run** `npm run check`. Expected: PASS.
- [ ] **Step 5: Commit** `Add the recovery model`.

---

### Task 3: Names and validation

**Files:**
- Create: `src/workouts/names.js`, `src/workouts/validate.js`
- Test: `scripts/validate.test.mjs`

**Interfaces:**
- Produces:
  - `ALIASES: { [alias]: exerciseName }`: Bench → Bench Press; RDL → Romanian Deadlift; OHP → Overhead Press; Back Squat → Squat; Incline Bench, Incline Bench Press → Incline Press; Barbell Row → Bent-Over Row; Farmer Carry → Farmer's Carry; Tricep Pushdown → Triceps Pushdown
  - `matchExercise(name) → exercise | null`, `suggestExercises(name) → string[]` (at most 3, by shared words, plus the special case `Chin-Up` → `Pull-Up`)
  - `validateWorkout(payload, { now }) → { ok: true, workout: { performedAt, source, rows }, allowDuplicate, assumed: string[] } | { ok: false, errors: [{ row: number|null, message, suggestions? }] }`
  - `findDuplicate(workouts, workout) → Workout | null`

- [ ] **Step 1: Write the failing tests**

```js
// names (match = matchExercise(text)?.name ?? null; ok and fails wrap validateWorkout)
match('push ups') === 'Push-Up'
match('squats') === 'Squat'; match('PUSHUPS') === 'Push-Up'; match('Bench Presses') === 'Bench Press'
match('Bench Press (Barbell)') === 'Bench Press'; match("Farmers Carries") === "Farmer's Carry"
match('Front Squat') === null; match('Squat (Front)') === null; match('Crunches') === null
suggestExercises('Front Squat').includes('Squat')

// validation, with now = new Date(2027, 0, 10, 12)  (local)
ok([{ name: 'Squat' }])            // sets 3, assumed true, assumed: ['Squat']
fails([{ name: 'Front Squat', sets: 3 }, { name: 'Squat' }])   // row 0, suggests Squat, no workout returned
fails([{ name: 'Running' }])
ok([{ name: 'Running', effort: 'Moderate', primary: ['quads'] }])   // no sets, not assumed
ok([{ name: 'Stretching', note: true }])                            // no sets
fails([{ name: 'Squat', weight: 80 }])      // message names "weight"
fails([{ name: 'Squat', weightLb: 180 }])
fails([{ name: 'Squat', sets: 100 }])
fails([{ name: 'Squat', effort: 'hard', primary: ['quads'] }])     // listed exercise takes neither
fails([{ name: 'X', effort: 'hard', primary: ['nope'] }])
// both roles → kept as main only
ok([{ name: 'X', effort: 'hard', primary: ['lats'], secondary: ['lats','biceps'] }]) // secondary ['biceps']

// dates
performedAt undefined            → now
'2027-01-10' (today, before 18:00) → now
'2027-01-09'                     → new Date(2027, 0, 9, 18)
'2027-01-11', '2027-02-30', '2027-01-09T10:00' (no offset), now + 1 h → errors

// duplicates: same local day and same rows in any order, `as` and `assumed` ignored
findDuplicate([saved], sameRowsReordered) === saved
findDuplicate([saved], differentWeight) === null
findDuplicate([saved], sameRowsNextDay) === null
findDuplicate([saved], saved) === saved
```

- [ ] **Step 2: Run** `node --test scripts/validate.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Normalise both sides: lowercase; drop one trailing `(barbell|dumbbell|machine|cable|smith machine|band|bodyweight|kettlebell)`; singularise the last word (`ies`→`y`, `ches|sses`→ drop `es`, else drop a final `s` unless `ss`); remove spaces, hyphens, apostrophes.
  - Allowed payload keys: `performedAt, exercises, allowDuplicate, source`; row keys: `name, sets, reps, weightKg, as, effort, primary, secondary, note`. Anything else is an error.
  - Limits: 1–100 rows; `sets` integer 1–30; `reps` integer 1–1000; `weightKg` 0–1000.
  - Date-only values are built from local parts, never `new Date('YYYY-MM-DD')`. `source` defaults to `assistant`. Future tolerance 5 minutes.
  - Duplicate identity per row: exercise id, or for custom rows the muscles and effort, or the note text; then sets, reps, weightKg. Sets of listed-exercise rows with the same id, reps and weightKg are added up first.
- [ ] **Step 4: Add a test freezing the 50 exercise ids** (copy the current list into the test), so a rename cannot orphan history.
- [ ] **Step 5: Run** `npm run check`. Expected: PASS.
- [ ] **Step 6: Commit** `Add exercise matching and workout validation`.

---

### Task 4: Storage

**Files:**
- Create: `server/store.js`
- Test: `scripts/store.test.mjs`

**Interfaces:**
- Produces: `dataPath(env) → string`; `createStore(path) → { list(): Promise<Workout[]>, update(fn: (workouts) => ({ workouts, result })): Promise<result> }`; `class StoreUnreadableError extends Error`.

- [ ] **Step 1: Write the failing tests** (in a `mkdtemp` folder)
  - No file: `list()` is `[]`; the first `update` creates folder and file with `version: 1`.
  - 20 concurrent `update` calls each appending one workout leave 20.
  - A change made to the file by someone else is kept by the next `update`.
  - For each of `not json`, `{"version":2,"workouts":[]}` and `{"version":1}`: `list` and `update` reject with `StoreUnreadableError` and the file is byte-for-byte unchanged.
  - `dataPath({ ANATOMY_DATA_FILE: '/x' }) === '/x'`; `dataPath({})` ends with `.anatomy-app/workouts.json`.
- [ ] **Step 2: Run** `node --test scripts/store.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.** Queue updates on one promise chain; re-read inside each; write `<path>.<pid>.tmp`, then rename.
- [ ] **Step 4: Run** `npm run check`. Expected: PASS.
- [ ] **Step 5: Commit** `Store workouts in a file outside the repo`.

---

### Task 5: API

**Files:**
- Create: `server/api.js`
- Modify: `server/vite-plugin.js` (mount at `/api`)
- Test: `scripts/api.test.mjs`

**Interfaces:**
- Consumes: Tasks 3 and 4.
- Produces: `createApiHandler(store, { now = () => new Date() } = {}) → (req, res)`.

| Request | Success |
| --- | --- |
| `GET /ping` | `{ app: 'anatomy-app' }` |
| `GET /catalogue` | `{ exercises: [{ name, aliases, primary, secondary }], muscles: [{ id, name }] }` |
| `GET /workouts` | `{ workouts }` |
| `POST /workouts` | `201 { workout, duplicate: false, assumed }`, or `200 { workout, duplicate: true, assumed: [] }` |
| `PUT /workouts/:id` | `200 { workout, assumed }`, no duplicate check |
| `DELETE /workouts/:id` | `204` |

Errors: `403` refused, `415` write without `application/json`, `413` over 64 KB, `400` bad JSON, `422 { errors }`, `404`, `409 { error }` for an unreadable file.

- [ ] **Step 1: Write the failing tests** against an `http.createServer` on port 0 with a temporary store
  - POST the spec's example payload (with a past `performedAt`) → 201; GET lists it.
  - POST it again → 200 `duplicate: true`, one stored; with `allowDuplicate: true` → two. Same for a payload without `performedAt`.
  - `Origin: http://evil.example` → 403, and `Origin: http://127.0.0.1:1` → 403; no `Origin` → allowed; `Origin` equal to `Host` → allowed, for both `localhost` and `127.0.0.1`.
  - `Host: evil.example` (use `http.request`) → 403.
  - A fake request with `remoteAddress: '192.168.1.5'` → 403.
  - `content-type: text/plain` → 415; nothing stored.
  - Unknown exercise → 422 with suggestions; nothing stored.
  - Unreadable file → 409; file unchanged.
- [ ] **Step 2: Run** `node --test scripts/api.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.** Guard order: loopback address; `Host` name is `localhost` or `127.0.0.1`; `Origin`, if present, is `http://` + the `Host` header; content type for POST, PUT and DELETE. Ids from `crypto.randomUUID()`.
- [ ] **Step 4: Run** `npm run check` and `npm run build`. Expected: both PASS.
- [ ] **Step 5: Commit** `Add the local workout API`.

---

### Task 6: Full extension

**Files:**
- Create: `extension/server/tools.js`, `extension/server/rules.js`
- Modify: `extension/server/index.js`, `extension/manifest.json` (version `1.0.0`, `tools` list)
- Test: `scripts/extension.test.mjs`

**Interfaces:**
- Produces: `RULES: string` (also used by Task 9); `getNames(ctx)`, `listWorkouts(ctx)`, `addWorkout(payload, ctx)` → `{ isError, text }`, with `ctx = { baseUrl, fetch }`. Tools registered as `get_exercise_names`, `list_workouts`, `add_workout`.

`RULES`, verbatim:

```
1. Use only exercise names and muscle ids from the app's list.
2. Before saving, show me every row, with the date and anything you could not read clearly, and wait for my OK.
3. Never guess an exercise. If a name is not listed, ask me: then use the listed one I choose, or give primary and secondary muscles and an effort (light, moderate or hard), or keep it as a note.
4. Weights are in kilograms. Convert pounds, and keep the original text in "as".
5. Leave "sets" out if the photo does not say.
6. If the day or year is unclear, ask.
```

- [ ] **Step 1: Write the failing tests** (`tools.js` imports no package; pass a fake `fetch`)
  - `fetch` throws → `isError`, text is "The anatomy app is not running. Start it with `npm run dev` in the project folder, then try again. Nothing was saved." (criterion 22)
  - Non-JSON reply, or a ping without `app: 'anatomy-app'` → `isError`, "Something else is answering at <url>. Nothing was saved."; nothing is POSTed.
  - 422 → `isError`, text contains the row, the suggestions and "Ask the user which they meant." (criterion 23)
  - 201 → text lists saved rows and names the assumed ones; duplicate → "Already saved, nothing added".
- [ ] **Step 2: Run** `node --test scripts/extension.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.** Ping before every add. `add_workout`'s description is `RULES` plus "Call get_exercise_names first. After saving, report what was saved, including assumed sets." Declare every payload key in the zod schema, and use loose objects so an unknown key reaches the API and is rejected there.
- [ ] **Step 4: Run** `npm run check`, then repeat Task 1 Step 6. Expected: PASS and files listed.
- [ ] **Step 5: Commit** `Log workouts from Claude Desktop`.

---

### Task 7: Recovery colours on the body

**Files:**
- Create: `src/workouts/look.js`
- Modify: `src/components/Anatomy.jsx`, `src/components/Viewer.jsx`
- Test: `scripts/look.test.mjs`

**Interfaces:**
- Produces:
  - `recoveryLook({ id, bone, deep }, { bands, selected, layer }) → { material: 'none'|'light'|'moderate'|'heavy'|'ghost'|'bone', visible, pickable, silent }`, `bands = { [muscleId]: band }`
  - `Viewer` and `Anatomy` props `bands?`, `selected?`; `Viewer` prop `onNeedAllLayers?()`

- [ ] **Step 1: Write the failing tests**
  - No selection: a muscle in `bands` gets its band, others `none`; bones get `bone`, `pickable: true, silent: true`, so a click or hover stops at them and does nothing instead of reaching a muscle behind.
  - Selected buried muscle: it keeps its band; every other muscle is `ghost` and not pickable (criterion 16).
  - After 3 sets of `cable-crunch`: selecting `abs` gives `abs` → `moderate`, `obliques` → `ghost` (criterion 18).
  - Layer `skeleton` hides muscles; `deep` hides non-deep ones.
- [ ] **Step 2: Run** `node --test scripts/look.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.** In `Anatomy.jsx`, when `bands` is undefined the existing path is unchanged; otherwise map `recoveryLook` to materials: flat `BANDS` colours without `vertexColors`, existing `ghost`, new bone `#55555e`. No hover material in this mode. `Viewer` calls `onNeedAllLayers` when the current layer draws no mesh of `selected`. In this mode the hover label is the muscle name and band in words, such as "Hamstrings: Moderate" (muscle name from `muscleById`, band label from `BANDS`), not the mesh name.
- [ ] **Step 4: Run** `npm run check` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `Colour the body by recovery state`.

---

### Task 8: Recovery screen

**Files:**
- Create: `src/Root.jsx`, `src/components/ModeSwitch.jsx`, `src/components/Segmented.jsx` (moved out of `App.jsx`), `src/recovery/RecoveryScreen.jsx`, `src/recovery/Panel.jsx`, `src/recovery/useWorkouts.js`, `src/recovery/api.js`, `src/workouts/describe.js`
- Modify: `src/main.jsx` (render `Root`), `src/App.jsx` (use `Segmented`, add `ModeSwitch` top right)
- Test: `scripts/describe.test.mjs`

**Interfaces:**
- Produces:
  - `recoveringList(state) → [{ id, name, band, hoursLeft, readyAt, buried }]`, longest first
  - `readyPhrase(readyAt, now) → 'ready around this|tomorrow|<Weekday> morning|afternoon|evening'` (before 12, before 17, otherwise)
  - `underneathNote(list) → null | '1 recovering muscle is underneath' | 'N recovering muscles are underneath'`
  - `useWorkouts() → { workouts, now, error, readOnly, add(payload), replace(id, payload), remove(id) }`

- [ ] **Step 1: Write the failing tests** for the three `describe.js` functions, including: Cable Crunch 3 sets gives the list `abs` (38 h, buried), `obliques` (14 h), and the note "1 recovering muscle is underneath".
- [ ] **Step 2: Run** `node --test scripts/describe.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement the functions; rerun.** Expected: PASS.
- [ ] **Step 4: Build the screen.**
  - `Root` shows `RecoveryScreen` when the hash is exactly `#recovery`, else `App`; it listens to `hashchange` and `popstate`. `ModeSwitch` is two links, `#` and `#recovery`.
  - The selected muscle is local state, never in the address.
  - `useWorkouts` polls every 3 s and on becoming visible; `now` ticks every minute. A failed poll keeps the last data and shows "The app is not responding. Showing the last data loaded." A 409 shows its message.
  - Panel: list with band in words and ready phrase; explanation with time left, contributions, "assumed" and "under other muscles" tags, "logged, too light to colour" when contributions exist without a band, and "Reps and weight are not counted."
  - Legend, always visible: the four bands, "Grey does not mean safe: only that nothing logged is still counting." and "Estimate, not medical advice."
  - Empty: "Log a workout to see which muscles are still recovering." With history only: "Nothing is still recovering".
  - Clicking a muscle on the body or in the list selects it and frames it; clicking the background deselects.
  - Same layer and view controls as Explore; bottom sheet under 800 px as in `App.jsx`. No add-to-selection or hide controls.
- [ ] **Step 5: Check in the browser** (scratch data, POST with `curl`): the body updates within 5 s without reload; buried note opens the list; selecting Abs in the Skeleton layer switches to Muscles; stopping the server keeps the colours and shows the message; Explore looks and behaves as before.
- [ ] **Step 6: Run** `npm run check` and `npm run build`. Commit `Add the Recovery view`.

---

### Task 9: Form, Paste JSON, Copy instructions, History

**Files:**
- Create: `src/workouts/draft.js`, `src/workouts/instructions.js`, `src/recovery/ReviewForm.jsx`, `src/recovery/PasteJson.jsx`, `src/recovery/History.jsx`
- Modify: `src/recovery/RecoveryScreen.jsx`
- Test: `scripts/draft.test.mjs`

**Interfaces:**
- Consumes: `validateWorkout`, `RULES` (from `../../extension/server/rules.js`), `useWorkouts`.
- Produces: `parsePaste(text) → { ok: true, draft } | { ok: false, message }`; `toPayload(workout) → payload`; `copyInstructions() → string`. A draft is a payload.

- [ ] **Step 1: Write the failing tests**
  - `parsePaste` reads plain JSON, fenced JSON, and JSON with a sentence before and after; `hello` gives `ok: false`.
  - `toPayload` then `validateWorkout` gives back the same rows; assumed rows omit `sets`, so they stay assumed.
  - `copyInstructions()` contains `RULES`, every exercise name, alias and muscle id, and an example whose JSON passes `validateWorkout`.
- [ ] **Step 2: Run** `node --test scripts/draft.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement the functions; rerun.** Expected: PASS.
- [ ] **Step 4: Build the screens.**
  - `ReviewForm` is both the add form and the review list: exercise (the 50, custom, note), sets, reps, weight, date, optional time. It validates live, shows suggestions as buttons, and disables Save while anything is wrong.
  - **Copy instructions** button beside **Paste JSON**: copies `copyInstructions()` and shows "Copied" briefly.
  - A duplicate reply shows "Already saved for that day" with **Save anyway**. Cancel saves nothing.
  - `source` is `form` or `paste`; edits keep it. Polling never resets an open form. Esc closes it.
  - `History`: date, rows, "assumed", "Unknown exercise" for an unrecognised id, Edit, Delete (asks first).
  - Read-only hides Add, Paste, Edit and Delete.
  - The empty state gets an **Add workout** button.
- [ ] **Step 5: Check in the browser:** paste the spec's example → review → Cancel stores nothing → Save stores the same rows as `POST` (criterion 11); add, backdate, edit, delete; 375 px wide with no sideways scrolling.
- [ ] **Step 6: Run** `npm run check` and `npm run build`. Commit `Add logging, pasting and history to the app`.

---

### Task 10: Demo, documents, acceptance

**Files:**
- Create: `src/workouts/sample.js`, `docs/logging-workouts.md`
- Modify: `src/recovery/useWorkouts.js`, `README.md`, `CLAUDE.md`
- Test: `scripts/sample.test.mjs`

**Interfaces:**
- Produces: `sampleWorkouts(now) → Workout[]`.

- [ ] **Step 1: Write the failing test:** for any `now`, the sample gives at least one muscle in each band and at least one buried recovering muscle.
- [ ] **Step 2: Implement; run** `npm run check`. Expected: PASS.
- [ ] **Step 3: Use it when `!import.meta.env.DEV`:** read-only, labelled "Sample data".
- [ ] **Step 4: Documents.** `docs/logging-workouts.md`: the API table, `RULES`, "if the app is not running, start it or say so; never edit the data file; never save the photo in this repo". `CLAUDE.md`: one line pointing to it. `README.md`: replace "There is no backend" with the local API and data location; add Recovery, logging and extension install steps, including leaving Claude Desktop asking before each add.
- [ ] **Step 5: Demo check.** `npm run build && npm run preview`, open `/#recovery`: labelled samples, no `/api` request in the network log, works at 375 px (criterion 19).
- [ ] **Step 6: Greyscale check** of model and legend: four distinct shades (criterion 17).
- [ ] **Step 7: User checks** (on scratch data): a real app screenshot, handwritten log and whiteboard, **all three in Claude Code** and at least one of them also in Claude Desktop; nothing sent before their OK; that same photo logged from both counts once; Copy instructions plus a photo in ChatGPT returns JSON that Paste JSON accepts.
- [ ] **Step 8: Commit** `Add the demo data and documents`. Report which criteria passed. **Stop here**: release is a separate decision.

## Acceptance criteria map

| Criteria | Task | Needs the user |
| --- | --- | --- |
| 1, 2, 21 | 10 | Yes, real photos |
| 3 | 5, 8 | |
| 4–7 | 3, 5 | |
| 8 | 5 | |
| 9 | 4, 5, 8 | |
| 10 | 1 | |
| 11 | 9 | |
| 12–14 | 2, 8 | |
| 15, 16 | 7 | |
| 17 | 8, 10 | |
| 18 | 7, 8 | |
| 19 | 10 | |
| 20 | 9, 10 | Yes, ChatGPT |
| 22, 23 | 6 | |
| 24 | 3, 10 | Yes, one photo in both |
