# Private setup file

A plain text `.json` file you import in the app: **More → Settings → Setup file**.
Keep it in Files on your phone. Never put it in this repo. Everything below is made up.

- Every section is optional. Dates are `"YYYY-MM-DD"`, times are 24-hour `"HH:MM"`.
- Every entry in a list needs its own `id` (a-z, 0-9, dashes). Keep an `id` the same
  when you change an entry: that is how the app knows it's the same one.
  Measurements have no `id`; the date and kind are used instead.
- If anything is wrong, nothing is imported and you see exactly what to fix.
- Fields the app doesn't know are left out, and the preview says so.

```json
{
  "kind": "life-ops-setup",
  "format": 1,
  "note": "Anything here is ignored",
  "profile": { "dateOfBirth": "1970-01-01", "heightCm": 150 },
  "vision": "Example vision text",
  "dates": [
    { "id": "example-event", "title": "Example event", "date": "2031-05-01", "endDate": "2031-05-03",
      "kind": "event", "expected": false, "notes": "Optional" }
  ],
  "targets": [
    { "id": "example-target", "title": "Example target", "area": "Example", "amount": 2, "unit": "sessions" }
  ],
  "habits": [
    { "id": "example-good", "name": "Example good habit", "kind": "good",
      "obvious": "Cue", "attractive": "Why", "easy": "2-minute version", "satisfying": "Reward" },
    { "id": "example-quit", "name": "Example quit habit", "kind": "quit", "quitDate": "2031-01-01",
      "replacement": "Example swap" }
  ],
  "templates": [
    { "id": "example-work", "name": "Example shift", "kind": "work", "mustBeUpBy": "06:30", "getUp": "08:30",
      "blocks": [ { "start": "09:00", "end": "17:00", "title": "Example block", "area": "Example" } ] }
  ],
  "measures": [ { "date": "2031-01-01", "kind": "weight", "value": 100 } ],
  "seasons": [ { "id": "example-season", "kind": "ramadan", "start": "2031-01-01", "end": "2031-01-30", "expected": true } ],
  "gymPlans": [
    { "id": "example-plan", "name": "Example plan",
      "sessions": [
        { "id": "a", "name": "Session A", "minutes": 60, "minimumMinutes": 40,
          "exercises": [
            { "id": "lift", "name": "Example lift", "restSeconds": [120, 180], "step": "fixed", "stepKg": 2.5,
              "sets": [ { "kind": "top", "count": 1, "reps": [6, 8], "repsLeft": 1 },
                        { "kind": "backoff", "count": 2, "reps": [8, 10], "percentOfTop": 90 } ] } ],
          "minimum": [ { "exerciseId": "lift", "sets": [ { "kind": "work", "count": 2, "reps": [8, 10] } ] } ] } ],
      "blocks": [ { "id": "deload", "name": "Deload", "kind": "deload", "fromWeek": 6, "toWeek": 6 } ] } ],
  "gymBlocks": [ { "id": "block-1", "planId": "example-plan", "startDate": "2031-01-06" } ]
}
```

| Field | Choices |
|---|---|
| `dates.kind` | `event`, `deadline`, `islamic`, `birthday`, `passport`, `visa` (dated the day it runs out). `expected: true` means the date may still move. Birthdays repeat every year; `yearly: true` repeats anything else. An `islamic` date takes the place of the app's own estimate for that occasion |
| `habits.kind` | `core`, `good`, `bad`, `quit` (`quit` needs `quitDate`). Bad habits use `invisible`, `unattractive`, `difficult`, `unsatisfying`, `replacement`, and `cleanFrom` (the date clean days count from). New (`good`) habits wait until you tap Start, 3 at a time |
| `templates.kind` | `work`, `off`, `other`. `mustBeUpBy` wins over sunrise; `getUp` is for the early-Fajr months |
| `measures.kind` | `weight` (kg), `waist` (cm) |
| `seasons.kind` | `ramadan`, `umrah` |
| gym `sets.kind` | `ramp`, `warmup`, `top`, `backoff`, `work`. `lastToFailure: true` means reps left is ignored on the last set |
| gym `step` | `fixed` (uses `stepKg`), `smallest` (next plate up), `none` |
| gym `minimum` | the 40-minute version. Leave `sets` out to do the same sets as the full session |
| gym `blocks.kind` | `reset`, `build`, `deload`, `test`. `changes` can swap an exercise (`swapTo`) or its `sets` |

## Importing twice

| On your phone | What happens |
|---|---|
| Not there | Added |
| Already matches | Nothing |
| You changed it | **Yours is kept** unless you tap "Use the file" |
| You made one with the same name | Left out unless you tap to add it |
| You deleted it after an earlier import | Left out unless you tap to bring it back |
