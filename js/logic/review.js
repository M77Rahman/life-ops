import { addDays, askedWeek, daysBetween, formatDay, mondayOf, weekday } from '../core/dates.js';
import { plural } from '../core/util.js';
import { PRAYERS } from './day.js';
import { byDay, complete, prayed, broke, streak } from './deen.js';
import { GRADES, grade, history, readHifz } from './hifz.js';
import { MAIN, bestOf, finished, inRamadan, kg, lift, nameOf, past, planOn, thisWeek, weekTarget } from './gym.js';
import { average, one, stretchDays, streak as inARow } from './body.js';
import { clean, cleanFrom, cleanOn, doneDays, going, hm, isDaily, promisesBetween, resisted, run, screenBetween, screenPlan, wasOn } from './habits.js';
import { averageClock, averageNights, clockAt, hours, inBed } from './routine.js';
import { DEEP_WEEK, LEARNING, deepWeek, learning } from './mind.js';
import { exact, pounds, week as spending } from './money.js';

// The Sunday review looks at Monday to Sunday. Nothing here is a new sum: every number comes from
// the same function its own section uses, and is worked out again each time, never saved. A week
// with nothing logged has no number (`n: null`), which is never the same thing as zero.

// ---- what's saved ----
// weeklyReviews { id: 'monday|week', date: monday, kind: 'week', worked, slipped, win, area, weakness, moved, doneOn }
// changes { id: 'monday|change|1', week: monday it's for, date: the day you chose, time, text, system, result, note }
export const reviewId = monday => `${monday}|week`, changeId = (monday, n) => `${monday}|change|${n}`;
export const MOST = 2, RESULTS = [['done', 'Did it'], ['partly', 'Partly'], ['no', 'Didn’t']];
export const changesFor = (changes, monday) => changes.filter(c => c.week === monday).sort((a, b) => a.id.localeCompare(b.id));
export const freeChange = (changes, monday) => [1, 2].map(n => changeId(monday, n)).find(id => !changes.some(c => c.id === id)) ?? null;
export const weeksOnly = reviews => reviews.filter(r => r.kind === 'week').sort((a, b) => b.date.localeCompare(a.date));

// The week that's waiting for a review: this one on Sunday, or last week until Wednesday.
export const reviewDue = (reviews, today) => { const m = askedWeek(today); return m && !reviews.some(r => r.id === reviewId(m)) ? m : null; };
// A week can be reviewed from its Sunday on, however late.
export const canReview = (monday, today) => addDays(monday, 6) <= today;
// The newest week that trends count: this one from Sunday, otherwise last week.
export const lastWeek = today => weekday(today) === 0 ? mondayOf(today) : addDays(mondayOf(today), -7);
export const weekName = (monday, today) => { const end = addDays(monday, 6), year = monday.slice(0, 4) !== today.slice(0, 4) || end.slice(0, 4) !== today.slice(0, 4), f = (d, y) => formatDay(d, { day: 'numeric', month: 'short', ...(y && { year: 'numeric' }) }); return `${f(monday, year && monday.slice(0, 4) !== end.slice(0, 4))} to ${f(end, year)}`; };

