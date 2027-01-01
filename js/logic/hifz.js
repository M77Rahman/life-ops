import { addDays, weekday } from '../core/dates.js';

// A page: { id: 'para-001', para, n, page, known }. `page` is the number printed in
// your mushaf, always typed by you. A result: { id: 'date|pageId', date, pageId, mistakes }.
// Everything else (what's learnt, how strong, what's due) is worked out from these.
export const PARAS = [1, 2, 3, 30, 4, 5, 6];
export const WINDOW = 7, OLD = 5, LIGHT = 5;
const STEPS = [3, 7, 14, 30]; // days until a strong page comes back
export const GRADES = { strong: 'Strong', okay: 'Okay', weak: 'Weak' };
export const grade = mistakes => mistakes <= 2 ? 'strong' : mistakes <= 5 ? 'okay' : 'weak';
export const pageId = (para, n) => `${para}-${String(n).padStart(3, '0')}`;

export function readHifz(v) {
  const order = Array.isArray(v?.order) && v.order.length === PARAS.length && PARAS.every(p => v.order.includes(p)) ? v.order : PARAS;
  return { order, targets: v?.targets ?? {} };
}

// Where one page stands after its results (oldest first). Strong moves it up a step,
// but only once it was due, so reciting it daily in the last 7 doesn't rush it to 30.
export function standing(results) {
  let level = 0, due = null;
  for (const r of results) {
    const g = grade(r.mistakes);
    if (g === 'strong') {
      if (!level || r.date >= due) level = Math.min(level + 1, STEPS.length);
      due = addDays(r.date, STEPS[level - 1]);
    } else { level = 0; due = addDays(r.date, g === 'okay' ? 3 : 1); }
  }
  const last = results.at(-1);
  return last ? { date: last.date, mistakes: last.mistakes, grade: grade(last.mistakes), level, due } : null;
}

// Every page in learning order, with its results.
export function history({ pages, reviews, order }) {
  const by = new Map(pages.map(p => [p.id, []]));
  for (const r of [...reviews].sort((a, b) => a.date.localeCompare(b.date))) by.get(r.pageId)?.push(r);
  const at = p => order.indexOf(p.para) * 1000 + p.n;
  return [...pages].sort((a, b) => at(a) - at(b)).map((p, i) => ({ ...p, at: i, results: by.get(p.id) }));
}
const asOf = (list, day) => list.map(p => { const r = p.results.filter(x => x.date <= day); return { ...p, s: standing(r), first: r[0]?.date ?? '' }; });

// Weakest first, then longest overdue. A page you knew before the app, with no
// result yet, comes after okay and before strong.
const weight = p => p.s ? p.s.mistakes : 2.5;
const weakest = (a, b) => weight(b) - weight(a) || (a.s?.due ?? '').localeCompare(b.s?.due ?? '') || a.at - b.at;

// True from a break of 2+ days with nothing recited until a day ends with nothing overdue.
function catchingUp(list, day) {
  const days = new Set(list.flatMap(p => p.results.map(r => r.date)).filter(d => d < day));
  if (!days.size) return false;
  let gap = 0, behind = false;
  for (let d = [...days].sort()[0]; d < day; d = addDays(d, 1)) {
    if (!days.has(d)) { gap++; continue; }
    if (gap >= 2) behind = true;
    gap = 0;
    if (behind && !asOf(list, d).some(p => p.s && p.s.due <= d)) behind = false;
  }
  return behind || gap >= 2;
}

// What to recite on a day. Worked out from the days before it, so it can't change
// under you as you log. `needs` is what has to be logged for hifz to count that day:
// the new page and the last 7 (older pages are optional), or on a revision day, everything listed.
export function plan(data, day, { light = false } = {}) {
  const list = history(data), now = asOf(list, addDays(day, -1)), learnt = now.filter(p => p.s || p.known);
  const byNewest = [...learnt].sort((a, b) => b.first.localeCompare(a.first) || b.at - a.at);
  const recent = byNewest.slice(0, WINDOW).sort((a, b) => a.first.localeCompare(b.first) || a.at - b.at), inWindow = new Set(recent.map(p => p.id));
  const older = learnt.filter(p => !inWindow.has(p.id)), due = older.filter(p => !p.s || p.s.due <= day).sort(weakest);
  const next = now.find(p => !p.s && !p.known) ?? null, newest = byNewest[0]?.first ? byNewest[0] : null;
  const make = (why, sections, needs) => ({ type: why ? 'revision' : 'new', why, next, blockedBy: why === 'last' ? newest : null, sections: sections.filter(([, l]) => l.length), needs: needs ?? sections.flatMap(([, l]) => l).map(p => p.id), learnt: learnt.length, waiting: Math.max(0, due.length - OLD) });
  const last7 = [`Last ${recent.length === 1 ? 'page' : `${recent.length} pages`}`, recent], old = ['Older pages, weakest first', due.slice(0, OLD)];
  if (light) return make('umrah', [['Light revision', [...recent, ...due].sort(weakest).slice(0, LIGHT)]]);
  if (weekday(day) === 0 && learnt.length) return make('sunday', [['The week again', recent], ['Weak pages', older.filter(p => p.s?.grade === 'weak').sort(weakest)]]);
  if (newest?.s.mistakes >= 3) return make('last', [last7, old]);
  if (learnt.length && catchingUp(list, day)) return make('missed', [last7, old]);
  if (!next) return make('finished', [last7, old]);
  return make(null, [['New page', [next]], last7, ['Older pages (optional), weakest first', old[1]]], [next, ...recent].map(p => p.id));
}
export const planDone = (p, has) => p.needs.length > 0 && p.needs.every(id => has.has(id));

// The map: each page's standing today, results from today included.
export const map = (data, day) => asOf(history(data), day).map(({ results, ...p }) => ({ ...p, results, state: p.s ? p.s.grade : p.known ? 'known' : 'new' }));

// When a para would be finished at a page a day, Sundays off, if nothing holds it up.
export function finishBy(list, para, from) {
  const end = list.findLastIndex(p => p.para === para && p.state === 'new');
  if (end < 0) return null;
  let left = list.slice(0, end + 1).filter(p => p.state === 'new').length, d = from;
  for (;;) { if (weekday(d) !== 0 && !--left) return d; d = addDays(d, 1); }
}

// Sets a para's pages from its first and last page number. Extra pages are added at
// the end. Moving the first page shifts them all, keeping numbers you changed by hand.
export function setPages(old, para, first, last) {
  const mine = old.filter(p => p.para === para).sort((a, b) => a.n - b.n);
  const shift = mine.length ? first - mine[0].page : 0, moved = mine.map(p => ({ ...p, page: p.page + shift }));
  const keep = moved.filter(p => p.page <= last), cut = moved.filter(p => p.page > last);
  for (let n = (keep.at(-1)?.n ?? 0) + 1, page = (keep.at(-1)?.page ?? first - 1) + 1; page <= last; n++, page++) keep.push({ id: pageId(para, n), para, n, page, known: false });
  return { keep, cut };
}
