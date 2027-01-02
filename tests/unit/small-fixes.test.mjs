// The rules behind the 0.12.0 fixes. The numbers are the findings they prove. Every name and amount is made up.
import test from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { readTable, bankPence } from '../../js/logic/csv.js';
import { planLines } from '../../js/logic/journal.js';
import { nextPrayer, timesFor, londonDay, showTime } from '../../js/core/prayer.js';
import { blockAt } from '../../js/logic/gym.js';
import { fastsOwed, RITUALS, SUNNAHS } from '../../js/logic/dhikr.js';
import { MEASURES, STORES, gather, reading } from '../../js/logic/review.js';
import { move, setDone, drop } from '../../js/logic/tasks.js';
import { weekTrait, traitId } from '../../js/logic/mind.js';
import { addDays } from '../../js/core/dates.js';

test('1.12 every line of the plan is counted, so the ones past the first 20 can be mentioned', () => {
  const lines = n => Array.from({ length: n }, (_, i) => `- Fake line ${i + 1}`).join('\n');
  assert.equal(planLines(lines(20)).length, 20); assert.equal(planLines(lines(23)).length, 23); assert.equal(planLines(lines(23)).at(-1), 'Fake line 23');
});

test('2.12 a file with no row of 3 filled columns is told apart from a bank statement, in plain words', () => {
  for (const s of ['a,b,,\nc,d,,\n', 'Fake,,\n,Fake,\n', 'one;;;\ntwo;;;']) assert.throws(() => readTable(s), { name: 'UserError', message: /doesn’t look like a bank statement/ }, s);
  assert.equal(readTable('Date,Text,Amount\n01/02/2030,Fake,1.00').rows.length, 1);
});

test('2.13 a minus sign or brackets with DR or CR after them', () => {
  for (const [s, p] of [['-4.50 DR', -450], ['(4.50) DR', -450], ['4.50- DR', -450], ['(4.50 DR)', -450], ['(4.50) CR', -450], ['-4.50 CR', -450], ['4.50- CR', -450], ['−1,234.50DR', -123450], ['4.50 DR', -450], ['4.50 CR', 450], ['(4.50)', -450]]) assert.equal(bankPence(s), p, s);
  for (const s of ['DR', '(CR)', '--4 DR', '4.50 CR DR', '((4.50))']) assert.equal(bankPence(s), null, s);
});

test('2.14 after midnight the next prayer is still Isha when Isha hasn’t started', () => {
  const s = { method: 'MuslimWorldLeague', highLatitude: 'middleofthenight' }, isha = timesFor('2027-05-22', s).isha, at = m => nextPrayer(new Date(isha.getTime() + m * 60000), s);
  assert.equal(londonDay(isha), '2027-05-23', `Isha on the 22nd is at ${showTime(isha)}, after midnight`);
  assert.deepEqual([at(-1).id, at(-1).at.getTime()], ['isha', isha.getTime()]);
  assert.deepEqual([at(1).id, londonDay(at(1).at)], ['fajr', '2027-05-23']);
  for (const d of ['2027-01-10', '2027-06-20', '2027-10-31']) for (const k of [{}, s]) { const t = timesFor(d, k); assert.equal(nextPrayer(new Date(t.fajr.getTime() - 60000), k).at.getTime(), t.fajr.getTime(), d); } // and never one that has passed
});

test('2.16 Ramadan straight after a finished week carries on with the next week, not the same one', () => {
  const start = '2030-01-07', on = n => addDays(start, n), b = { id: 'b', planId: 'p', startDate: start }, fast = from => [{ kind: 'ramadan', start: on(from), end: on(from + 29) }];
  const at = (from, d) => { const x = blockAt(b, fast(from), on(d)); return [x.state, x.week, x.resume]; };
  assert.deepEqual(at(49, 48), ['on', 7, undefined]); assert.deepEqual(at(49, 50), ['ramadan', 7, 8]); assert.deepEqual(at(49, 79), ['on', 8, undefined]);
  assert.deepEqual(at(48, 50), ['ramadan', 7, 7]); // one day short of a full week: that week is done again
  assert.deepEqual(at(42, 50), ['ramadan', 6, 7]); assert.deepEqual(at(35, 50), ['ramadan', 5, 7]); // before week 7 it still picks up at week 7
  assert.deepEqual([at(84, 85)[0], at(84, 120)[0]], ['after', 'after']); // all 12 were done before it
  assert.deepEqual(at(83, 85), ['ramadan', 12, 12]);
});

