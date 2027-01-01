// The hifz schedule. All pages and results are made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, weekday } from '../../js/core/dates.js';
import { PARAS, grade, standing, plan, planDone, map, finishBy, setPages, pageId, readHifz } from '../../js/logic/hifz.js';

const MON = '2030-01-07'; // a Monday
const pages = (n, para = 1, known = 0) => Array.from({ length: n }, (_, i) => ({ id: pageId(para, i + 1), para, n: i + 1, page: 500 + i, known: i < known }));
const res = (date, n, mistakes, para = 1) => ({ id: `${date}|${pageId(para, n)}`, date, pageId: pageId(para, n), mistakes });
const world = (p, reviews = [], order = PARAS) => ({ pages: p, reviews, order });
const nums = l => l.map(p => p.n), part = (p, title) => nums(p.sections.find(([t]) => t.startsWith(title))?.[1] ?? []);
// Lives through days as the app plans them: `score(page, day)` gives the mistakes, or null to skip a day.
function live(data, from, days, score) {
  const types = [];
  for (let i = 0, d = from; i < days; i++, d = addDays(d, 1)) {
    const p = plan(data, d); types.push(p.why ?? 'new');
    for (const [, l] of p.sections) for (const x of l) { const m = score(x, d); if (m !== null) data.reviews.push({ id: `${d}|${x.id}`, date: d, pageId: x.id, mistakes: m }); }
  }
  return types;
}

test('grades: 0-2 strong, 3-5 okay, 6 and up weak', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 9].map(grade), ['strong', 'strong', 'strong', 'okay', 'okay', 'okay', 'weak', 'weak']);
});

test('strong comes back in 3, 7, 14, then 30 days, and stays at 30', () => {
  const r = [], gaps = []; let d = MON;
  for (let i = 0; i < 6; i++) { r.push({ date: d, mistakes: i % 3 }); const s = standing(r); gaps.push((Date.parse(s.due) - Date.parse(d)) / 864e5); d = s.due; }
  assert.deepEqual(gaps, [3, 7, 14, 30, 30, 30]);
});

test('okay comes back in 3 days, weak the next day, and both start the steps again', () => {
  const strong = [{ date: '2030-01-01', mistakes: 0 }, { date: '2030-01-04', mistakes: 0 }, { date: '2030-01-11', mistakes: 1 }];
  assert.equal(standing(strong).due, '2030-01-25');
  const okay = [...strong, { date: '2030-01-25', mistakes: 3 }], weak = [...strong, { date: '2030-01-25', mistakes: 6 }];
  assert.deepEqual([standing(okay).grade, standing(okay).due], ['okay', '2030-01-28']); assert.deepEqual([standing(weak).grade, standing(weak).due], ['weak', '2030-01-26']);
  assert.equal(standing([...okay, { date: '2030-01-28', mistakes: 0 }]).due, '2030-01-31'); // back to 3 days
  assert.equal(standing([...weak, { date: '2030-01-26', mistakes: 0 }, { date: '2030-01-29', mistakes: 0 }]).due, '2030-02-05'); // then 7
  assert.equal(standing([]), null);
});

test('reciting early keeps the step: a week in the last 7 doesn’t jump a page to 30 days', () => {
  const daily = Array.from({ length: 7 }, (_, i) => ({ date: addDays(MON, i), mistakes: 0 }));
  assert.deepEqual([standing(daily).level, standing(daily).due], [1, addDays(MON, 9)]);
  assert.equal(standing([...daily, { date: addDays(MON, 9), mistakes: 0 }]).due, addDays(MON, 16)); // due, so up to 7
});

test('a normal day: 1 new page, the last 7, and up to 5 older ones, weakest first', () => {
  const reviews = [];
  for (let n = 1; n <= 20; n++) reviews.push(res(addDays(MON, -24 + n), n, 0)); // learnt one a day, last on Thursday
  reviews.push(res(addDays(MON, -5), 2, 5), res(addDays(MON, -5), 3, 7), res(addDays(MON, -5), 4, 4), res(addDays(MON, -1), 5, 0)); // and one recited each of the days since
  for (const d of [-3, -2]) reviews.push(res(addDays(MON, d), 20, 0));
  const p = plan(world(pages(30), reviews), MON);
  assert.deepEqual([p.type, part(p, 'New'), part(p, 'Last 7'), part(p, 'Older'), p.waiting], ['new', [21], [14, 15, 16, 17, 18, 19, 20], [3, 2, 4, 1, 6], 7]); // page 5 isn't due
  const logged = (...n) => new Map(n.map(x => [pageId(1, x), 1])), week = [14, 15, 16, 17, 18, 19, 20];
  assert.deepEqual(p.needs, [21, ...week].map(n => pageId(1, n))); // the streak needs the new page and the last 7
  assert.ok(!planDone(p, logged(21)), 'the new page alone'); assert.ok(!planDone(p, logged(...week)), 'the last 7 alone');
  assert.ok(!planDone(p, logged(21, ...week.slice(1))), 'one of the 7 missing'); assert.ok(!planDone(p, logged(21, 3, 2, 4, 1, 6)), 'older pages don’t stand in for the last 7');
  assert.ok(planDone(p, logged(21, ...week)), 'older pages are optional');
});

