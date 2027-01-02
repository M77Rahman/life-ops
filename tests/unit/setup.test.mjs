import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parseSetup } from '../../js/core/setup.js';
import { problems } from '../../tools/privacy-check.mjs';

const root = new URL('../../', import.meta.url);
const sample = () => JSON.parse(readFileSync(new URL('docs/SETUP-FORMAT.md', root), 'utf8').match(/```json\n([\s\S]*?)```/)[1]);
const parse = d => parseSetup(JSON.stringify(d));
const errors = d => { try { parse(d); } catch (e) { return [e.message, ...(e.list ?? [])].join('\n'); } return ''; };
const base = o => ({ kind: 'life-ops-setup', format: 1, ...o });

test('the example in the format guide imports cleanly', () => {
  const { entries, warnings } = parse(sample());
  assert.deepEqual(warnings, []);
  assert.deepEqual([...new Set(entries.map(e => e.store))].sort(), ['gymBlocks', 'gymPlans', 'habits', 'lifeDates', 'measures', 'seasons', 'settings', 'templates', 'weeklyTargets']);
  assert.equal(entries.find(e => e.store === 'measures').record.id, '2031-01-01|weight');
});
test('wrong files get a plain explanation', () => {
  assert.throws(() => parseSetup('not json'), /valid JSON/);
  assert.throws(() => parseSetup(''), /valid JSON/);
  for (const t of ['[]', 'null', '3', '{}']) assert.throws(() => parseSetup(t), /isn’t a Life Ops setup file/);
  assert.match(errors({ app: 'life-ops' }), /backup, not a setup file/);
  assert.match(errors(base({ format: 2 })), /format 2/);
  assert.match(errors(base({})), /nothing in it/);
});
test('every mistake is listed with its place', () => {
  const e = errors(base({
    dates: [{ id: 'a', title: 'x', date: '2030-02-30' }, { id: 'B!', title: '', date: '2030-01-01' }, { id: 'c', title: 'x', date: '2030-02-02', endDate: '2030-02-01' }],
    habits: [{ id: 'h', name: 'x', kind: 'quit' }], templates: [{ id: 't', name: 'x', kind: 'work', blocks: [{ start: '25:00', end: '10:00', title: 'x' }] }],
    measures: [{ date: '2030-01-01', kind: 'weight', value: '100' }], profile: { heightCm: 2 }, targets: 'x',
  }));
  for (const s of ['dates[0].date must be a real date', 'dates[1].id must be', 'dates[1].title must be', 'habits[0].quitDate is needed', 'templates[0].blocks[0].start must be a time', 'measures[0].value must be a number', 'profile.heightCm must be', 'targets must be a list']) assert.ok(e.includes(s), `${s}\nin\n${e}`);
  assert.match(errors(base({ dates: [{ id: 'c', title: 'x', date: '2030-02-02', endDate: '2030-02-01' }] })), /before the start/);
  assert.match(errors(base({ dates: [1, 2].map(() => ({ id: 'a', title: 'x', date: '2030-01-01' })) })), /same id/);
});
test('gym plan links are checked', () => {
  const s = sample(); s.gymPlans[0].sessions[0].minimum[0].exerciseId = 'nope';
  assert.match(errors(s), /minimum\[0\].exerciseId isn’t an exercise/);
  const t = sample(); t.gymPlans[0].blocks[0].changes = [{ session: 'a', exerciseId: 'nope' }];
  assert.match(errors(t), /points at an exercise/);
});
test('unknown fields are left out with a warning, and can’t sneak in', () => {
  const { entries, warnings } = parseSetup('{"kind":"life-ops-setup","format":1,"mystery":1,"habits":[{"id":"a","name":"x","kind":"good","__proto__":{"bad":1},"extra":2}]}');
  assert.equal(warnings.length, 3);
  assert.deepEqual(entries[0].record, { id: 'setup.a', name: 'x', kind: 'good' });
  assert.equal({}.bad, undefined);
});

test('sw.js lists the current files', () => { execFileSync('node', [new URL('tools/build-sw.mjs', root).pathname, '--check']); });
// The exceptions open only when tapped: sources for religious text and Islamic dates, Apple's guide on the Help page, and travel advice.
const LINKS = { 'js/logic/hijri.js': ['https://webspace.science.uu.nl/~gent0113/islam/ummalqura_principal.htm', 'https://muslimhands.org.uk/_ui/uploads/t0stm9/Calendar_UK.pdf', 'https://irusa.org/hijri-calendar/'], 'js/sections/life-plan.js': ['https://www.gov.uk/foreign-travel-advice'], 'js/sections/habit-help.js': ['https://support.apple.com/guide/shortcuts/'], 'js/logic/texts.js': ['https://quran.com/${n}', 'https://sunnah.com/${book}/${n}', 'https://sunnah.com/${book}:${n}'] };
test('the app has no outside addresses in it', () => {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'js', 'css', 'index.html', 'sw.js', 'vendor/*.js'], { cwd: root, encoding: 'utf8' }).trim().split('\n');
  assert.ok(files.length > 25);
  for (const f of files) {
    const found = (readFileSync(new URL(f, root), 'utf8').match(/https?:\/\/[^\s"'`)]+/g) ?? []).filter(u => !u.startsWith('http://www.w3.org/'));
    assert.deepEqual(found, LINKS[f] ?? [], f);
  }
});
test('privacy check catches personal data and lets fake data through', () => {
  const join = (...p) => p.join('');
  for (const bad of [join('someone@', 'mail.test'), join('07', '700 900 123'), join('12-', '34-56'), join('£', '20'), join('https://claude.ai', '/code/x'), join('https://claude.ai', '/chat/x'), join('Claude', '-Session: x'), join('80', '.5 kg')]) assert.ok(problems(bad, []).length, bad);
  assert.deepEqual(problems('Secret Word', ['secret']), ['a word from your private list']);
  for (const ok of ['noreply@anthropic.com', '116 123', '2031-01-01', '2.5 kg', 'nothing here', '[Claude Code](https://claude.ai/code)']) assert.deepEqual(problems(ok, []), [], ok);
});