test('2.17 a make-up fast logged before its missed day still pays for it', () => {
  const miss = date => ({ id: date, date, kind: 'ramadan', status: 'missed' }), pay = (date, f = null) => ({ id: date, date, kind: 'makeup', status: 'fasted', for: f }), owed = l => fastsOwed(l).map(f => f.date);
  assert.deepEqual(owed([pay('2030-05-10'), miss('2030-03-02')]), []);
  assert.deepEqual(owed([pay('2030-05-10'), miss('2030-03-02'), miss('2030-03-04')]), ['2030-03-04']); // the oldest first, and one each
  assert.deepEqual(owed([pay('2030-05-10'), pay('2030-05-11', '2030-03-02'), miss('2030-03-02'), miss('2030-03-04')]), []); // one that's already linked keeps its day
  assert.deepEqual(owed([pay('2030-02-10'), miss('2030-03-02')]), ['2030-03-02']); // a fast before the day it was missed can't be for it
  assert.deepEqual(owed([{ ...pay('2030-05-10'), status: 'missed' }, { ...pay('2030-05-11'), kind: 'sunnah' }, miss('2030-03-02')]), ['2030-03-02']);
});

test('2.18 a bad habit you’ve stopped still counts for the days it was on', () => {
  const clean = (habit, monday, today) => reading(MEASURES.find(m => m.id === 'clean'), gather({ ...Object.fromEntries(STORES.map(s => [s, []])), habits: [{ id: 'h', name: 'Fake', kind: 'bad', cleanFrom: '2030-01-07', ...habit }], urges: [{ id: 'u', date: '2030-01-08', startedAt: '2030-01-08T12:00:00.000Z', habitId: 'h', result: 'gave' }] }), monday, today).text;
  const off = (from, to = null) => ({ archived: !to, off: [{ from, to }] });
  assert.equal(clean({}, '2030-01-07', '2030-02-01'), '6 of 7');
  assert.equal(clean(off('2030-01-23'), '2030-01-07', '2030-02-01'), '6 of 7'); // stopped later: that week stays as it was
  assert.equal(clean(off('2030-01-23'), '2030-01-21', '2030-02-01'), '2 of 2'); // stopped on the Wednesday
  assert.equal(clean(off('2030-01-23'), '2030-01-28', '2030-02-05'), null);
  assert.equal(clean(off('2030-01-15', '2030-01-18'), '2030-01-14', '2030-02-01'), '4 of 4'); // started again on the Friday
  assert.equal(clean({ archived: true, updatedAt: '2030-01-23T12:00:00.000Z' }, '2030-01-07', '2030-02-01'), '6 of 7'); // stopped before 0.12.0, when no day was kept
  assert.equal(clean({ archived: true, updatedAt: '2030-01-23T12:00:00.000Z' }, '2030-01-28', '2030-02-05'), null);
});

test('2.20 each trait has its own note for the week, and a record from before still reads', () => {
  const traits = [{ id: 'a', name: 'Fake A' }, { id: 'b', name: 'Fake B' }], monday = '2030-01-07', row = o => [{ id: traitId(monday), date: monday, ...o }], note = o => weekTrait(traits, row(o), monday).note;
  assert.equal(note({ focusId: 'a', note: 'Fake note' }), 'Fake note'); assert.equal(note({ focusId: 'b', note: '', notes: { a: 'Fake note' } }), ''); assert.equal(weekTrait(traits, [], monday).note, '');
});