test('the first days: the streak needs the new page and however many are learnt so far', () => {
  const d = world(pages(10)), needs = []; for (let i = 0; i < 10; i++) { const p = plan(d, addDays(MON, i)); needs.push(p.type === 'new' ? p.needs.length : p.why); live(d, addDays(MON, i), 1, () => 0); }
  assert.deepEqual(needs, [1, 2, 3, 4, 5, 6, 'sunday', 7, 8, 8]);
});

test('no new page after 3+ mistakes on the last one, until it’s 2 or fewer', () => {
  for (const [m, type] of [[2, 'new'], [3, 'last'], [5, 'last'], [6, 'last']]) {
    const d = world(pages(10), [res(MON, 1, 0), res(addDays(MON, 1), 2, m), res(addDays(MON, 1), 1, 0)]), p = plan(d, addDays(MON, 2));
    assert.equal(p.why ?? 'new', type, `${m} mistakes`);
    if (type === 'last') {
      assert.equal(p.blockedBy.n, 2); assert.deepEqual(part(p, 'Last'), [1, 2]);
      d.reviews.push(res(addDays(MON, 2), 2, 1)); assert.equal(plan(d, addDays(MON, 2)).why, 'last'); // today's plan doesn't change under you
      assert.ok(!planDone(plan(d, addDays(MON, 2)), new Map([[pageId(1, 2), 1]]))); // a revision day needs its whole list
      const p3 = plan(d, addDays(MON, 3)); assert.deepEqual([p3.type, part(p3, 'New')], ['new', [3]]);
    }
  }
  const older = world(pages(10), [res(MON, 1, 0), res(addDays(MON, 1), 2, 0), res(addDays(MON, 1), 1, 8)]);
  assert.equal(plan(older, addDays(MON, 2)).type, 'new'); // only the last page holds you back
});

test('missed days: one is fine, two stop new pages until nothing is overdue', () => {
  const start = () => { const d = world(pages(40)); live(d, MON, 12, () => 0); return d; }; // to Friday of week 2
  const fri = addDays(MON, 11); assert.equal(weekday(fri), 5);
  assert.equal(plan(start(), addDays(MON, 14)).why, 'missed'); // Sat and Sun off: Monday is a catch-up
  const one = start(); assert.equal(plan(one, addDays(MON, 12)).type, 'new'); live(one, addDays(MON, 12), 1, () => 0); assert.equal(plan(one, addDays(MON, 14)).type, 'new'); // only Sunday off
  const two = start(), back = addDays(MON, 14), p = plan(two, back); assert.deepEqual([p.type, part(p, 'New')], ['revision', []]); assert.ok(p.sections.length);
  assert.deepEqual(live(two, back, 2, () => 0), ['missed', 'new']); // cleared in a day, so new pages start again
});

test('missed days: a long break clears over several days, and a half-done day doesn’t clear it', () => {
  const d = world(pages(60)); live(d, MON, 26, () => 0); const back = addDays(MON, 50); // learnt 22, then weeks off
  const overdue = plan(d, back); assert.equal(overdue.why, 'missed'); assert.equal(part(overdue, 'Older').length, 5); assert.ok(overdue.waiting > 5);
  const half = structuredClone(d); live(half, back, 1, p => p.n === 22 ? 0 : null); assert.equal(plan(half, addDays(back, 1)).why, 'missed');
  const types = live(d, back, 10, () => 0), first = types.indexOf('new');
  assert.ok(first >= 3, types.join()); assert.ok(types.slice(0, first).every(t => t === 'missed' || t === 'sunday'), types.join()); assert.ok(!types.slice(first).includes('missed'), types.join());
});

test('a break before you ever started isn’t a break', () => {
  assert.equal(plan(world(pages(5)), MON).type, 'new'); assert.equal(plan(world(pages(5, 1, 3)), MON).type, 'new');
});

