# Editing workouts from Claude Desktop Implementation Plan

> **For agentic workers:** use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Claude Desktop can change a saved workout's date and time, exercises, or both.

**Architecture:** `PATCH /api/workouts/:id` replaces only the fields sent, and the extension's new `update_workout` tool calls it. Fields not sent are never rebuilt.

**Tech Stack:** Node, `node:test`, the MCP server in `extension/`.

**Spec:** [docs/specs/2027-01-02-workout-editing-design.md](../specs/2027-01-02-workout-editing-design.md)

## Global Constraints

- No new dependencies.
- Tests and trials use temporary data files and never port 5173, which holds the user's app.
- Deleting stays in the app.
- Nothing is committed until the user asks.

## Review Focus

- A time change on a hand-edited workout with a row the app no longer accepts: the time changes, the row stays.
- A time in the future, or without an offset: refused, nothing changed.
- An empty change, or a field such as `source`: refused, nothing changed.
- An id that is unknown or shared: refused, nothing changed.
- A reply lost after sending: the tool does not say nothing changed.

### Task 1: API

**Files:** `src/workouts/validate.js`, `server/api.js`, `scripts/validate.test.mjs`, `scripts/api.test.mjs`

**Produces:** `validateChange(payload, { now }) → { ok: true, changes: { performedAt?, rows? }, assumed } | { ok: false, errors }`; `PATCH /workouts/:id → 200 { workout, before, assumed }`, or 404, 409, 415, 422.

- [x] Write tests: time only keeps rows, source and assumed marks; exercises only keeps time and source; hand-edited row survives a time change; the five refusals above leave the file byte for byte.
- [x] Run `node --test scripts/validate.test.mjs scripts/api.test.mjs`; the new tests fail.
- [x] Implement, sharing the row and date checks with `validateWorkout`.
- [x] Run again; all pass.

### Task 2: Extension tool

**Files:** `extension/server/tools.js`, `extension/server/index.js`, `extension/manifest.json`, `extension/package.json`, `extension/package-lock.json`, `scripts/extension.test.mjs`

**Produces:** `updateWorkout({ id, ...changes }, ctx)`; tool `update_workout`, titled "Edit workout"; version 1.1.0.

- [x] Write tests: listed times carry the offset; the change is sent as `PATCH` with only the changes; before and after are reported; refusals say "Nothing was changed."; a lost reply does not; real API list then edit to 09:30 with the listed offset.
- [x] Run `node --test scripts/extension.test.mjs`; the new tests fail.
- [x] Implement, register the tool, raise the version.
- [x] Run again; all pass.

### Task 3: Docs and check

**Files:** `README.md`, `docs/logging-workouts.md`, `docs/specs/2027-01-01-workout-tracking-design.md`

- [x] Replace "edits stay in the app" text, and add the `PATCH` row to both API tables.
- [x] `npm run check` and `npm run build` pass.
- [x] Run the app on another port with a temporary data file, drive the stdio server against it, and rebuild `anatomy-app.mcpb`.
