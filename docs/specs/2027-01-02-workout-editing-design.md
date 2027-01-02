# Editing workouts from Claude Desktop

Approved 2027-01-02. Changes the [tracking design](2027-01-01-workout-tracking-design.md), which kept edits in the app.

## Why

A logged workout can be wrong, for example dated 16:39 when it was done at 9:30. It should be fixable from the chat that logged it, without opening the app.

## Goals

- A Claude Desktop tool, **Edit workout**, that changes a saved workout's date and time, its exercises, or both.
- Only what is sent changes. Moving the time leaves the rows, the source and the assumed-set marks as they were.
- A time of day lands where it was meant: the saved list shows each time with this computer's offset.
- Claude shows the workout before and after, and waits for an OK.

## Non-goals

- Deleting from the chat. It stays in the app.
- Changing single rows. New exercises replace the workout's whole list.

## Approaches

1. **A partial change in the API (chosen).** `PATCH /api/workouts/:id` takes `performedAt`, `exercises` or both, fills the rest from the saved workout and checks the result as a new one is checked.
2. **Resend the whole workout with the existing `PUT`.** No API change, but Claude would have to rebuild every row from a list written for reading, just to move a time. Assumed-set marks and the source could be lost without anyone seeing.