test('Sunday: the week again plus every weak page, and no new page', () => {
  const d = world(pages(40)); live(d, MON, 20, () => 0); const sun = addDays(MON, 20); assert.equal(weekday(sun), 0);
  const sat = addDays(sun, -1); d.reviews = d.reviews.filter(r => r.date !== sat || ![pageId(1, 1), pageId(1, 4)].includes(r.pageId)); d.reviews.push(res(sat, 1, 8), res(sat, 4, 6), res(sat, 5, 5));
  const p = plan(d, sun), learnt = new Set(d.reviews.map(r => r.pageId)).size;
  assert.deepEqual([p.why, part(p, 'New'), part(p, 'The week'), part(p, 'Weak')], ['sunday', [], Array.from({ length: 7 }, (_, i) => learnt - 6 + i), [1, 4]]); // okay pages aren't in it
  assert.equal(p.needs.length, 9); assert.equal(plan(d, addDays(sun, 1)).why ?? 'new', 'new');
  assert.equal(plan(world(pages(5)), addDays(MON, 6)).type, 'new'); // a first ever Sunday has nothing to revise
});

test('ordinary weeks: six new pages and one Sunday, and never more than 13 to recite', () => {
  const d = world(pages(120)), types = live(d, MON, 84, (p, day) => (p.n * 7 + Number(day.slice(8))) % 3); // always strong
  assert.deepEqual([types.filter(t => t === 'new').length, types.filter(t => t === 'sunday').length, new Set(types).size], [72, 12, 2]);
  for (let i = 0; i < 84; i++) { const p = plan(d, addDays(MON, i)); assert.ok(p.sections.flatMap(([, l]) => l).length <= 13); }
  const now = map(d, addDays(MON, 83)); assert.equal(now.filter(p => p.state !== 'new').length, 72); assert.ok(now.filter(p => p.s && p.s.due < addDays(MON, 83)).length < 20);
});

test('order: paras 1-3, 30, then 4-6, and it can be changed', () => {
  assert.deepEqual(PARAS, [1, 2, 3, 30, 4, 5, 6]);
  const all = PARAS.flatMap(p => pages(1, p)), learn = order => { const d = world(all, [], order), got = []; for (let i = 0; got.length < 7; i++) { const day = addDays(MON, i), p = plan(d, day); if (p.type === 'new') { got.push(p.next.para); d.reviews.push(...p.sections.flatMap(([, l]) => l).map(x => ({ date: day, pageId: x.id, mistakes: 0 }))); } else for (const [, l] of p.sections) for (const x of l) d.reviews.push({ date: day, pageId: x.id, mistakes: 0 }); } return got; };
  assert.deepEqual(learn(PARAS), PARAS); assert.deepEqual(learn([30, 1, 2, 3, 4, 5, 6]), [30, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(readHifz({ order: [1, 1, 2, 3, 4, 5, 6] }).order, PARAS); assert.deepEqual(readHifz(null), { order: PARAS, targets: {} }); // damaged falls back
});

test('everything learnt: revision only', () => {
  const p = plan(world(pages(8, 1, 8)), MON); assert.deepEqual([p.why, p.next, p.learnt], ['finished', null, 8]);
});

test('pages known before the app come up five at a time, and Umrah days are light', () => {
  const d = world(pages(40, 1, 30)), p = plan(d, MON); assert.deepEqual([part(p, 'New'), part(p, 'Last 7'), part(p, 'Older'), p.waiting], [[31], [24, 25, 26, 27, 28, 29, 30], [1, 2, 3, 4, 5], 18]);
  const u = plan(d, MON, { light: true }); assert.deepEqual([u.type, u.why, u.sections[0][1].length, u.needs.length], ['revision', 'umrah', 5, 5]);
});

test('page numbers are yours: set by range, shifted, lengthened and shortened without losing edits', () => {
  const a = setPages([], 30, 411, 415); assert.deepEqual(a.keep.map(p => [p.id, p.page]), [['30-001', 411], ['30-002', 412], ['30-003', 413], ['30-004', 414], ['30-005', 415]]);
  const edited = a.keep.map(p => p.n === 3 ? { ...p, page: 499, known: true } : p);
  assert.deepEqual(setPages(edited.filter(p => p.n !== 3), 30, 421, 426).keep.map(p => p.page), [421, 422, 424, 425, 426]);
  assert.deepEqual(setPages(a.keep, 30, 411, 413).cut.map(p => p.page), [414, 415]); assert.deepEqual(setPages(pages(3, 1), 30, 1, 2).keep.length, 2);
});

test('target dates: a page a day with Sundays off', () => {
  const all = map(world([...pages(8), ...pages(3, 2)]), MON);
  assert.equal(finishBy(all, 1, MON), addDays(MON, 8)); // Mon-Sat is 6, then Mon and Tue
  assert.equal(finishBy(all, 2, MON), addDays(MON, 11)); assert.equal(finishBy(all, 3, MON), null);
});

test('clock changes don’t shift when a page is due', () => {
  assert.equal(standing([{ date: '2030-03-30', mistakes: 0 }]).due, '2030-04-02'); assert.equal(standing([{ date: '2030-10-26', mistakes: 9 }]).due, '2030-10-27');
});
