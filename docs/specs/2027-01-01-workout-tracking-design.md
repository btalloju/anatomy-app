# Workout tracking and muscle recovery: feature spec

**Status:** approved · **Date:** 1 January 2027

## The short version

- Give **Claude Desktop chat or Claude Code** a photo of your workout. It reads it, shows you what it found, and on your OK sends it as JSON to an **API inside the app running on your computer**.
- A new **Recovery view** shades muscles red by **estimated recovery time left**, stepping back to **grey** as time passes.
- For one person, on one computer. Data is a file on that computer. No account, no API key, nothing new to pay for.
- The app never reads images. The assistant does.
- The public site stays a **demo** with sample workouts.

## Problem and user

The app shows which muscles an exercise works, but not what *you* have trained lately. The user is one person doing mostly strength training, running the app locally, who wants to know what is still recovering before the next session.

## Goals and non-goals

**Goals:** log a workout from a photo with one confirmation; see which muscles are still recovering and when they will be ready; explain every coloured muscle; never guess an exercise.

**Non-goals**

| Not doing | Why |
| --- | --- |
| Accounts, sync, other users | One person on one computer |
| Logging straight from a phone or another computer | The app is reachable only from the computer it runs on |
| Reading images or free text inside the app | The assistant does it |
| Pain, injury, medical or "safe to train" advice | The app is for learning only |
| Suggesting what to train next | Coaching needs a much higher bar of evidence |
| Left and right separately | The app treats both sides as one muscle |
| Strength charts, links to other apps | Separate features |

## User stories

As someone who trains, I want to:

- give an assistant a photo and have the workout logged once I have checked it;
- be asked about an exercise it cannot place, not have it guessed;
- see what is still recovering, and why;
- add a workout by hand, and correct or delete any workout;
- count a run or a climb without the app guessing the muscles;
- understand the empty view the first time.

## Approaches

| | A. Browser only | B. Hosted API | C. API in the local app |
| --- | --- | --- | --- |
| How a workout gets in | Typed or pasted by hand | Assistant sends it from anywhere | Assistant on the same computer sends it |
| Needs | Nothing | Server, database, keys, abuse protection | Nothing new |
| Data lives | In the browser | On a server | In a file on the computer |
| Main drawback | All logging is manual | Far more to build and look after | The app must be running, on that computer |

**Chosen: C**, used from Claude Desktop chat and Claude Code. It gives assistant logging, stays private and adds no cost. A link or hosted API would only matter for logging from elsewhere.

## How a workout gets in

| From | How | When |
| --- | --- | --- |
| Claude Desktop chat on the same computer | Attach the photo; a local extension calls the API. Whether your plan allows local extensions is **unverified** | Phase 1 |
| Claude Code on the same computer | Drop in the photo; it calls the API | Phase 1 |
| An assistant on a phone or the web (Claude, ChatGPT) | It cannot reach the app. Press **Copy instructions**, give it that text and the photo, and paste its JSON into **Paste JSON** | Phase 1 |
| By hand | A form: exercise, sets, reps, weight, date and time | Phase 1 |

A photo can be a screenshot from a workout app, a handwritten log or a whiteboard. How well an assistant reads handwriting and whiteboards is **untested**.

**Instructions for the assistant.** Claude Code reads them from the repo (`docs/logging-workouts.md`, pointed to from `CLAUDE.md`). Desktop chat cannot be assumed to read those, so the extension carries the same rules in its tool descriptions.

1. Fetch the exercise and muscle names from the app.
2. Read the photo, and show the user every row, including the date and anything unclear.
3. **Wait for an OK**, then send it.
4. Report what was saved, including assumed sets.
5. Never save the photo in the repo, which is public.

The app adds up what it is sent, so the shape of the rows changes what is counted. The rules therefore also say:

- One row for each exercise at the same reps and weight, with `sets` as the number of sets or rounds.
- A single logged set is `"sets": 1`. `sets` is left out only when the number is unknown.
- One row for an activity that is not listed, with its effort overall, not one row per round.
- Converted pounds are rounded to 0.1 kg.
- For a pair of dumbbells, `weightKg` is the weight of one.

