# Life app spec

Public repo. Nothing personal goes in code, tests, seed data or commits: no names, habit names, vision, journal, money figures, plans or personal dates. The user types or imports all of it in the app. Tests use obviously fake data.

## Platform and rules
- One web app (PWA) for iPhone 16 Pro Max, added to the Home Screen, hosted on GitHub Pages from this repo.
- Read any existing code first. Keep what works, and any saved data.
- Works offline. All data stays on the phone. No server, no analytics.
- One versioned data model for every section, with migrations. Updates never lose data.
- Backup and restore everything to a file, with a weekly reminder. Import a private setup file to fill in dates, targets, habits and templates.
- Dark mode, clean and polished. Daily logging under 2 minutes.
- Passcode lock on Money, Journal and reflections.
- Religious text comes only from verified sources (for example Hisnul Muslim). Never write Arabic or religious text from memory: leave a marked placeholder.
- Request persistent storage. Use a database name unique to this app.

## Today
Editable vision at the top. Now / Next card from the day template. Salah, core habits, top 3 tasks, time blocks, "career work done" tick, countdown to the next big date and the one after, urge button, "Got extra time?" (5, 15 and 30+ minute suggestions).

## Plan
Tasks with area, priority and date. Weekly targets. Unfinished tasks ask: move or drop.

## Journal
One journal used by every section: what I did, what knocked me off, win of the day, plan for tomorrow, mood and energy 1-5, three reflection questions, search and past days.

## Deen
- Core streak: 5 salah, a Quran page, hifz. A scheduled revision day counts as hifz done. The rest adds to a score only.
- Salah status: jamaat, on time, late, missed, made up. Reason if missed, and a make-up list. Mosque is a bonus and never affects the streak.
- Prayer and sunrise times offline with adhan-js for London: Hanafi madhhab (second mithl Asr), editable method and high-latitude rule, per-prayer minute adjustments.
- 12 sunnah rak'ahs, and witr (3 rak'ahs, wajib, make-up if missed).
- Quran: page tracker, khatm progress, listening log.
- Hifz (13-line mushaf): paras 1-6 and 30 mapped page by page with editable page numbers. Order 1-3, then 30, then 4-6, editable. Daily: 1 new page, last 7 pages, up to 5 old pages (weakest first), recited in salah. Sunday: the week again plus weak pages.
- Strong (0-2 mistakes) returns in 3, 7, 14, then 30 days. Okay (3-5): 3 days. Weak (6+): next day.
- No new page if the last had 3+ mistakes, or after 2+ missed days until revision clears.
- Weekly teacher log. Optional target date per para, typed in the app.
- Dhikr tap counters. After salah: Astaghfirullah x3, SubhanAllah x33, Alhamdulillah x33, Allahu Akbar x34, Ayat al-Kursi. Morning and evening: Sayyid al-Istighfar, three Quls x3, Bismillahilladhi la yadurru x3. Any time: Istighfar x100, SubhanAllahi wa bihamdihi x100. Sleep: wudu, Ayat al-Kursi, last 2 ayat of al-Baqarah, three Quls x3.
- One new Sunnah a week (editable list). Knowledge 3 x 20 min a week with what I learnt and will do. Friday: al-Kahf, salawat, ghusl, sadaqah. Fasting log.
- Ramadan mode: fasts, taraweeh, khatm target, sadaqah.
- Umrah mode: countdown, du'a list, rituals checklist, note to myself, light revision, then a 40-day return plan.

## Body
- Gym is a queue (Push, Pull, Legs, Upper B), not fixed days. Exercises and targets come from the plan I provide.
- Log weight, reps and reps left for every set. Show last session. Suggest more weight when all sets hit the top of the range with 1-2 reps left. Squat steps 2.5 kg.
- Rest timer (foreground). 12-week blocks, deload in weeks 6 and 12. Week 1 finds squat and overhead press weights. 40-minute minimum version of each session.
- Ramadan: 3 sessions of about 45 minutes, hold weights, pause the block counter, resume at week 7.
- Food ticks: 4 high-protein halal meals, no snacks, 3 L water, creatine, vitamin D (October to March).
- Morning weight and 7-day average. Maintenance = (10 x kg + 6.25 x cm - 5 x age + 5) x 1.55. Cut = maintenance - 500. Protein about 2.1 g per kg. Ramadan = maintenance. Review every 2 weeks: under 0.3 kg a week lost, remove 150-200 kcal; over 0.8 kg, add 200.
- Waist every 4 weeks. Photos optional.
- Performance: main lifts, cardio (2 x 25 min a week, 1 easy walk in Ramadan), 5 km time, steps (10,000, typed in), sleep 7-8 hours.
- Daily 10-minute stretch with its own streak, before sleep or switchable to morning: couch stretch, deep squat, hamstring, figure-4, calf, chest, child's pose.

