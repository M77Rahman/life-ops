# Progress

| Stage | State |
|---|---|
| 1 Foundation | Live, phone check passed |
| 2 Today, Plan, Journal | Live, phone check passed |
| 3 Salah, Quran, prayer times | Live, phone check passed |
| 4 Hifz, dhikr, Ramadan, Umrah | Live, phone check passed |
| 5 Habits, urge button, Routine | Live. Phone problems are reported as they're found |
| 6 Body | Live. Phone problems are reported as they're found |
| 7 Mind | Live. Phone problems are reported as they're found |
| 8 Money, CSV import | Live. Phone problems are reported as they're found |
| 9 Life | Live. Phone problems are reported as they're found |
| 10 Sunday review, trends | Built and tested. Waiting for the final phone check |
| Audit fixes, batch 1 (0.11.0) | Every High and Medium finding, the Quran marks, and three faults found while testing. Live |
| Audit fixes, batch 2 (0.12.0) | Every Low finding, and net worth saved very quickly. Built and tested, waiting for the merge |

## Decisions
- Plain JavaScript modules, Preact and htm, no build step: the files tested are the files served.
- Passcode is a screen lock with a recovery code. It stays on the phone and is never in a backup. Backups can have a password.
- The passcode also locks habits being broken, with their swaps and urge history, and progress photos. The urge button and "I'm struggling" always open, but show nothing logged before. The Scorecard stays open. If the app can't open its data, the rescue backup asks for the passcode too.
- The cover in the app switcher is a popover, so it sits above an open form. An iPhone before iOS 17 gets the plain cover, which a form is drawn over.
- Deleting takes two taps everywhere (`Remove` in `js/ui/kit.js`).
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
- A make-up fast points at the missed day it covers. One that points at none, or at a day that's no longer missed, covers the oldest missed day before it. So what's owed is worked out (`covers`).
- Ramadan: taraweeh starts the night before the first fast. Khatm pages are the ones logged under Quran.
- Umrah: light revision is the 5 weakest pages. The 40 days start the day after returning. Prayer times stay London's (`prayer.js` has no Makkah times), and the Umrah page says so.
- Gym plan: `js/logic/gym-plan.js` is the user's plan, row by row. Don't add or change exercises or targets. It reaches the phone only when they tap "Add" or "Use the app's copy".
- Gym queue: next is the session done least in this block. A finished one counts on the day it started. Sessions keep a copy of what they asked for, so plan edits never change them.
- Gym weights: up 2.5 kg (or the next weight up, where the plan gives no step) when every working set hits the top of its range with at least 1 left, or the last goes to failure. Reps left is ignored on sets taken to failure. Three sessions without beating the best: take 10% off.
- Deload (weeks 6 and 12) halves working sets, 3 becoming 2. Week 12 also has one clean set of 8 on bench, squat and pull-up. Deloads never count as "last time" for an increase.
- Ramadan: short versions, 3 a week, weights held, block paused. Week 7 starts the day after and runs to the end of a full training week. Ramadan after week 7 carries on with the week it cut short, or the next one if that week was finished.
- Calories: the target starts at maintenance - 500 and then only changes when a review is tapped. A review needs 14 days and at least 4 weights in each of the two 7-day averages. Ramadan shows maintenance and the next review is 2 weeks after it.
- Body photos are shrunk to 1600 px JPEGs, kept in `photos`, and deleted only when nothing else uses them.
- The stretch is one tick (`stretch`) shared by Body, Today and the night checklist. The running timer and rest timer live in `meta`, so they survive closing the app. No sound: iOS won't play one in the background. The stretch ticks itself when the time is up. More than 5 minutes after that it asks instead.
- Snack tick reads "no unplanned snacks". Vitamin D shows from October to March.
- Wake-up: a template's "must be up by" wins over sunrise. On late Isha nights the checklist and sleep time both move later with Isha.
- Habit runs count days done. One miss doesn't end a run; two in a row do. "Holds for 2 weeks" = 12 of the last 14 days done, never two misses in a row. That saves `heldOn` on the habit, which keeps its extra place open for good.
- Clean days count finished days only. Only an urge that ended in "I gave in" is a slip, and it must name a habit if there are any to name. Best and total survive it. Quit habits count from the quit date. A stopped one keeps the days it was off (`off`), so past reviews still count the days it was on. One stopped before 0.12.0 uses the day it last changed.
- Promises kept = ticks over the last 7 finished days, core and started new habits (`promises` in `js/logic/habits.js`, for the Sunday review).
- Pillar ratings are written only by the rating form in `js/sections/pillars.js`, always with evidence. A test fails if anything else touches that store. A new month starts blank. Discipline shows the month's promises kept (`promisesIn`) next to the form, never as a rating.
- Which month to rate: the last 3 days of a month, or the first 14 days of the next if it was missed. With no ratings at all it's the same in the first 14 days, then the current month. Any month can be rated by hand.
- Learning and deep work share `focusSessions`. A deep session counts towards the 4 to 5 a week at 90 minutes or more; shorter ones only add time. A running one has `minutes: null` and is worked out from the clock, so closing the app changes nothing. It belongs to the day it started.
- Deen knowledge sessions don't count towards the 30 minutes of learning.
- A decision's follow-up day is worked out (date + 30), never stored. Learning, decisions, follow-ups, setbacks and struggles also write a journal note with a fixed id.
- Passcode in Mind: ratings, decisions, setbacks and earlier entries. "I'm struggling" and its call buttons are never locked, but hide anything already written until unlocked.
- Weekly traits: 14 hadith texts in `js/logic/texts.js`, the same word for word in two published copies, numbers confirmed on sunnah.com by web search. The "idea" lines are ours, and so is the lead-in on Humble (`lead`), which the screen marks as the app's own words. They rotate every Monday; a chosen one is saved in `weeklyFocus` as `monday|trait` (the Sunnah list uses the plain date). `note` is for the trait chosen now, `notes` keeps the others' notes for that week.
- Money: `transactions` is the one list everything reads. Out is negative. Kinds: spend (money in of this kind is a refund), income, transfer, car, ignored. Transfers and car money are never spending or income.
- Bank files: the layout is remembered per bank and per set of column names (`csvLayouts`), names only, never a line from the file. Duplicates are counted, not just looked up, by the bank's own date, amount and text (`from`), so edits don't bring a line back and two identical lines on one day both stay. Deleting a bank line marks it ignored. The plan is worked out again inside the save, so a double tap adds nothing twice.
- A bank line joins a spend added by hand if the amount is the same and it's up to 5 days after (or 1 before). Opposite amounts in two own accounts within 3 days pair by themselves only if one line has a transfer word and only one name fits. Otherwise both keep counting and Sort asks "Possible transfer": yes pairs them (`pairOnly`, so the name isn't learnt), no is kept in `notPair`. When a pair is broken, a side that was only a transfer because of it counts again and goes back to Sort. Lines not sorted yet count as spending or income until they are.
- A file with savings or pocket lines in it (`product`): those lines are moves of the user's own money, so they're transfers, except interest and a payment straight from a pocket. The closing balance comes from the main account's lines only. Choosing an old file again changes lines 0.10.0 brought in wrongly, but never one the user sorted.
- An import remembers the balance it replaced, and undoing it puts that back unless it was changed since. Imports from before 0.11.0 didn't, so the app asks the user to check the balance.
- A bill whose first date has passed asks whether to start from the next one or keep the late ones. Moving the date past ones not paid yet asks too. "Nothing to pay this time" can be put back.
- Deleting a car sends its bank lines back to Sort. Ones left behind by 0.10.0 are put right when the app opens (`freeLines`).
- Dates in bank files are day first. 04/25 is refused, never swapped. More than 2 decimals round to the nearest penny, halves away from zero.
- Saved (against the target) = pots, investments, things owned and unsold cars at what the user paid, less what partners put in. Not bank accounts, not debts. Net worth takes off debts and car shares owed. Saving it adds up what's on the phone inside the save (`totalsNow`), never what the screen shows.
- A budget lasts until changed, from that month on. Bills on the 31st use the last day of short months.
- Zakat: the user ticks what counts; only accounts and savings start ticked. Always shown as an estimate to confirm with a scholar. A nisab older than 30 days is flagged.
- Money on Today is a link and counts only, never a name or amount, because Money is behind the passcode.
- Warnings show 30, 7 and 1 day before, and on the day. Each stays until "Got it" (`lifeSeen`), so a day the app wasn't opened loses none. A moved date warns again. They're only in the app: nothing can be sent without a server.
- 29 February comes round on the 28th in other years.
- Islamic dates: worked out from the Umm al-Qura month lengths in `js/logic/hijri.js` (1446 to 1500), never typed. Always shown as estimates until confirmed. Order: Ramadan set in Deen, then the user's own date within 15 days, then the estimate. An own date replaces an estimate only when its title is the occasion's name and nothing else (`names` in `hijri.js`); "Trip in Ramadan" stays its own date. The browser's own Umm al-Qura calendar isn't used: it's a day out in about a third of months from 1451.
- A plan's monthly amount counts this month up to the month before it's needed, at least one, rounded up to the penny. A pot linked to several plans goes to the one needed first, ideas last, and is never counted twice.
- Plan costs are behind the passcode, like the pots they show. Names, dates and checklists aren't.
- Passports and visas are `lifeDates` dated the day they run out, and plans point at them. A passport should have 6 months left after the trip unless the plan says 3 or none: that's our careful default, not a rule.
- People: last contact is worked out from `contactLog` (`date|person|how`). Nothing is scored.
- Memory photos are kept twice, 1600 px and 480 px, both drawn again so the location is gone. Ones a form drops or never saves are deleted when it closes.
- Sunday review: every scoreboard number comes from the section's own function, through `MEASURES` in `js/logic/review.js`. `null` means no data and shows as "No data", never 0. A typed zero is a real zero.
- Scoreboard weeks are Monday to Sunday. Averages use the days logged. Promises and clean days count finished days; a slip today counts at once. A week with no habit ticked is no data, though Habits shows 0%. A half-finished week's weight uses that week's days only, so until Sunday it can differ from Body's 7-day average.
- The review is asked for on Sunday and until Wednesday if missed (`askedWeek`, shared with the spending review). Any past week can be written later. Finishing needs a weakness, an answer for each past change, and a change for next week if it isn't over.
- Reviews are `weeklyReviews` `monday|week` (the spending review is `monday|money`); changes are `changes` `monday|change|1` or `2`. Finishing also writes a journal note with the same id.
- Same weakness: consecutive weeks only, a week without a review ends the run. "Something else" is compared by its words. Three in a row asks for a system change.
- Trends average the weeks that have a number and compare them with the same number of weeks before. For gym, learning and deep work, a week with nothing in it is a zero, but only after the first entry (`since` in `MEASURES`). Gaps in a chart are never joined. Patterns count, never claim a cause, use the last 12 weeks, and wait for 4 weeks with data.
- Next week's shifts copy a day template, like Routine. A day changed by hand asks before it's replaced.
- Today says only that a review is due or that there's a change for today, never the words.
- Screen Time: the first 7 days from the first log are the baseline. The target drops 30 minutes at week 2, then every 2 weeks, until under 2 hours.
- Sleep is kept under the day you wake, as real moments, so clock changes give real hours. A second tap never moves a logged time.
- Using a template copies its blocks and wake times into the day, so editing a template never changes a planned day.
- A downloaded backup counts only after you confirm the file is there. A finished share sheet counts at once. An update waits while a backup is made but not saved. The "I can't open your data" screen uses the same steps (`Made` in `js/sections/backup.js`).
- A finished task stays finished when its date changes. A dropped one comes back.
- A dhikr count that's open when the day changes is finished on its own day, unless nothing was tapped for 30 minutes.
- iPhone reminders: a page in Settings lists what to set in Apple's Reminders app. Times are suggestions, except 22:15 for the night checklist, which is in the SPEC.
- Top 3 = pinned, then priority. Finished ones stay in place for the day.
- Weekly targets run Monday to Sunday. Each week keeps the goal it had.
- Time blocks starting before 03:00 belong to the night before. Editing a day never changes its template.

