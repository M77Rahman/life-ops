import { addDays, daysBetween, mondayOf, weekday } from '../core/dates.js';
import { PRAYERS } from './day.js';

// Tap counters. One record per set per day: { id: 'date|dhikr|set', counts: { item: n } }.
// Every tap counts, past the target too. Each item: id, name, target, its Arabic
// (keys in texts.js), and where the practice or its count comes from.
const QULS = ['ikhlas', 'falaq', 'nas'], quls = ref => ({ id: 'quls', name: 'Ikhlas, Falaq and Nas', n: 3, text: QULS, from: [ref], hint: 'One tap each time you finish all three' });
const AFTER = [
  { id: 'astaghfirullah', name: 'Astaghfirullah', n: 3, text: ['istighfar'], from: ['muslim:591'] },
  { id: 'subhanallah', name: 'SubhanAllah', n: 33, text: ['tasbih'], from: ['muslim:596a'] },
  { id: 'alhamdulillah', name: 'Alhamdulillah', n: 33, text: ['tahmid'], from: ['muslim:596a'] },
  { id: 'allahuakbar', name: 'Allahu Akbar', n: 34, text: ['takbir'], from: ['muslim:596a'] },
  { id: 'kursi', name: 'Ayat al-Kursi', n: 1, text: ['kursi'], from: ['bulugh:2/220'] },
];
const DAILY = [
  { id: 'sayyid', name: 'Sayyid al-Istighfar', n: 1, text: ['sayyid'], from: ['bukhari:6306'] }, quls('abudawud:5082'),
  { id: 'bismillah', name: 'Bismillahilladhi la yadurru', n: 3, text: ['bismillah'], from: ['abudawud:5088'] },
];
export const SETS = [
  ...PRAYERS.map(([id, name]) => ({ id, title: `After ${name}`, items: AFTER })),
  { id: 'morning', title: 'Morning', items: DAILY }, { id: 'evening', title: 'Evening', items: DAILY },
  { id: 'any', title: 'Any time', items: [{ id: 'istighfar', name: 'Istighfar', n: 100, text: ['istighfar'], from: ['muslim:2702a'] }, { id: 'bihamdihi', name: 'SubhanAllahi wa bihamdihi', n: 100, text: ['bihamdihi'], from: ['bukhari:6405'] }] },
  { id: 'sleep', title: 'Before sleep', items: [
    { id: 'wudu', name: 'Wudu', n: 1, text: [], from: ['bukhari:247'] }, { id: 'kursi', name: 'Ayat al-Kursi', n: 1, text: ['kursi'], from: ['bukhari:5010'] },
    { id: 'baqarah', name: 'Last 2 ayat of al-Baqarah', n: 1, text: ['baqarah'], from: ['bukhari:5009'] }, quls('bukhari:5017')] },
];
export const getSet = id => SETS.find(s => s.id === id);
export const dhikrId = (day, set) => `${day}|dhikr|${set}`;
export const nextItem = (set, counts) => set.items.find(i => (counts?.[i.id] ?? 0) < i.n) ?? null;
export const doneItems = (set, counts) => set.items.filter(i => (counts?.[i.id] ?? 0) >= i.n).length;
// A point for each finished set; each of the two "any time" counters is its own.
export const dhikrPoints = sets => Object.entries(sets ?? {}).reduce((n, [id, counts]) => { const s = getSet(id); return s ? n + (id === 'any' ? doneItems(s, counts) : Number(!nextItem(s, counts))) : n; }, 0);

export const FRIDAY = [['friday|kahf', 'Surah al-Kahf'], ['friday|salawat', 'Salawat'], ['friday|ghusl', 'Ghusl'], ['sadaqah', 'Sadaqah']];
export const isFriday = day => weekday(day) === 5;