test('2.21 a new date on a finished task leaves it finished, and still brings back a dropped one', () => {
  const t = { id: 't', title: 'Fake', status: 'open', date: '2030-01-01', moves: 1 }, done = setDone(t, true, '2030-01-02', new Date('2030-01-02T12:00:00Z')), moved = move(done, '2030-01-05');
  assert.deepEqual([moved.status, moved.doneOn, moved.closedAt, moved.date, moved.moves], ['done', '2030-01-02', '2030-01-02T12:00:00.000Z', '2030-01-05', 1]);
  assert.deepEqual([move(t, '2030-01-05').status, move(t, '2030-01-05').moves, move(drop(t), '2030-01-05').status], ['open', 2, 'open']);
});

test('6.2 and 6.3 the starter Sunnah and the miqat step say what their sources say', () => {
  assert.deepEqual(SUNNAHS.find(s => s.id === 's2'), { id: 's2', text: 'Spread salam', from: 'muslim:54a' });
  assert.deepEqual(RITUALS.find(r => r.id === 'miqat').from, ['abudawud:1778', 'bukhari:1524']);
});

// ---- section 3: privacy. A made-up repository, and made-up people. ----
test('3.4 the privacy check looks at who a commit says it’s from, and refuses a real email address or a private name', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fake-repo-')), tool = fileURLToPath(new URL('../../tools/privacy-check.mjs', import.meta.url)), real = ['someone', 'mail.test'].join('@'), none = ['1+fake', 'users.noreply.github.com'].join('@');
  const env = (name, email) => ({ PATH: process.env.PATH, HOME: dir, GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_NAME: 'GitHub', GIT_COMMITTER_EMAIL: 'noreply@github.com' });
  const git = (who, ...a) => execFileSync('git', a, { cwd: dir, env: env(...who), encoding: 'utf8', stdio: 'pipe' }).trim(), check = (who, ...a) => { const r = spawnSync(process.execPath, [tool, ...a], { cwd: dir, env: env(...who), encoding: 'utf8' }); return [r.status, r.stderr]; };
  try {
    const ok = ['fakelogin', none]; git(ok, 'init', '-q', '-b', 'main'); writeFileSync(join(dir, '.git/info/privacy-words'), 'Fakename\n');
    const add = (who, message) => { writeFileSync(join(dir, 'a.txt'), message); git(who, 'add', '-A'); git(who, 'commit', '-q', '-m', message); return git(ok, 'rev-parse', 'HEAD'); };
    // Before a commit.
    assert.deepEqual(check(ok), [0, '']); assert.equal(check(['fakelogin', real])[0], 1); const [code, said] = check(['Mr Fakename', none]); assert.equal(code, 1); assert.match(said, /author/); assert.doesNotMatch(said, /Fakename/); // says where, never what
    // Commits that are already made, and their messages.
    const a = add(ok, 'one'), b = add(ok, 'two'), c = add(['fakelogin', real], 'three'), d = add(ok, `four ${real}`); assert.deepEqual(check(ok, `${a}..${b}`), [0, '']);
    const r = check(ok, `${b}...${c}`); assert.equal(r[0], 1); assert.match(r[1], new RegExp(`${c.slice(0, 7)}.*author`)); assert.doesNotMatch(r[1], /mail\.test/); const m = check(ok, `${c}..${d}`); assert.equal(m[0], 1); assert.match(m[1], /message/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('3.5 GitHub runs the privacy check and every test by itself', () => {
  const file = new URL('../../.github/workflows/checks.yml', import.meta.url); assert.ok(existsSync(file), 'there’s no workflow'); const yml = readFileSync(file, 'utf8');
  for (const x of ['pull_request:', 'push:', 'contents: read', 'tools/privacy-check.mjs', '--message', 'tools/build-sw.mjs --check', 'npm test', 'fetch-depth: 0', '/usr/bin/WebKitWebDriver', '/usr/bin/Xvfb', 'MiniBrowser']) assert.ok(yml.includes(x), x);
  // A title is someone else's text, so it never goes straight into a command.
  for (const l of yml.split('\n').filter(l => /github\.event\.pull_request\.(title|body)/.test(l))) assert.match(l, /^\s+[A-Z]+: \$\{\{/);
  assert.doesNotMatch(yml, /write|secrets\./);
});
