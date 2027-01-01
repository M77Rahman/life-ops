# Progress

| Stage | State |
|---|---|
| 1 Foundation | Live, phone check passed |
| 2 Today, Plan, Journal | Live, phone check passed |
| 3 Salah, Quran, prayer times | Live, phone check passed |
| 4 Hifz, dhikr, Ramadan, Umrah | Live, phone check passed |
| 5 Habits, urge button, Routine | Built and tested. Waiting for the phone check |
| 6 Body | Next |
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
- Ticking a missed witr marks it made up. Unticking puts it back to missed. No tick removes a miss.
- Hifz: a new-page day counts when the new page and the last 7 are recited; older pages are optional. On a revision day (Sunday, after a poor last page, after 2+ days off, in Umrah) the whole list counts. Strong moves up 3, 7, 14, 30 only when the page was due. Okay and weak start the steps again. A missed day is one with nothing recited. A page known before the app ranks between okay and strong until it's recited.
- Page numbers are only ever typed by the user. Pages with results can't be removed by shortening a para.
- Dhikr scores one point per finished set; the two any-time counters are a point each.
- A make-up fast points at the missed day it covers, so what's owed is worked out.
- Ramadan: taraweeh starts the night before the first fast. Khatm pages are the ones logged under Quran.
- Umrah: light revision is the 5 weakest pages. The 40 days start the day after returning. Prayer times stay London's (`prayer.js` has no Makkah times), and the Umrah page says so.
- Gym: squat goes up 2.5 kg; reps left is ignored on sets taken to failure; each session has a 40-minute version; snack tick reads "no unplanned snacks".
- Wake-up: a template's "must be up by" wins over sunrise. On late Isha nights the checklist and sleep time both move later with Isha.
- Habit runs count days done. One miss doesn't end a run; two in a row do. "Holds for 2 weeks" = 14 done days without missing twice running. Each habit that ever holds opens one more place, for good.
- Clean days count finished days only. Only an urge that ended in "I gave in" is a slip, and best and total survive it. Quit habits count from the quit date.
- Promises kept = ticks over the last 7 finished days, core and started new habits (`promises` in `js/logic/habits.js`, for the Sunday review).
- Screen Time: the first 7 days from the first log are the baseline. The target drops 30 minutes at week 2, then every 2 weeks, until under 2 hours.
- Sleep is kept under the day you wake, as real moments, so clock changes give real hours. A second tap never moves a logged time.
- Using a template copies its blocks and wake times into the day, so editing a template never changes a planned day.
- A downloaded backup counts only after you confirm the file is there. A finished share sheet counts at once.
- Top 3 = pinned, then priority. Finished ones stay in place for the day.
- Weekly targets run Monday to Sunday. Each week keeps the goal it had.
- Time blocks starting before 03:00 belong to the night before. Editing a day never changes its template.

## Notes for the next session
- Saving as you type: `useAutosave` for records, `useDraft` for forms. Both write through `db.putNow`, which keeps a copy in localStorage if the page closes first. Don't start a database write on `pagehide`: WebKit loses it, and it can block the next start.
- Quick taps: use `db.update(store, id, fn)`, never a read then a put. For several stores at once, `db.change` inside `db.tx`. Very fast counters use `db.putNow`.
- Extras add to `score()` in `js/logic/deen.js`, never to `complete()`.
- Arabic texts: `js/logic/texts.js`, cut by script from published copies (Quran: Madinah mushaf text; hadith: two copies of the sunnah.com text compared, vowels included). Abu Dawud 1905 is used for the Safa dhikr because one copy of Muslim 1218 has a wrong vowel.
- Source links: ayat matched quran.com letter for letter. sunnah.com blocks automated visits, so its pages were confirmed by web search (title, number and wording). Muslim pages need their letter (596a, 35b).
- Stage 6: in Ramadan the gym plan changes; use `current(seasons, 'ramadan', day)` in `js/logic/dhikr.js`.
- The Help page's iPhone Shortcuts steps couldn't be tried here. Correct them if the phone check finds different wording.
- The `habitChanges` and `boredomMenu` stores are unused: runs are worked out from ticks, and the menu is a setting.
- Other sections add to the journal through `notes` records `{ date, section, text }`. The journal page shows and searches them.
- Stage 8 needs the header row only of each bank's CSV from the user.
- WebKit findings, both handled in `js/core/db.js`: anything left unfinished by a closing page can block the next page's storage (so `leave()` cancels it), and a rolled-back index can't be added again.