## Notes for the next session
- Saving as you type: `useAutosave` for records, `useDraft` for forms. After a save, use `draft.clear()` if the form closes and `draft.again()` if it stays on screen. Both write through `db.putNow`, which keeps a copy in localStorage if the page closes first. Don't start a database write on `pagehide`: WebKit loses it, and it can block the next start.
- Words kept in localStorage carry the database version they're from (none means 1), and `recover()` runs them through the migrations. Ones a step can't take stay where they are.
- Quick taps: use `db.update(store, id, fn)`, never a read then a put. For several stores at once, `db.change` inside `db.tx`. Very fast counters use `db.putNow`.
- Extras add to `score()` in `js/logic/deen.js`, never to `complete()`.
- Arabic texts: `js/logic/texts.js`, cut by script from published copies (Quran: Madinah mushaf text on quran.com, with each softened tanween as its own character, checked word by word against the King Fahd Complex text, because the app's font draws quran.com's small meem as a real one; hadith: two copies of the sunnah.com text compared, vowels included). Abu Dawud 1905 is used for the Safa dhikr because one copy of Muslim 1218 has a wrong vowel.
- Source links: ayat matched quran.com letter for letter. sunnah.com blocks automated visits, so its pages were confirmed by web search (title, number and wording). Muslim pages need their letter (596a, 35b). The miqat step in Umrah uses Abu Dawud 1778 (raise the talbiyah for Hajj or Umrah at Dhul Hulayfah) and Bukhari 1524.
- The Help page's iPhone Shortcuts steps couldn't be tried here. Correct them if the phone check finds different wording.
- The `habitChanges` and `boredomMenu` stores are unused: runs are worked out from ticks, and the menu is a setting.
- Other sections add to the journal through `notes` records `{ date, section, text }`. The journal page shows and searches them.
- The CSV layouts in the tests are guesses at common ones. The user matches the columns on first import, so nothing in the app depends on a bank's exact names.
- The Umm al-Qura table came from the hijridate package and was compared with it (648 months) and with the browser's calendar for 1446 to 1449. The three source links in Life couldn't be opened from here: they were found and read only through web search.
- The `giving` store is unused: family giving is spending in the `family` category with a `person`.
- `tests/browser/upgrade.test.mjs` updates from the real 0.10.0 and 0.11.0, read from git, so it needs the full history (`git fetch --unshallow`).
- GitHub runs the privacy check and every test on each pull request (`.github/workflows/checks.yml`). It can't know the private words, so the hooks still matter. The privacy check also refuses a commit whose author or committer has a real email address. Old commits are never rewritten.
- WebKit keeps a page's files in memory while the server says they're good for, 10 minutes on GitHub Pages. An update soon after the last one then mixed old and new files and left the app blank. From 0.11.0 the service worker's copies say `no-cache`, which stops it.
- WebKit findings, both handled in `js/core/db.js`: anything left unfinished by a closing page can block the next page's storage (so `leave()` cancels it), and a rolled-back index can't be added again.