## Habits
- Atomic Habits four laws. Good: obvious, attractive, easy (2-minute version), satisfying. Bad: invisible, unattractive, difficult, unsatisfying.
- Add and edit habits, replacement pairs, scorecard. Start with 3 active new habits. Unlock another when one holds for 2 weeks. Never-miss-twice alert.
- Urge button: vision, 10-minute timer, a swap. Log time, place, trigger, strength, result. Current, best and total clean days.
- Quit habits: countdown to a quit date, then days clean, no daily logging.
- Screen Time typed in: week 1 baseline, then 30 minutes less every 2 weeks to under 2 hours. Log passcode overrides.
- Boredom menu with 5 min, 30 min and 1 hour+ options, editable.
- Help page with steps for an iPhone Shortcuts alert when chosen apps open.

## Routine
- Editable day templates (work shifts, day off) with time blocks. One tap to set tomorrow's.
- Wake = sunrise - 35 minutes. When that falls before 05:30 (editable): pray Fajr, sleep, get up 08:00-09:00 depending on the template.
- Night checklist from 22:15, asleep 23:00: pray if not done, stretch, push-ups, toilet, teeth and miswak, wudu, skincare, read, journal and plan, alarm, phone across the room, sleep adhkar.
- "I'm up" and "Going to sleep" buttons, hours in bed, weekly average.

## Mind
- Seven pillars rated monthly 1-10, evidence required (3 rarely, 6 most weeks, 9 even on bad days): knowledge, focus, discipline (promises-kept % from Habits), resilience, thinking, emotions, self-awareness. History chart with last month's evidence. Ticks never raise ratings.
- Learning 30 min a day. 90-minute deep work timer, 4-5 a week.
- Library with notes and what I applied. One book a quarter.
- Decision journal with confidence % and 30-day follow-up. Setback log.
- "I'm struggling": name the feeling, what happened, what I control, one action. Call buttons for a trusted person and Samaritans (116 123).
- Weekly trait from the Prophet's life (verified text only). One kind act a day.

## Money (GBP)
- One screen: left to spend, saved against the yearly target, monthly pace needed, net worth.
- Add a spend in under 5 seconds: amount, one category tap. Editable categories.
- Revolut and Lloyds CSV import, skipping duplicates. Transfers between own accounts, including investments, are never spending or income.
- Monthly budget per category. Bills with due dates and a 3-day warning.
- Pots updated by hand. All savings and assets count towards a floor and a stretch target (cars at purchase cost).
- Investments: value and total paid in, monthly. No live prices.
- Family giving. Per car: profit and loss, days unsold, shares owed.
- Zakat: date, typed nisab with date checked, estimated 2.5%, marked to confirm with a scholar.
- Sunday spending review, monthly net worth snapshot and chart.

## Life
- Views: Next up (3 countdowns), Year list, Timeline, Memories.
- Plans: idea, planned, booked, done; month, cost, who, checklist, linked savings pot, next action with date, book-by date, monthly amount needed, leave to request, passport and visa expiry.
- Dates with warnings 30, 7 and 1 day before. Editable Islamic dates.
- People: optional nudge, one tap "Called" or "Saw them". No scores.
- Memories: photos and a few lines.

## Sunday review
- Check last week's 1-2 changes. Auto-filled scoreboard. What worked, what slipped, biggest win and weakness, what moved. Choose 1-2 changes with day and time. Enter next week's shifts.
- Scoreboard: salah, Quran, hifz, gym, average weight, lifts, clean days, urges, Screen Time, promises kept, wake and bed, learning, deep work, spending.
- Current and best streaks, 4 and 12 week trends. Patterns as counts after 4 weeks of data. Same weakness 3 weeks running prompts a system change. Monthly: pillar ratings, net worth, waist.

## Build order
1. Foundation: data model, storage, backup and restore, navigation, dark mode.
2. Today, Plan, Journal.
3. Salah, Quran, prayer times.
4. Hifz, dhikr, Ramadan and Umrah mode.
5. Habits, urge button, Routine.
6. Body.
7. Mind.
8. Money and CSV import.
9. Life.
10. Sunday review, trends, patterns.

## Done means
Each stage has passing tests (dates, streaks, midnight, clock changes, scheduling, imports), screenshots at iPhone width, and a short checklist for me to test on the phone. Scheduled notifications are not possible without a server: list the iPhone reminders I should set.
