# Progress

| Stage | State |
|---|---|
| 1 Foundation | Built and tested. Waiting for the phone check |
| 2 Today, Plan, Journal | Next |
| 3 Salah, Quran, prayer times | |
| 4 Hifz, dhikr, Ramadan, Umrah | |
| 5 Habits, urge button, Routine | |
| 6 Body | |
| 7 Mind | |
| 8 Money, CSV import | |
| 9 Life | |
| 10 Sunday review, trends | |

## Decisions
- Plain JavaScript modules, Preact and htm, no build step: the files tested are the files served.
- Passcode is a screen lock with a recovery code. It stays on the phone and is never in a backup. Backups can have a password.
- A day runs to 03:00, or Fajr if earlier. Pass Fajr to `appDay` from stage 3.
- Prayer times default to Moonsighting Committee, editable per prayer.
- Late salah keeps the streak. Missed breaks it, even if made up.
- Tap counters count every real tap (no double-tap filter). After-salah sets are kept per prayer.
- Left to spend = budgets - spending - unpaid bills. A bill linked to its transaction is paid, so it's never subtracted twice.
- Gym: squat goes up 2.5 kg; reps left is ignored on sets taken to failure; each session has a 40-minute version; snack tick reads "no unplanned snacks".
- Wake-up: a template's "must be up by" wins over sunrise. On late Isha nights the checklist follows the real Isha time.

## Notes for the next session
- Stage 2 should save drafts as you type: iOS can drop a page from memory in the background.
- Stage 4 needs sunnah.com allowed in the environment's network settings to check dhikr text.
- Stage 8 needs the header row only of each bank's CSV from the user.
- WebKit findings, both handled in `js/core/db.js`: a read left open by a closing page can block later saves, and a rolled-back index can't be added again.