// Starter list for "one new Sunnah a week". Plain summaries of the linked hadith. Editable in the app.
export const SUNNAHS = [
  { id: 's1', text: 'Use the miswak', from: 'bukhari:887' }, { id: 's2', text: 'Spread salam', from: 'muslim:54a' },
  { id: 's3', text: 'Sleep in wudu, on your right side', from: 'bukhari:247' }, { id: 's4', text: 'Repeat the adhan after the muezzin', from: 'bukhari:611' },
  { id: 's5', text: 'Pray 2 rak’ahs when you enter the mosque, before sitting', from: 'bukhari:444' }, { id: 's6', text: 'Smile at people', from: 'tirmidhi:1956' },
  { id: 's7', text: 'Say Bismillah, eat with your right hand, from what’s nearest', from: 'bukhari:5376' }, { id: 's8', text: 'Pray 2 rak’ahs of Duha', from: 'muslim:720' },
  { id: 's9', text: 'Clear something harmful from the path', from: 'muslim:35b' }, { id: 's10', text: 'Fast on Monday and Thursday', from: 'tirmidhi:745' },
  { id: 's11', text: 'Dust off your bed before you lie down', from: 'bukhari:6320' }, { id: 's12', text: 'Visit someone who is ill', from: 'bukhari:5649' },
];
// This week's: the one you chose, or the next on the list you haven't had yet,
// starting over with the longest ago.
export function weekSunnah(list, weeks, monday) {
  const chosen = weeks.find(w => w.id === monday);
  if (chosen) return { ...chosen, chosen: true };
  const last = id => weeks.filter(w => w.focusId === id).reduce((a, w) => w.date > a ? w.date : a, '');
  const s = [...list].sort((a, b) => last(a.id).localeCompare(last(b.id)) || list.indexOf(a) - list.indexOf(b))[0];
  return s ? { focusId: s.id, text: s.text, from: s.from ?? null, chosen: false } : null;
}

export const LEARN = { times: 3, minutes: 20 };
export const learned = (logs, monday) => logs.filter(l => mondayOf(l.date) === monday && l.minutes >= LEARN.minutes).length;

// ---- fasting: { id: date, date, status: 'fasted' | 'missed', kind, reason, notes, for }
// A make-up fast points at the missed day it covers (`for`), and one that doesn't covers the oldest
// missed day before it. So what's owed is always worked out, never stored.
export const FAST_KINDS = [['ramadan', 'Ramadan'], ['sunnah', 'Sunnah'], ['makeup', 'Make-up'], ['other', 'Other']];
const byDate = (a, b) => a.date.localeCompare(b.date), missedFasts = fasts => fasts.filter(f => f.status === 'missed' && f.kind === 'ramadan').sort(byDate);
// Which missed day each make-up fast covers: its date -> the missed date.
export function covers(fasts) {
  const missed = missedFasts(fasts).map(f => f.date), pays = fasts.filter(f => f.status === 'fasted' && f.kind === 'makeup').sort(byDate), out = new Map(), paid = new Set();
  const link = (f, day) => { out.set(f.date, day); paid.add(day); };
  for (const f of pays) if (missed.includes(f.for) && !paid.has(f.for)) link(f, f.for);
  for (const f of pays) if (!out.has(f.date)) { const day = missed.find(d => d < f.date && !paid.has(d)); if (day) link(f, day); }
  return out;
}
export const fastsOwed = fasts => { const paid = new Set(covers(fasts).values()); return missedFasts(fasts).filter(f => !paid.has(f.date)); };