// ---- the same weakness, week after week ----
export const AREAS = [['salah', 'Salah'], ['quran', 'Quran'], ['hifz', 'Hifz'], ['gym', 'Gym'], ['food', 'Food'], ['sleep', 'Sleep'], ['screen', 'Screen Time'], ['urges', 'Urges'], ['habits', 'Habits'], ['learning', 'Learning'], ['deep', 'Deep work'], ['career', 'Career work'], ['spending', 'Spending'], ['other', 'Something else']];
export const areaName = id => AREAS.find(([k]) => k === id)?.[1] ?? null;
export const SYSTEM = 3;
// "Something else" is only the same when its words are.
const words = t => (t ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const weak = r => !r?.area ? null : r.area !== 'other' ? r.area : words(r.weakness) ? `other|${words(r.weakness)}` : null;
// How many weeks running, up to and including this one. A week with no review ends it.
export function sameWeakness(reviews, monday, now) {
  const key = weak(now ?? reviews.find(r => r.id === reviewId(monday))); let n = 0;
  if (key) for (let m = monday; m === monday || weak(reviews.find(r => r.id === reviewId(m))) === key; m = addDays(m, -7)) n++;
  return n;
}

// ---- everything the numbers need, gathered once ----
export const STORES = ['salah', 'quranLog', 'ticks', 'hifzPages', 'hifzReviews', 'gymSessions', 'gymSets', 'gymPlans', 'gymBlocks', 'seasons', 'measures', 'habits', 'urges', 'screenTime', 'sleep', 'focusSessions', 'transactions', 'dayPlans', 'weeklyReviews'];
export function gather(raw) {
  const d = Object.fromEntries(STORES.map(s => [s, raw[s] ?? []])), sessions = [...d.gymSessions].sort((a, b) => b.date.localeCompare(a.date) || (b.startedAt ?? '').localeCompare(a.startedAt ?? '')), done = sessions.filter(finished);
  return {
    ...d, screenStart: raw.screenStart ?? null, days: byDay({ salah: d.salah, quran: d.quranLog, ticks: d.ticks }), done: doneDays(d.ticks),
    pages: history({ pages: d.hifzPages, reviews: d.hifzReviews, order: readHifz(raw.hifz).order }),
    lifts: d.gymPlans.length || done.length ? MAIN.map(id => { const list = past(done, d.gymSets, id); return { id, list, body: list.length > 0 && list.every(p => !bestOf([p])?.weight), name: today => nameOf({ sessions, plan: planOn(d.gymPlans, d.gymBlocks, d.seasons, today) }, id) }; }) : [],
  };
}

// One week, as far as it's gone. `last` is its last finished day: today isn't over yet.
export function weekAt(monday, today) {
  const sunday = addDays(monday, 6), over = sunday < today, end = over ? sunday : today;
  return { monday, sunday, end, over, last: over ? sunday : addDays(today, -1), days: daysBetween(monday, end) + 1 };
}
const each = (from, to) => { const l = []; for (let d = from; d <= to; d = addDays(d, 1)) l.push(d); return l; };
const inside = (rows, w) => rows.filter(r => r.date >= w.monday && r.date <= w.end);
const of = (part, whole) => ({ n: whole ? part / whole * 100 : null, text: `${part} of ${whole}` });
const percent = n => `${Math.round(n)}%`, tenth = n => Math.round(n * 10) / 10, count = (word, many) => n => plural(tenth(n), word, many);

// ---- the scoreboard ----
// read(d, week) gives { n, text, detail }: `n` is the number a trend follows, or null for no data.
// `show` writes an average of `n`. `better` is 1 if higher is better, -1 if lower is, 0 if neither.
// `since` is the day of your first entry, for what you count rather than measure: in a trend, a week after
// it with nothing in it is a real zero. Without `since`, or before it, an empty week is left out.
const earliest = rows => rows.reduce((a, r) => !a || r.date < a ? r.date : a, null);
const liftMeasure = (id, name) => ({
  id, name, group: 'Body', better: 1, to: `body/lift/${id}`, lift: true,
  title: (d, today) => { const t = d.lifts.find(l => l.id === id)?.name(today); return !t || t === 'Exercise' ? name : t; },
  show: (n, d) => d.lifts.find(l => l.id === id)?.body ? plural(tenth(n), 'rep') : kg(tenth(n)),
  read(d, w) {
    const l = d.lifts.find(l => l.id === id), top = l && bestOf(l.list.filter(p => p.date >= w.monday && p.date <= w.end)); if (!top) return null;
    const old = bestOf(l.list.filter(p => p.date < w.monday)), best = !old || top.weight > old.weight || top.weight === old.weight && top.reps > old.reps;
    return { n: l.body ? top.reps : top.weight, text: lift(top.weight, top.reps), best, detail: [best ? old ? `New best. It was ${lift(old.weight, old.reps)}` : 'First time logged' : `Best ${lift(old.weight, old.reps)}`] };
  },
});
export const MEASURES = [
  { id: 'salah', group: 'Deen', title: 'Salah', to: 'deen', better: 1, show: percent, read(d, w) {
    const all = each(w.monday, w.end).map(day => [day, d.days.get(day)?.salah ?? {}]), logged = all.flatMap(([, s]) => PRAYERS.map(([p]) => s[p]).filter(Boolean)); if (!logged.length) return null;
    const n = f => logged.filter(f).length, gaps = all.filter(([day]) => day <= w.last).reduce((t, [, s]) => t + PRAYERS.filter(([p]) => !s[p]).length, 0);
    return { ...of(n(prayed), logged.length), detail: [n(s => s.status === 'jamaat') && `${n(s => s.status === 'jamaat')} in jamaat`, n(s => s.status === 'late') && `${n(s => s.status === 'late')} late`, n(broke) && `${n(broke)} missed`, gaps && `${gaps} not logged`] };
  } },
  { id: 'quran', group: 'Deen', title: 'Quran', to: 'deen/quran', better: 1, show: count('page'), read(d, w) {
    const all = each(w.monday, w.end).map(day => d.days.get(day)).filter(Boolean), read = all.filter(x => x.pages > 0), pages = read.reduce((n, x) => n + x.pages, 0), heard = all.reduce((n, x) => n + x.listened, 0);
    return pages || heard ? { n: pages || null, text: plural(pages, 'page'), detail: [read.length && `on ${plural(read.length, 'day')}`, heard && `listened ${plural(heard, 'time')}`] } : null;
  } },
  { id: 'hifz', group: 'Deen', title: 'Hifz', to: 'deen/hifz', better: 1, show: count('day'), read(d, w) {
    const days = each(w.monday, w.end).filter(day => d.days.get(day)?.hifz).length, got = inside(d.hifzReviews, w), fresh = d.pages.filter(p => !p.known && p.results[0]?.date >= w.monday && p.results[0].date <= w.end).length; if (!days && !got.length) return null;
    return { n: days, text: plural(days, 'day'), detail: [fresh && plural(fresh, 'new page'), ...Object.entries(GRADES).map(([k, t]) => { const n = got.filter(r => grade(r.mistakes) === k).length; return n && `${n} ${t.toLowerCase()}`; })] };
  } },
  { id: 'gym', group: 'Body', title: 'Gym sessions', to: 'body/history', better: 1, show: count('session'), since: d => earliest(d.gymSessions.filter(finished)), read(d, w) {
    const n = thisWeek(d.gymSessions, w.end), plan = planOn(d.gymPlans, d.gymBlocks, d.seasons, w.end), target = plan && weekTarget(plan, inRamadan(d.seasons, w.end));
    return n ? { n, text: target ? `${n} of ${target}` : plural(n, 'session'), detail: [] } : target ? { n: null, detail: [`Your target is ${target}`] } : null;
  } },
  { id: 'weight', group: 'Body', title: 'Average weight', to: 'body/weight', better: 0, show: n => `${one(n)} kg`, read(d, w) {
    const a = average(d.measures, 'weight', w.end, w.days); return a.n ? { n: a.value, text: `${one(a.value)} kg`, detail: [`from ${plural(a.n, 'morning')}`] } : null;
  } },
  liftMeasure('bench', 'Bench press'), liftMeasure('squat', 'Squat'), liftMeasure('pull-up', 'Pull-up'), liftMeasure('ohp', 'Overhead press'),
  // A habit is clean on a finished day unless you logged that you gave in, so a slip today counts now.
  // One you've since stopped still counts for the days it was on.
  { id: 'clean', group: 'Habits', title: 'Clean days', to: 'habits', better: 1, show: percent, read(d, w) {
    const rows = d.habits.filter(h => !isDaily(h)).map(h => { const slips = new Set(d.urges.filter(u => u.habitId === h.id && u.result === 'gave').map(u => u.date)), on = each(w.monday, w.end).filter(x => cleanOn(h, x) && (x <= w.last || slips.has(x))); return { h, on: on.length, clean: on.filter(x => !slips.has(x)).length }; }).filter(r => r.on), sum = k => rows.reduce((n, r) => n + r[k], 0);
    return rows.length ? { ...of(sum('clean'), sum('on')), detail: rows.length > 1 ? rows.map(r => `${r.h.name} ${r.clean} of ${r.on}`) : [] } : null;
  } },
  { id: 'urges', group: 'Habits', title: 'Urges beaten', to: 'habits/urges', better: 1, show: percent, read(d, w) {
    const r = resisted(inside(d.urges, w)); return r.all ? { ...of(r.beat, r.all), detail: [] } : null;
  } },
  { id: 'screen', group: 'Habits', title: 'Screen Time', to: 'habits/screen-time', better: -1, show: n => hm(Math.round(n)), read(d, w) {
    const s = screenBetween(d.screenTime, w.monday, w.end), target = screenPlan(d.screenTime, d.screenStart, w.end)?.target; if (s.average === null) return null;
    return { n: s.average, text: hm(s.average), detail: [`a day, from ${plural(s.days, 'day')}`, target && `target ${hm(target)}`, s.overrides && plural(s.overrides, 'override')] };
  } },
  { id: 'promises', group: 'Habits', title: 'Promises kept', to: 'habits', better: 1, show: percent, read(d, w) {
    const daily = d.habits.filter(isDaily), p = promisesBetween(d.habits, d.done, w.monday, w.last), days = each(w.monday, w.last).filter(x => daily.some(h => wasOn(h, d.done.get(h.id), x))), blank = days.filter(x => !daily.some(h => d.done.get(h.id)?.has(x))).length;
    return !p.due || blank === days.length ? null : { n: p.percent, text: `${p.percent}%`, detail: [`${p.kept} of ${p.due} habits`, blank && `nothing ticked on ${plural(blank, 'day')}`] };
  } },
  { id: 'bed', group: 'Sleep', title: 'Went to bed', to: 'routine/sleep', better: -1, show: n => clockAt(Math.round(n)), read(d, w) { const a = averageClock(d.sleep, w.end, 'bed', w.days); return a.nights ? { n: a.at, text: clockAt(a.at), detail: [`on average, from ${plural(a.nights, 'night')}`] } : null; } },
  { id: 'up', group: 'Sleep', title: 'Got up', to: 'routine/sleep', better: 0, show: n => clockAt(Math.round(n)), read(d, w) { const a = averageClock(d.sleep, w.end, 'up', w.days); return a.nights ? { n: a.at, text: clockAt(a.at), detail: [`on average, from ${plural(a.nights, 'morning')}`] } : null; } },
  { id: 'sleep', group: 'Sleep', title: 'Time in bed', to: 'routine/sleep', better: 1, show: hours, read(d, w) { const a = averageNights(d.sleep, w.end, w.days); return a.nights ? { n: a.ms, text: hours(a.ms), detail: [`a night, from ${plural(a.nights, 'night')}`] } : null; } },
  { id: 'learning', group: 'Mind', title: 'Learning', to: 'mind/learning', better: 1, show: n => hm(Math.round(n)), since: d => earliest(d.focusSessions.filter(s => s.kind === 'learning' && s.minutes)), read(d, w) {
    const x = learning(d.focusSessions, w.end); return x.minutes ? { n: x.minutes, text: hm(x.minutes), detail: [`${plural(x.days, 'day')} of ${LEARNING} minutes or more`] } : null;
  } },
  { id: 'deep', group: 'Mind', title: 'Deep work', to: 'mind/deep', better: 1, show: count('session'), since: d => earliest(d.focusSessions.filter(s => s.kind === 'deep' && s.minutes)), read(d, w) {
    const x = deepWeek(d.focusSessions, w.end); return x.full || x.minutes ? { n: x.full, text: plural(x.full, 'session'), detail: [`${hm(x.minutes)} in all`, `aim for ${DEEP_WEEK.join(' to ')}`] } : null;
  } },
  { id: 'spending', group: 'Money', title: 'Spending', to: 'money/review', better: 0, show: n => pounds(Math.round(n)), read(d, w) {
    const s = spending(d.transactions, w.monday); return s.txs.some(t => t.kind === 'spend') ? { n: s.spent, text: exact(s.spent), detail: [s.usual !== null && `a usual week is ${pounds(s.usual)}`] } : null;
  } },
];
export const GROUPS = [...new Set(MEASURES.map(m => m.group))];
export const titleOf = (m, d, today) => typeof m.title === 'function' ? m.title(d, today) : m.title;
const NONE = { n: null, text: null, detail: [] };
export const reading = (m, d, monday, today) => { const r = m.read(d, weekAt(monday, today)) ?? NONE; return { ...r, text: r.n === null ? null : r.text, detail: r.detail.filter(Boolean) }; };
// Every number for a week, each with the week before it.
export const scoreboard = (d, monday, today) => MEASURES.map(m => ({ m, ...reading(m, d, monday, today), before: reading(m, d, addDays(monday, -7), today).text }));
export const anything = board => board.some(r => r.n !== null);

// ---- 4 and 12 week trends ----
// The average of the weeks that have a number, next to the same for the weeks before those. For gym,
// learning and deep work an empty week counts as zero, but only after the first entry.
export const SPANS = [4, 12];
export function trend(m, d, today, weeks) {
  const last = lastWeek(today), since = m.since?.(d), zero = monday => since && addDays(monday, 6) >= since ? { n: 0, text: m.show(0, d) } : null;
  const list = Array.from({ length: weeks * 2 }, (_, i) => { const monday = addDays(last, -7 * (weeks * 2 - 1 - i)), r = reading(m, d, monday, today); return { monday, ...r, ...(r.n === null && zero(monday)) }; });
  const mean = l => { const g = l.filter(x => x.n !== null); return { weeks: g.length, n: g.length ? g.reduce((t, x) => t + x.n, 0) / g.length : null }; };
  const now = mean(list.slice(weeks)), before = mean(list.slice(0, weeks)), text = x => x.n === null ? null : m.show(x.n, d), way = now.n === null || before.n === null || text(now) === text(before) ? 0 : Math.sign(now.n - before.n);
  return { list: list.slice(weeks), now: { ...now, text: text(now) }, before: { ...before, text: text(before) }, way, good: way * m.better || 0 };
}

// ---- streaks: now, and the best there's been ----
export function streaks(d, today) {
  const core = streak(d.days, today), stretch = inARow(stretchDays(d.ticks), today), daily = d.habits.filter(h => isDaily(h) && going(h)), bad = d.habits.filter(h => !isDaily(h) && !h.archived && cleanFrom(h) <= today);
  return [
    { id: 'core', title: 'Salah, Quran and hifz', to: 'deen', now: core.current, best: core.best },
    { id: 'stretch', title: 'Stretch', to: 'body/stretch', now: stretch.current, best: stretch.best },
    ...daily.map(h => { const r = run(h, d.done.get(h.id), today); return { id: h.id, title: h.name, to: `habits/habit/${h.id}`, now: r.run, best: r.best }; }),
    ...bad.map(h => { const c = clean(h, d.urges, today); return { id: h.id, title: h.name, to: `habits/habit/${h.id}`, now: c.current, best: c.best, clean: true }; }),
  ].filter(s => s.best || s.clean);
}

// ---- patterns: plain counts from the last 12 weeks, once there are 4 weeks to count ----
// Each row is `n` of `of`, counting only days with something logged. They show what happened
// together, not what caused it.
export const ENOUGH = 4, WINDOW = 12, LONG = 7;
const late = s => s.status === 'late' || broke(s), top = (rows, f, n = 3) => { const m = new Map(); for (const r of rows) { const k = f(r); if (k) m.set(k, (m.get(k) ?? 0) + 1); } return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n); };
const partOfDay = u => { const h = new Date(u.startedAt).getHours(); return h < 5 || h >= 22 ? 'Night, 22:00 to 05:00' : h < 12 ? 'Morning, 05:00 to 12:00' : h < 17 ? 'Afternoon, 12:00 to 17:00' : 'Evening, 17:00 to 22:00'; };
export function patterns(d, today) {
  const end = addDays(today, -1), from = addDays(lastWeek(today), -7 * (WINDOW - 1)), daily = d.habits.filter(isDaily), plans = new Map(d.dayPlans.map(p => [p.date, p.kind])), nights = new Map(d.sleep.map(s => [s.date, inBed(s)]));
  const days = each(from, end).map(day => {
    const x = d.days.get(day), due = daily.filter(h => wasOn(h, d.done.get(h.id), day)), kept = due.filter(h => d.done.get(h.id)?.has(day)).length, ms = nights.get(day) ?? null, kind = plans.get(day);
    return { day, x, fajr: x?.salah.fajr ?? null, every: kept ? kept === due.length : null, core: x && (PRAYERS.some(([p]) => x.salah[p]) || x.pages > 0 || x.hifz) ? complete(x) : null, slept: ms === null ? null : ms >= LONG * 36e5 ? 0 : 1, kind: kind === 'work' ? 0 : kind === 'off' ? 1 : null };
  });
  const split = (id, title, names, side, ok) => { const l = days.filter(x => side(x) !== null && ok(x) !== null); return { id, title, days: l.map(x => x.day), rows: names.map((label, i) => ({ label, n: l.filter(x => side(x) === i && ok(x)).length, of: l.filter(x => side(x) === i).length })) }; };
  const BED = [`${LONG} hours or more in bed`, `Under ${LONG} hours in bed`], KIND = ['Work days', 'Days off'], fajr = x => x.fajr ? !late(x.fajr) : null, every = x => x.every, core = x => x.core, slept = x => x.slept, kind = x => x.kind;
  const urges = d.urges.filter(u => u.date >= from && u.date <= end && u.result), urge = (id, title, f) => ({ id, title, days: urges.map(u => u.date), rows: top(urges, f).map(([label, n]) => ({ label, n, of: urges.length })) });
  const salah = days.filter(x => x.x && PRAYERS.some(([p]) => x.x.salah[p])), reviews = weeksOnly(d.weeklyReviews).filter(r => r.date >= from && r.area);
  return [
    split('fajr-sleep', 'Fajr on time', BED, slept, fajr), split('habits-sleep', 'Every habit done', BED, slept, every), split('core-kind', 'Salah, Quran and hifz all done', KIND, kind, core), split('habits-kind', 'Every habit done', KIND, kind, every),
    { id: 'prayers', title: 'Prayers late or missed', days: salah.map(x => x.day), rows: PRAYERS.map(([p, label]) => { const l = salah.map(x => x.x.salah[p]).filter(Boolean); return { label, n: l.filter(late).length, of: l.length }; }) },
    split('core-day', 'Salah, Quran and hifz all done', ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'], x => (weekday(x.day) + 6) % 7, core),
    urge('urge-trigger', 'What sets off urges', u => u.trigger), urge('urge-place', 'Where urges happen', u => u.place), urge('urge-time', 'When urges happen', partOfDay),
    { id: 'weakness', title: 'Your biggest weakness', unit: 'reviews', days: reviews.map(r => r.date), rows: top(reviews, r => r.area === 'other' ? r.weakness?.trim() || null : areaName(r.area)).map(([label, n]) => ({ label, n, of: reviews.length })) },
  ].map(({ days, ...p }) => { const weeks = new Set(days.map(mondayOf)).size; return { ...p, rows: p.rows.filter(r => r.of), weeks, ready: weeks >= ENOUGH }; });
}
