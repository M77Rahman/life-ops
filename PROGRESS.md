# Progress

| Stage | State |
|---|---|
| 1 Foundation | Live, phone check passed |
| 2 Today, Plan, Journal | Live |
| 3 Salah, Quran, prayer times | Built and tested. Waiting for the phone check |
| 4 Hifz, dhikr, Ramadan, Umrah | Next |
| 5 Habits, urge button, Routine | |
| 6 Body | |
| 7 Mind | |
| 8 Money, CSV import | |
| 9 Life | |
| 10 Sunday review, trends | |

## Decisions
- Plain JavaScript modules, Preact and htm, no build step: the files tested are the files served.
- Passcode is a screen lock with a recovery code. It stays on the phone and is never in a backup. Backups can have a password.
- A day runs to 03:00, or Fajr if earlier (June and July). `lifeDay()` does this.
- Prayer times default to Moonsighting Committee, editable per prayer.
- Late salah keeps the streak. Missed breaks it, even if made up.
- Core day = five salah kept, one Quran page, hifz. A miss breaks the streak at once. Not logged isn't missed: yesterday can still be filled in.
- Witr: missed goes on the make-up list, never touches the streak. Extra score is one point per extra.
- The split of the 12 sunnah rak'ahs is from Jami` at-Tirmidhi 414 and 415.
- Prayer times are checked against moonsighting.com's London times. With that method the high-latitude rule changes nothing in London, and the app says so.
- A pop-up form with changes asks "Discard?" before closing.
- Tap counters count every real tap (no double-tap filter). After-salah sets are kept per prayer.
- Left to spend = budgets - spending - unpaid bills. A bill linked to its transaction is paid, so it's never subtracted twice.
- Gym: squat goes up 2.5 kg; reps left is ignored on sets taken to failure; each session has a 40-minute version; snack tick reads "no unplanned snacks".
- Wake-up: a template's "must be up by" wins over sunrise. On late Isha nights the checklist follows the real Isha time.

- A downloaded backup counts only after you confirm the file is there. A finished share sheet counts at once.
- Top 3 = pinned, then priority. Finished ones stay in place for the day.
- Weekly targets run Monday to Sunday. Each week keeps the goal it had.
- Time blocks starting before 03:00 belong to the night before. Editing a day never changes its template.

## Notes for the next session
- Saving as you type: `useAutosave` for records, `useDraft` for forms. Both write through `db.putNow`, which keeps a copy in localStorage if the page closes first. Don't start a database write on `pagehide`: WebKit loses it, and it can block the next start.
- Quick taps: use `db.update(store, id, fn)`, never a read then a put.
- Stage 4: the Deen page has a simple hifz choice (new page or scheduled revision) in `ticks/date|hifz` with `kind`. The scheduler should set it. Dhikr and the rest add to `score()` in `js/logic/deen.js`, never to `complete()`.
- Stage 4: Umrah mode may need Makkah times. `prayer.js` is London only.
- Stage 5: urge button on Today, full habits, and a page to manage templates (Today can already save and replace them).
- Other sections add to the journal through `notes` records `{ date, section, text }`. The journal page shows and searches them.
- Stage 4 needs sunnah.com allowed in the environment's network settings to check dhikr text.
- Stage 8 needs the header row only of each bank's CSV from the user.
- WebKit findings, both handled in `js/core/db.js`: a read left open by a closing page can block later saves, and a rolled-back index can't be added again.
