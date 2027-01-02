import { addDays, isTime, localDay, localTime } from '../core/dates.js';
import { timesFor, showTime } from '../core/prayer.js';
import { sameValue, uid } from '../core/util.js';
import { at } from './day.js';

// The rules for waking and winding down. All editable in the app.
export const TIMES = { beforeSunrise: 35, earliest: '05:30', getUp: '08:30', checklist: '22:15', asleep: '23:00' };
export function readTimes(v) {
  const t = k => isTime(v?.[k]) ? v[k] : TIMES[k], n = v?.beforeSunrise;
  return { beforeSunrise: Number.isInteger(n) && n >= 0 && n <= 120 ? n : TIMES.beforeSunrise, earliest: t('earliest'), getUp: t('getUp'), checklist: t('checklist'), asleep: t('asleep') };
}

// When to get up on a day: 35 minutes before sunrise. When that's before 05:30, wake then
// for Fajr, sleep again, and get up at the template's time. "Must be up by" always wins.
// { up, fajr, sunrise, must }: `fajr` is only there when you go back to sleep after it.
export function wake(day, plan, times, prayerSettings) {
  const { sunrise } = timesFor(day, prayerSettings), first = showTime(new Date(sunrise - times.beforeSunrise * 60000)), must = plan?.mustBeUpBy ?? null;
  const out = (up, fajr = null) => ({ up, fajr, sunrise: showTime(sunrise), must: up === must });
  if (must && must <= first) return out(must);
  if (first >= times.earliest) return out(first);
  const later = plan?.getUp ?? times.getUp;
  return out(must && must < later ? must : later, first);
}

// Tonight's checklist time and when to be asleep. If Isha comes in later than the
// checklist, both move later with it.
export function night(day, times, prayerSettings) {
  const on = t => at(t < '12:00' ? addDays(day, 1) : day, t), { isha } = timesFor(day, prayerSettings), planned = on(times.checklist);
  const from = isha > planned ? isha : planned;
  return { from, asleep: new Date(+on(times.asleep) + (from - planned)), late: isha > planned, isha };
}
export const NIGHT = [
  ['pray', 'Pray if not done'], ['stretch', 'Stretch'], ['pushups', 'Push-ups'], ['toilet', 'Toilet'], ['teeth', 'Teeth and miswak'], ['wudu', 'Wudu'], ['skin', 'Skincare'],
  ['read', 'Read'], ['journal', 'Journal and plan tomorrow'], ['alarm', 'Set your alarm'], ['phone', 'Phone across the room'], ['adhkar', 'Sleep adhkar'],
].map(([id, text]) => ({ id, text }));
export const nightItem = id => `night|${id}`;

// ---- day templates ----
export const fromTemplate = t => ({ templateId: t.id, templateName: t.name, kind: t.kind, mustBeUpBy: t.mustBeUpBy ?? null, getUp: t.getUp ?? null, blocks: t.blocks.map(b => ({ ...b, id: uid() })) });
const plain = blocks => blocks.map(({ id, ...b }) => b);
// True if a planned day has blocks you'd lose by setting another template.
export const changedByHand = (plan, templates) => !!plan?.blocks?.length && !sameValue(plain(plan.blocks), plain(templates.find(t => t.id === plan.templateId)?.blocks ?? []));
// Days planned before wake times were kept with them look theirs up in the template.
export const withTimes = (plan, templates) => { const t = plan && plan.kind === undefined && templates.find(t => t.id === plan.templateId); return t ? { ...plan, kind: t.kind, mustBeUpBy: t.mustBeUpBy ?? null, getUp: t.getUp ?? null } : plan ?? null; };

// ---- sleep: { id: date, date, bed, up }, real moments, kept under the day you wake up ----
const HOUR = 36e5, LONGEST = 20 * HOUR;
export const nightOf = now => now.getHours() < 12 ? localDay(now) : addDays(localDay(now), 1);
export const openNight = (sleep, now) => sleep.find(s => s.bed && !s.up && now - new Date(s.bed) >= 0 && now - new Date(s.bed) < LONGEST) ?? null;
// The day "I'm up" belongs to: the night you're in, or today if you didn't log going to bed.
export const upDay = (sleep, now) => openNight(sleep, now)?.id ?? localDay(now);
export const inBed = s => { const ms = s?.bed && s?.up ? new Date(s.up) - new Date(s.bed) : null; return ms > 0 && ms < LONGEST ? ms : null; };
export const hours = ms => { const m = Math.round(ms / 60000), h = Math.floor(m / 60), r = m % 60; return r ? `${h} hr ${r} min` : `${h} hr`; };
export function averageNights(sleep, last, days = 7) {
  const l = sleep.filter(s => s.date > addDays(last, -days) && s.date <= last).map(inBed).filter(Boolean);
  return { nights: l.length, ms: l.length ? l.reduce((a, b) => a + b, 0) / l.length : null };
}
// The average time on the clock, for 'bed' or 'up', in minutes after midnight. Bedtimes after
// midnight carry on from the evening, so 23:30 and 00:30 average to 24:00.
export function averageClock(sleep, last, kind, days = 7) {
  const l = sleep.filter(s => s[kind] && s.date > addDays(last, -days) && s.date <= last).map(s => { const [h, m] = localTime(new Date(s[kind])).split(':').map(Number); return h * 60 + m + (kind === 'bed' && h < 12 ? 1440 : 0); });
  return { nights: l.length, at: l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : null };
}
export const clockAt = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
// What you typed as real moments. A bedtime from noon on is the evening before. A time you
// didn't change keeps its exact moment.
export function sleepTimes(date, bed, up, old) {
  const keep = (iso, t, day) => !t ? null : iso && localTime(new Date(iso)) === t && localDay(new Date(iso)) === day ? iso : at(day, t).toISOString();
  return { bed: keep(old?.bed, bed, bed >= '12:00' ? addDays(date, -1) : date), up: keep(old?.up, up, date) };
}

// What Today should offer: "I'm up" in the morning, the checklist at night, or nothing.
export function moment(now, sleep, tonight) {
  const open = openNight(sleep, now), t = localTime(now);
  if (open) return now - new Date(open.bed) >= 3 * HOUR ? 'up' : 'asleep';
  if (t >= '03:00' && t < '14:00' && !sleep.find(s => s.id === localDay(now))?.up) return 'up';
  return now >= tonight.from && !sleep.some(s => s.id === nightOf(now) && s.bed) ? 'night' : null;
}