The full wording is in `extension/server/rules.js`.

If the app is not running, Claude Code starts it or says so, and the extension says to start it with `npm run dev`. Neither edits the data file directly.

The server cannot enforce step 3. Edit and delete in the app are the backstop.

**Copy instructions** gives an assistant that cannot reach the app what it needs: the JSON format, the exercise names and aliases, the muscle ids, and the rule to show what it read before giving the JSON.

## Claude Desktop extension

A small local extension in its own folder in the repo, installed once from a single packaged file (`.mcpb`). Editing Claude Desktop's config file is the fallback.

| Tool | Does |
| --- | --- |
| Get names | Exercise names and aliases, muscle ids |
| List workouts | Saved workouts |
| Add workout | Sends one workout to the API |
| Edit workout | Changes a saved workout's time, exercises or both ([editing design](2027-01-02-workout-editing-design.md)) |

- Deletes stay in the app.
- It only calls the API, so validation and duplicate rules are not copied, and the API stays the only thing that writes the data file.
- **It cannot start the app.** With the app closed it says how to start it and saves nothing.
- Leave Claude Desktop asking before each **Add workout** and **Edit workout** call, as a second check on the OK.

## API

Runs as part of `npm run dev`, with no new dependencies. The extension may need a free MCP library and packaging tool. Neither the API nor the extension is part of the built site.

| Call | Does |
| --- | --- |
| `GET /api/catalogue` | Exercise names and aliases, muscle ids and names |
| `GET /api/workouts` | Saved workouts |
| `POST /api/workouts` | Add one workout |
| `PUT /api/workouts/:id` | Replace one |
| `PATCH /api/workouts/:id` | Change its time, exercises or both |
| `DELETE /api/workouts/:id` | Delete one |

```json
{
  "performedAt": "2027-01-01T18:30:00+00:00",
  "exercises": [
    { "name": "Squat", "sets": 4, "reps": 8, "weightKg": 80 },
    { "name": "Romanian Deadlift", "sets": 3, "as": "RDLs x3" },
    { "name": "Climbing", "effort": "moderate",
      "primary": ["lats", "forearm-flexors"], "secondary": ["biceps"] },
    { "name": "Stretching", "note": true }
  ]
}
```

- `performedAt` takes a time with an offset, or a date alone. A past date means 18:00 that day. Today's date, or no value, means now. Future times are rejected.
- `as` keeps the text as written in the photo, so a misread is easy to spot.
- The same exercise may appear in several rows, for example at different weights. Assistants are asked for one row per exercise at the same reps and weight.

**Validation.** A request saves completely or not at all, and errors say which row is wrong.

- A name matches only an exact exercise name or a listed alias (`Bench`, `RDL`, `OHP`), ignoring case, spaces, hyphens, plurals and a trailing equipment tag such as `(Barbell)`.
- An unknown name is rejected with suggestions ("Front Squat" suggests Squat), unless the row gives muscles and an effort (Light, Moderate or Hard), or is a note that counts for nothing.
- Missing sets on a **listed exercise** become **3, marked "assumed"** in the reply and in the app. Custom activities and notes get none.
- Reps and weight are stored but **do not change the colour**.

**No double counting.** If a workout on the same day already has identical rows (same exercise or muscles, effort, sets, reps and weight; `as` is ignored), the API returns it and saves nothing. Sets of a listed exercise at the same reps and weight are added up before comparing, so one row of 4 sets matches four rows of 1; unlisted activities and notes are compared row by row. Send `"allowDuplicate": true` for a real second session.

**Safe without a key**

- Only this computer can connect.
- Local requests with no `Origin` header, as from the extension and Claude Code, are allowed. Requests from other websites' origins are refused, and writes must be JSON. Otherwise any page open in the browser could post to it.
- The app uses a fixed port (5173) and fails with a clear message if it is taken, so the assistant never posts to the wrong server. A second copy can be started on another port by hand.

## What red means

**Red means estimated recovery time left. It does not mean soreness.**

