import { addDays, daysBetween, isDay } from '../core/dates.js';

// Islamic dates, worked out and never written from memory.
//
// MONTHS: the length of every month in the Umm al-Qura calendar (Saudi Arabia's civil calendar), from
// 1446 to 1500. Three hex digits a year, one bit a month, 1 = 30 days. Cut by script from the tables in
// the "hijridate" package 2.8.0 (MIT), which come from the printed calendars. Checked against the rule
// behind the calendar (new moon before sunset in Makkah, and the moon setting after the sun) with an
// astronomy library: 921 of 924 months from 1423 to 1499 agree. The calendar built into browsers isn't
// used: from 1451 (spring 2029) about a third of its months start a day late.
const FIRST = 1446, FIRST_DAY = '2024-07-07';
const MONTHS = '764baa5b52b6a56d2ae9572a75535a95d49ba4dd26d535aaaad4b6a57527a95b4ab5536c9ae4b6a96b4ada55d25d92dc96d4ad6556d2b693749b64d72ab54b6a5752b6956b2ad94dc95d4aea56caad5556c97';
const starts = [];
for (let i = 0, day = FIRST_DAY; i < MONTHS.length / 3 * 12; i++) { starts.push(day); day = addDays(day, parseInt(MONTHS.slice(Math.floor(i / 12) * 3, Math.floor(i / 12) * 3 + 3), 16) >> (11 - i % 12) & 1 ? 30 : 29); }
export const YEARS = [FIRST, FIRST + starts.length / 12 - 1];

// The day a date in the Islamic calendar falls on, or null outside the table. The Islamic day starts at sunset the evening before.
export function fromHijri(year, month, day) { const first = starts[(year - FIRST) * 12 + month - 1]; return first ? addDays(first, day - 1) : null; }

// Which day of the Islamic year each one is: Muslim Hands' UK calendar (1 and 10 Muharram, 9 and 10
// Dhul Hijjah) and Islamic Relief USA's (1 Shawwal, 9 and 10 Dhul Hijjah). Ramadan is the month itself.
// `on` = shown until you switch it off. `names`/`loose` find a date you added yourself for the same thing.
export const OCCASIONS = [
  { id: 'ramadan', title: 'Ramadan begins', hijri: '1 Ramadan', month: 9, day: 1, on: true, names: /^((start|first day) of )?ramad[ah]+n( (begins|starts))?$/i, loose: /^(?!.*(eid|night|ten|end|last)).*ramad/i },
  { id: 'fitr', title: 'Eid al-Fitr', hijri: '1 Shawwal', month: 10, day: 1, on: true, names: /^eid[ -]?[aeu]l[ -]?fitr$/i, loose: /fitr/i },
  { id: 'hijjah', title: 'Dhul Hijjah begins', hijri: '1 Dhul Hijjah', month: 12, day: 1, on: false, names: /^dhul[ -]?hijjah( (begins|starts))?$/i, loose: /hijj/i },
  { id: 'arafah', title: 'Day of Arafah', hijri: '9 Dhul Hijjah', month: 12, day: 9, on: true, names: /^(day of )?arafah?( day)?$/i, loose: /arafa/i },
  { id: 'adha', title: 'Eid al-Adha', hijri: '10 Dhul Hijjah', month: 12, day: 10, on: true, names: /^eid[ -]?[aeu]l[ -]?adha$/i, loose: /adha/i },
  { id: 'newyear', title: 'Islamic new year', hijri: '1 Muharram', month: 1, day: 1, on: false, names: /^(islamic|hijri) new year$/i, loose: /new year|^1 muharram/i },
  { id: 'ashura', title: 'Ashura', hijri: '10 Muharram', month: 1, day: 10, on: false, names: /^(day of )?ashura$/i, loose: /ashura/i },
];
export const HIJRI_SOURCES = [
  { name: 'Umm al-Qura calendar, Utrecht University', url: 'https://webspace.science.uu.nl/~gent0113/islam/ummalqura_principal.htm' },
  { name: 'Muslim Hands UK calendar', url: 'https://muslimhands.org.uk/_ui/uploads/t0stm9/Calendar_UK.pdf' },
  { name: 'Islamic Relief USA calendar', url: 'https://irusa.org/hijri-calendar/' },
];
const NEAR = 15; // a date of yours this close to the estimate is the same occasion
export const occasionOf = d => OCCASIONS.find(o => d.occasion ? o.id === d.occasion : (d.kind === 'islamic' ? o.loose : o.names).test(d.title.trim()))?.id ?? null;

// Every occasion from `from` to `to`, each with the best date there is for it:
//   the Ramadan dates you set in Deen, then a date you typed yourself, then the estimate.
// `used` = the ids of your own dates that took an estimate's place.
export function occasions({ dates, seasons = [], on = {} }, from, to) {
  const list = [], used = new Set(), mine = dates.filter(d => isDay(d.date)).map(d => [occasionOf(d), d]).filter(([o]) => o);
  for (let year = YEARS[0]; year <= YEARS[1]; year++) for (const o of OCCASIONS) {
    const estimate = fromHijri(year, o.month, o.day), off = d => Math.abs(daysBetween(d, estimate));
    if (estimate < addDays(from, -NEAR) || estimate > addDays(to, NEAR)) continue;
    const own = mine.filter(([id, d]) => id === o.id && off(d.date) <= NEAR && !used.has(d.id)).sort(([, a], [, b]) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '') || off(a.date) - off(b.date)).map(([, d]) => d);
    for (const d of own) used.add(d.id);
    const ramadan = seasons.find(s => s.kind === 'ramadan' && off(o.id === 'fitr' ? addDays(s.end, 1) : s.start) <= NEAR), season = o.id === 'ramadan' ? ramadan : o.id === 'fitr' && !own.length ? ramadan : null;
    if (on[o.id] === false || (!o.on && !on[o.id] && !own.length)) continue;
    const id = `islamic|${year}|${o.id}`, date = season ? o.id === 'fitr' ? addDays(season.end, 1) : season.start : own[0]?.date ?? estimate;
    if (date >= from && date <= to) list.push({ id, occasion: o.id, title: o.title, hijri: `${o.hijri} ${year}`, date, estimate, own: season ? null : own[0] ?? null, by: season ? 'deen' : own.length ? 'you' : 'sum', expected: season ? !!season.expected : own.length ? !!own[0].expected : true });
  }
  return { list: list.sort((a, b) => a.date.localeCompare(b.date)), used };
}
