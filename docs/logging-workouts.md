# Logging a workout

For an assistant that can send requests from the computer the app runs on, such as Claude Code. An assistant that cannot reach the app uses **Copy instructions** and **Paste JSON** in the app instead.

## Rules

Word for word, as in `extension/server/rules.js`. "Me" is the person logging the workout.

1. Use only exercise names and muscle ids from the app's list.
2. Before saving, show me every row, with the date and anything you could not read clearly, and wait for my OK.
3. Never guess an exercise. If a name is not listed, ask me: then use the listed one I choose, or give primary and secondary muscles and an effort (light, moderate or hard), or keep it as a note.
4. Weights are in kilograms. Convert pounds, and keep the original text in "as".
5. Leave "sets" out if the photo does not say.
6. If the day or year is unclear, ask.
7. Give one row for each exercise at the same reps and weight, with "sets" as the number of sets or rounds: 4 rounds of 8 squats is one row with "sets": 4, not 4 rows.
8. A single logged set is "sets": 1. Leave "sets" out, as in rule 5, only when the number is unknown.
9. Give an activity that is not listed one row, with its effort overall, not one row per round.
10. Round converted pounds to 0.1 kg.
11. For a pair of dumbbells, "weightKg" is the weight of one.

Also:

- If the app is not running, start it (`npm run dev` in this folder) or say so.
- Never edit the data file. Every change goes through the API.
- Never save the photo in this repo: it is public.

## Steps

1. Check that the app is the thing answering. The reply must be `{"app":"anatomy-app"}`.

   ```sh
   curl -s http://127.0.0.1:5173/api/ping
   ```

2. Get the exercise names, their aliases and the muscle ids.

   ```sh
   curl -s http://127.0.0.1:5173/api/catalogue
   ```

3. Read the photo, show every row, and wait for an OK.
4. Send the workout, with its real date. Send the date alone, as below, when the photo shows no time. When it shows one, add it with this computer's own offset (`2026-12-30T18:30:00+01:00`, with `+01:00` replaced by yours). A wrong offset can put the workout on another day, where a second copy is not noticed.

   ```sh
   curl -s -i http://127.0.0.1:5173/api/workouts \
     -H 'Content-Type: application/json' --data-binary @- <<'EOF'
   {
     "performedAt": "2026-12-30",
     "exercises": [
       { "name": "Squat", "sets": 4, "reps": 8, "weightKg": 80 },
       { "name": "Romanian Deadlift", "sets": 3, "as": "RDLs x3" },
       { "name": "Climbing", "effort": "moderate",
         "primary": ["lats", "forearm-flexors"], "secondary": ["biceps"] },
       { "name": "Stretching", "note": true }
     ]
   }
   EOF
   ```

5. Say what was saved, including any sets that were assumed. The reply names those exercises in `assumed`. If it has `"duplicate": true`, say that nothing new was saved. Send it again with `"allowDuplicate": true` only if the user says it was a second session.

## API

It runs only under `npm run dev`, at `http://127.0.0.1:5173`.

| Call | Does | Success |
| --- | --- | --- |
| `GET /api/ping` | Says which app is answering | 200 `{ "app": "anatomy-app" }` |
| `GET /api/catalogue` | Lists exercises (`name`, `aliases`, `primary`, `secondary`) and muscles (`id`, `name`) | 200 `{ "exercises", "muscles" }` |
| `GET /api/workouts` | Lists saved workouts | 200 `{ "workouts" }` |
| `POST /api/workouts` | Adds one workout | 201 `{ "workout", "duplicate": false, "assumed" }`, or 200 with `"duplicate": true` and the one already saved |
| `PUT /api/workouts/:id` | Replaces one workout | 200 `{ "workout", "assumed" }` |
| `PATCH /api/workouts/:id` | Changes a workout's time, exercises or both | 200 `{ "workout", "before", "assumed" }` |
| `DELETE /api/workouts/:id` | Deletes one workout | 204, no body |

`POST`, `PUT`, `PATCH` and `DELETE` all need `Content-Type: application/json`, including a `DELETE` with no body:

```sh
curl -s -i -X DELETE -H 'Content-Type: application/json' http://127.0.0.1:5173/api/workouts/<id>
```

Change or delete a workout only when the user asks. **History** in the app does both.

To change the time or the exercises, use `PATCH` with `performedAt`, `exercises` or both. What is not sent stays as it was. `exercises` replaces the whole list, in the same form as for `POST`. A date alone in `performedAt` does not keep the old time.

```sh
curl -s -i -X PATCH -H 'Content-Type: application/json' http://127.0.0.1:5173/api/workouts/<id> \
  --data '{ "performedAt": "2026-12-30T09:30:00+01:00" }'
```

`PUT` takes the same body as `POST`, not the stored form that `GET` returns (`rows`, with exercise ids). Send the whole workout: whatever is left out is lost, no `performedAt` moves it to now, and no `source` marks it as from an assistant. Leave `sets` out of a row that `GET` shows with `"assumed": true`, or the mark is lost.

### Workout fields

| Field | Value |
| --- | --- |
| `exercises` | A list of 1 to 100 rows. Required. |
| `performedAt` | A date (`2026-12-30`) or a time with this computer's offset (`2026-12-30T18:30:00+01:00`), not in the future. A past date means 18:00 that day. Today's date, or nothing, means now. |
| `allowDuplicate` | `true` saves a workout that matches one already saved. |
| `source` | `assistant` (the default), `paste` or `form`. |

### Row fields

| Field | Value |
| --- | --- |
| `name` | Required. A listed name or alias, or what the activity is. |
| `sets`, `reps` | Whole numbers, 1 to 30 and 1 to 1000. `sets` is the number of sets or rounds. A listed exercise with no `sets` is saved as 3, marked assumed. |
| `weightKg` | 0 to 1000. For a pair of dumbbells, the weight of one. |
| `as` | The text as written in the photo. |
| `effort` | `light`, `moderate` or `hard`. Only for an activity that is not listed, which needs it. |
| `primary`, `secondary` | Muscle ids. Only for an activity that is not listed, which needs `primary`. |
| `note` | `true` keeps the row as a note, which counts for nothing and takes only `name` and `as`. |

Any other field is rejected, so a misspelled one is never dropped.

A name matches an exercise or alias ignoring case, spaces, hyphens, apostrophes, plurals and a trailing equipment tag such as `(Barbell)`. Nothing else is matched: "Front Squat" is not a Squat.

A workout is a duplicate if one saved for the same day has the same rows, in any order: same exercise or muscles, effort, sets, reps and weight. Sets of a listed exercise at the same reps and weight are added up first, so one row of 4 sets matches four rows of 1. Rows of unlisted activities and notes are compared one by one.

### Errors

A request saves completely or not at all.

| Status | Means |
| --- | --- |
| 400 | The body is not valid JSON in UTF-8 |
| 403 | Not from this computer, not addressed to `localhost` or `127.0.0.1`, or sent by another website |
| 404 | No such path, or no workout with that id |
| 409 | The workout file cannot be read, or two workouts share the id. `error` says which |
| 413 | The body is over 64 KB |
| 415 | No `Content-Type: application/json` |
| 422 | The workout is not valid. `errors` lists `{ "row", "message", "suggestions" }`: `row` counts from 0 and is `null` for the workout as a whole; `suggestions` may be absent |
| 500 | Something else failed. Nothing was changed |

After a 409 about the file, tell the user. Only they should repair it.
