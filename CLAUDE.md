# Life Ops

Personal life PWA for iPhone, served by GitHub Pages at `/life-ops/`. `SPEC.md` is the source of truth (don't edit it). `PROGRESS.md` says where we are. Build one SPEC stage at a time, then report and wait.

## Commands
- Setup once per clone: `git config core.hooksPath tools/hooks`, and for WebKit tests `apt-get update && apt-get install -y webkit2gtk-driver xvfb`
- Test: `npm test` (`test:unit`, `test:browser` to run part, `ONLY='words'` to run matching screen tests, in files that use `both`). Both Chromium and WebKit must pass. GitHub runs it all on every pull request.
- After changing any app file: `npm run build` (rewrites `sw.js`)
- Run it: `npm run serve`

## Privacy (public repo, no exceptions)
- Never commit names, dates, habits, money, bank files, body measurements or anything personal. This covers code, tests, docs, commit messages and PR text. Tests use obviously fake data.
- Only gym plan content (exercises, sets, reps, targets) may be public. Weight, height, age and start dates may not.
- No session links in commits or PRs.
- Private files go to the user directly, never in the repo. `npm run privacy` checks staged changes; personal words to block go in `.git/info/privacy-words`.

## Data
- Migration rule: never edit a shipped step in `js/core/schema.js`; add a new one with a test. Steps rehearse in memory, and a safety copy is saved first. Never add an index to an existing store (WebKit can't retry it after a rollback).
- App updates and imports never overwrite the user's edits or logged sets.
- One-per-day records use fixed ids (`date|thing`). Streaks and averages are calculated, never stored. Money is whole pence. Days are local `YYYY-MM-DD` from `dates.js`; "today" is always `lifeDay()` from `prayer.js`.
- Forms call `useTyping(...)` so an update can't reload them. Pop-ups use `Sheet` with a `draft`, and clear the draft only after the save succeeds.
- Never write Arabic or religious text from memory: cite a verified source or leave a marked placeholder. Arabic lives only in `js/logic/texts.js`, and its fingerprints in `tests/unit/deen4.test.mjs` (traits: `mind.test.mjs`).