// ---- seasons: { kind: 'ramadan' | 'umrah', start, end, expected, khatms, mushafPages, asked, rituals }
export const RETURN_DAYS = 40;
const stays = s => s.kind === 'umrah' ? addDays(s.end, RETURN_DAYS) : s.end;
// The one that matters now: on now (from the night before), else the next, else the last.
export function current(seasons, kind, day) {
  const mine = seasons.filter(s => s.kind === kind).sort((a, b) => a.start.localeCompare(b.start));
  return mine.find(s => day >= addDays(s.start, -1) && day <= stays(s)) ?? mine.find(s => s.start > day) ?? mine.at(-1) ?? null;
}
export function phase(s, day) {
  const length = daysBetween(s.start, s.end) + 1;
  if (day < s.start) return { at: 'before', days: daysBetween(day, s.start), length };
  if (day <= s.end) return { at: 'during', day: daysBetween(s.start, day) + 1, length };
  const n = daysBetween(s.end, day);
  return s.kind === 'umrah' && n <= RETURN_DAYS ? { at: 'return', day: n, length } : { at: 'after', days: n, length };
}
export const inUmrah = (seasons, day) => seasons.some(s => s.kind === 'umrah' && day >= s.start && day <= s.end);
// Taraweeh starts the night before the first fast, and isn't prayed after the last one.
export const fastDay = (s, day) => day >= s.start && day <= s.end;
export const taraweehNight = (s, day) => day >= addDays(s.start, -1) && day < s.end;

// Pages towards this Ramadan's khatm goal. `pages(day)` is what was read on a day.
export function khatmGoal(s, pages, today) {
  if (!s.khatms || !s.mushafPages) return null;
  const total = s.khatms * s.mushafPages; let read = 0;
  for (let d = s.start; d <= s.end && d <= today; d = addDays(d, 1)) read += pages(d);
  const left = Math.max(0, total - read), from = today < s.start ? s.start : today, days = daysBetween(from, s.end) + 1;
  // What's read today still counts towards today, so the figure doesn't drop as you read.
  const now = today >= s.start && today <= s.end ? pages(today) : 0;
  return { total, read, left, perDay: left && days > 0 ? Math.ceil((left + now) / days) : 0 };
}

// Umrah steps, in the order of the linked hadith. `n` is a count to reach.
export const RITUALS = [
  { id: 'ghusl', text: 'Ghusl, then put on ihram', from: ['tirmidhi:830'] }, { id: 'miqat', text: 'Make your intention at the miqat', from: ['abudawud:1778', 'bukhari:1524'] },
  { id: 'talbiyah', text: 'Say the talbiyah', from: ['bukhari:1549'] }, { id: 'tawaf', text: 'Tawaf', n: 7, unit: 'rounds', from: ['bukhari:1645'] },
  { id: 'maqam', text: '2 rak’ahs behind Maqam Ibrahim', from: ['bukhari:1645'] }, { id: 'zamzam', text: 'Drink Zamzam', from: ['bukhari:1637'] },
  { id: 'sai', text: 'Sa’i, from Safa to Marwa', n: 7, unit: 'laps', from: ['bukhari:1645'] }, { id: 'hair', text: 'Shave or trim your hair', from: ['bukhari:1727'] },
];
export const DUAS = [
  { id: 'talbiyah', when: 'The talbiyah, in ihram', text: 'talbiyah', from: ['bukhari:1549'] }, { id: 'corners', when: 'Between the two corners, in tawaf', text: 'rabbana', from: ['abudawud:1892'] },
  { id: 'safaAyah', when: 'Coming up to Safa', text: 'safaAyah', from: ['muslim:1218a'] }, { id: 'safa', when: 'On Safa and Marwa, 3 times, with your own du’a between', text: 'safa', from: ['abudawud:1905'] },
];
export const RETURN_PLAN = [{ id: 'r1', text: 'Five salah' }, { id: 'r2', text: 'A page of Quran' }, { id: 'r3', text: 'Morning and evening dhikr' }];
export function returnProgress(s, items, days, day) {
  const full = d => items.length > 0 && items.every(i => days.get(d)?.back?.has(i.id)); let done = 0;
  for (let n = 1, d = addDays(s.end, 1); n <= RETURN_DAYS && d <= day; n++, d = addDays(d, 1)) if (full(d)) done++;
  return done;
}