Soreness typically [peaks 48 to 72 hours after exercise](https://pubmed.ncbi.nlm.nih.gov/30537791/), so a muscle just trained would start uncoloured and redden later; it also cannot be read from a log. Time left only falls, which matches "cooling off". The UI never says "sore".

## Recovery model

These numbers are **estimates chosen for this app**, not measurements of anyone's body.

1. **Dose:** each set adds 1 to each main muscle and 0.5 to each assisting muscle.
2. **Load:** each muscle's load **halves every 24 hours**. A new session adds to what is left, up to a **cap of 8**.
3. **Time left:** 24 × log2(load) hours when load is above 1. At 1 or below, the muscle is **recovered**. Leftover load still adds to the next session.
4. **Custom activities:** Light, Moderate and Hard add 2, 4 and 8 to main muscles, and half that to assisting ones.
5. **Nothing computed is stored.** Colour is worked out from saved workouts and the current time, so edits, deletes and backdating need no special cases.

So 2 sets give 24 hours, 4 give 48 and 8 give 72. Three sets give about 38. The longest possible wait is 72 hours. One set shows as recovered at once; the app says "logged, too light to colour".

### What the numbers rest on

| Choice | Support | Limit of that support |
| --- | --- | --- |
| About 48 hours for a normal dose | ACSM 2011 advises 48 hours between sessions for a muscle group ([summary by Kravitz](https://www.unm.edu/~lkravitz/Article%20folder/ACSMGuidelinesUNM.pdf)) | A training guideline, read through a summary |
| Harder sessions take longer | [Morán-Navarro 2017](https://pubmed.ncbi.nlm.nih.gov/28965198/): training to failure slowed recovery considerably | 10 trained men; abstract only |
| 72-hour cap | Matches the upper end of the soreness peak above | A design choice |
| Assisting = half | [Pelland 2026](https://doi.org/10.1007/s40279-025-02344-w) found half-counting indirect sets fitted best | About muscle and strength gains, **borrowed** for recovery |

There is counter-evidence: in [McLester 2003](https://pubmed.ncbi.nlm.nih.gov/12741861/) (abstract only), group performance was back to baseline at 48 hours even after 7 sets. The longer times here are deliberately cautious. Effort in listed exercises, experience, age and sleep are all ignored.

### Worked examples

Computed with a script from the real exercise data, using the app's muscle names. "h" is hours until recovered.

**A. Leg day: Squat 4 sets, Romanian Deadlift 3, Leg Curl 3**

| Muscle | Load | At logging | 24 h later | 48 h later |
| --- | --- | --- | --- | --- |
| Glute Max | 4 + 3 = 7 | 67 h | 43 h | 19 h |
| Hamstrings | 3 + 3 = 6 | 62 h | 38 h | 14 h |
| Quadriceps | 4 | 48 h | 24 h | recovered |
| Lower Back | 2 + 1.5 = 3.5 | 43 h | 19 h | recovered |
| Adductors, Abs | 2 | 24 h | recovered | recovered |
| Calves, Sartorius, Forearm Flexors | 1.5 | 14 h | recovered | recovered |

**B. Stacking: Bench Press 4 sets, then Push-Up 3 sets 24 hours later**

| Muscle | Load just after the second session | h |
| --- | --- | --- |
| Chest | 4 ÷ 2 + 3 = 5 | 56 h |
| Triceps | 2 ÷ 2 + 3 = 4 | 48 h |
| Front Delt | 2 ÷ 2 + 1.5 = 2.5 | 32 h |
| Serratus Anterior, Abs | 1.5 | 14 h |

**C.** A Squat row with no sets (3 assumed): Quadriceps and Glute Max 38 h; Adductors, Lower Back and Abs 14 h.

**D.** Bench Press, 10 sets: Chest is capped at 8, so 72 h; Front Delt and Triceps (load 5) 56 h.

## Display

### A separate view, with grey as "normal"

The model's muscles are **already red**, so red could not be seen on the normal body. An **Explore | Recovery** switch opens a view where muscles are neutral grey and only recovering ones are red. "Back to normal" means back to grey. Explore is unchanged and stays the default.

| Band | Time left | Starting colour |
| --- | --- | --- |
| Grey | recovered, or nothing logged | light neutral `#d6d6da` |
| Light | up to 24 h | rose `#ea8c98` |
| Moderate | over 24 h, up to 48 h | red `#c03247` |
| Heavy | over 48 h | dark crimson `#74101f` |

- The scale is ordered by lightness: **darker means a longer wait**. It stays within red, so the view **never shows orange, yellow or blue** and fading never passes through orange. These are starting values, not yet tried on the lit model.
- Bones are dimmed, so they don't compete with the grey muscles.
- Selecting a muscle fades the others (the existing see-through look) and it keeps its band colour. Hover shows a label only, with no glow that could look like another band.
- A legend is always visible and states that grey does **not** mean "safe", only that nothing logged is still counting. The view also says "estimate, not medical advice".
- Add-to-selection and hide controls are not offered here.

### Finding and explaining muscles

- A **Still recovering** list, longest wait first: name, band in words, "ready around Thursday evening". This is the **cue that does not depend on colour**, as are the hover label and panel.
- Time left is shown in whole hours, rounded up, so it never reads as less than its band: three sets show as 39 h.
- Selecting a muscle (list or body) opens its explanation: band, time left, and the sessions from the last four days with exercise, sets, main or assisting, and "assumed" tags. It also says that reps and weight are not counted.
- **Buried muscles do not show their colour on the body until selected**, because grey muscles cover them. After 3 sets of Cable Crunch, Obliques (assisting, on the surface) turns red while Abs (main) stays hidden.
- So the body view carries a note such as "1 recovering muscle is underneath", which opens the Still recovering list. There, buried muscles are tagged "under other muscles", and selecting one shows it through what covers it.
- The Muscles, Deep and Skeleton layers still work. Abs and brachialis count as buried but the model draws them only in the surface layer, so selecting a muscle the current layer doesn't draw switches to Muscles.
- A workout sent through the API appears in the open app **within 5 seconds**, without a reload. Colours also update as time passes.

### Logging in the app, address and keyboard

- In Recovery: **Add workout** (the form), **Paste JSON** (with **Copy instructions** beside it) and **History**. Form and paste both end in a review list, and nothing saves until Save. There, an unknown name shows its suggestions and blocks Save until it is resolved.
- The address may be `#recovery` and nothing more. **No workout data or selected muscle goes in it.** Existing muscle and exercise links open Explore.
- `/` must not jump to search while typing in the paste box (today only single-line inputs are exempt). Esc closes an open form first.

### The public demo

The built site shows Recovery with **sample workouts dated relative to now**, labelled "Sample data" and read-only. It makes no API calls (the site answers every path with the app page, so a call would not even fail cleanly). It must still work on a phone.

## Data

- One JSON file **outside the repo**, by default `~/.anatomy-app/workouts.json`, so it cannot be committed to the public repo and every copy of the project shares it. It has a format version.
- Each workout: id, time, source, and rows (exercise id or custom muscles, effort, sets, assumed flag, reps, weight, original text).
- A path setting overrides the location. **Tests and development use a separate file**, so building the feature never adds fake workouts to real history.
- The app re-reads the file before each write, since copies of the project share it. Writes replace the file in one step. If it is unreadable or from a newer version, **never overwrite it**; say so in the app and in API replies.
- Backing up is copying the file. Erasing everything is deleting it.
- Exercise ids are built from exercise names. Once history exists, **renaming an exercise must keep its old id**.
- **History** lists all workouts, with edit and delete (delete asks first).
- **Empty state:** grey body, one sentence on what the view does, and Add workout. With history but nothing recovering: "Nothing is still recovering".

## Requirements

- **P0 (Phase 1):** the API, validation and storage; recovery model; Recovery view; form, Paste JSON with Copy instructions, and history; assistant instructions; the Claude Desktop extension; demo sample data. README updated: "There is no backend" becomes a description of the local API and where data is kept, with steps to install the extension.
- **P1:** remember how an unknown name was resolved; repeat a past workout.
- **P2, keep possible:** self-reported soreness, left and right sides, smooth gradient, history timeline, more exercises.

## Acceptance criteria

1. With the app running, a photo dropped into Claude Code in this repo results, after one OK, in a saved workout and coloured muscles. Tried with a real screenshot, handwritten log and whiteboard.
2. In those runs nothing is sent before the OK.
3. A valid `POST` returns the saved workout, and an open app shows it within 5 seconds.
4. A request containing `Front Squat` is rejected, suggests Squat, and saves none of its rows.
5. A row with no sets is saved as 3 and shown as "assumed".
6. `Running` with no muscles or effort, and not marked as a note, is rejected.
7. The same request sent twice, with or without `performedAt`, saves one workout. With `allowDuplicate` it saves two.
8. A request from another website, a non-JSON write, or one from another computer is refused and changes nothing.
9. With an unreadable data file, Explore works, the API reports the problem and the file is unchanged.
10. Starting a second copy on the same port fails with a clear message.
11. Pasting the example JSON shows a review list. Cancel saves nothing; Save stores the same rows as `POST`.
12. An automated test reproduces worked examples A to D within 1 hour.
13. One 4-set entry and two 2-set entries at the same time give identical results.
14. The body updates after backdating, editing or deleting, and is all grey once the latest workout is 72 hours old.
15. In the Recovery view no muscle is orange, yellow or blue, including on hover and selection.
16. A selected buried muscle is visible in its band colour.
17. Every coloured muscle is listed with its band in words, and all four colours can be told apart in a greyscale screenshot of the model and legend.
18. With only 3 sets of Cable Crunch logged, the body view says 1 recovering muscle is underneath, and following that note and selecting Abs shows it in its band colour.
19. The built site shows labelled sample data, allows no changes, calls no API and works at 375 px width.
20. An assistant given only the copied instructions and a photo returns JSON that Paste JSON accepts, with any unknown exercise flagged.
21. With the app running, a photo attached in a Claude Desktop chat results, after one OK and nothing sent before it, in a saved workout that appears in the open app.
22. With the app closed, the extension says how to start it and saves nothing.
23. Through the extension, an unknown exercise comes back with suggestions and the chat asks you which you meant.
24. The same photo logged from Claude Desktop and from Claude Code on the same day saves one workout.

## Success measures

| Measure | Target | How |
| --- | --- | --- |
| Name matching on a list of realistic exercise names | No wrong automatic matches | Automated test |
| Real use over 2 weeks | At least 6 workouts logged, most from photos with no fix needed after saving | Diary, noting where colour and feel disagreed |

## Phases

| Phase | Contents | Start |
| --- | --- | --- |
| 1 | First, a bare test extension to confirm it loads in Claude Desktop and can reach the local app. Then storage, API and model, the extension, the Recovery view, form, Paste JSON, history and demo | This spec approved |
| 2 | P2 items, chosen by what real use shows; revisit the model numbers | After the two-week diary |

If the test extension fails, stop and ask before going further. Claude Code and Paste JSON would still cover logging.

## Open decisions

Each has the assumption this spec makes until decided otherwise.

| # | Decision | Assumed default |
| --- | --- | --- |
| 1 | Is it acceptable that "normal" is grey, not the model's natural red? | Yes |
| 2 | Missing sets: assume 3 with a tag, or reject until filled in? | Assume 3 |
| 3 | Are the model numbers (24 h half-life, cap of 8, assisting 0.5) good enough to start? | Yes; tune after use |
| 4 | Should reps or weight affect colour? | No: "heavy" means nothing without knowing your maximum |
| 5 | How should recovering muscles that sit under others show? | A note and the list. Fading the covering muscles automatically would also hide their colour when they are recovering too |
| 6 | Should the public demo show the Recovery view with sample data? | Yes |
| 7 | Is it acceptable that the app must already be running to log from Claude Desktop? | Yes. The alternative is an extension that writes the file itself, with its own copy of the rules |
