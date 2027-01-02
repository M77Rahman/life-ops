import { CalculationMethod, Coordinates, HighLatitudeRule, Madhab, PrayerTimes, Shafaq } from '../../vendor/adhan.js';
import { addDays, appDay, localDay, localTime } from './dates.js';
import { db } from './db.js';

// Prayer and sunrise times for London, worked out on the phone. Always shown in
// UK time. Asr is always Hanafi (second mithl).
const LONDON = new Coordinates(51.507194, -0.116711), ZONE = 'Europe/London'; // the point moonsighting.com uses
export const TIMES = [['fajr', 'Fajr'], ['sunrise', 'Sunrise'], ['dhuhr', 'Dhuhr'], ['asr', 'Asr'], ['maghrib', 'Maghrib'], ['isha', 'Isha']];
export const METHODS = [
  ['MoonsightingCommittee', 'Moonsighting Committee'], ['MuslimWorldLeague', 'Muslim World League'], ['Karachi', 'Karachi'], ['Egyptian', 'Egyptian'],
  ['NorthAmerica', 'ISNA (North America)'], ['UmmAlQura', 'Umm al-Qura'], ['Turkey', 'Turkey (Diyanet)'], ['Dubai', 'Dubai'], ['Kuwait', 'Kuwait'],
  ['Qatar', 'Qatar'], ['Singapore', 'Singapore'], ['Tehran', 'Tehran'], ['Other', 'My own angles'],
];
export const HIGH_LATITUDE = [[HighLatitudeRule.SeventhOfTheNight, 'Seventh of the night'], [HighLatitudeRule.MiddleOfTheNight, 'Middle of the night'], [HighLatitudeRule.TwilightAngle, 'Twilight angle']];
export const SHAFAQ = [[Shafaq.General, 'General'], [Shafaq.Ahmer, 'Red (Ahmer)'], [Shafaq.Abyad, 'White (Abyad)']];
export const ANGLES = [5, 25], MAX_ADJUST = 90;

// Anything missing or damaged falls back to the default, so times always show.
export function readSettings(v) {
  const pick = (x, list, d) => list.some(([k]) => k === x) ? x : d;
  const num = (x, lo, hi, d) => Number.isFinite(x) && x >= lo && x <= hi ? x : d;
  return {
    method: pick(v?.method, METHODS, 'MoonsightingCommittee'), highLatitude: pick(v?.highLatitude, HIGH_LATITUDE, HighLatitudeRule.SeventhOfTheNight),
    shafaq: pick(v?.shafaq, SHAFAQ, Shafaq.General), fajrAngle: num(v?.fajrAngle, ...ANGLES, 18), ishaAngle: num(v?.ishaAngle, ...ANGLES, 18),
    adjust: Object.fromEntries(TIMES.map(([k]) => [k, Math.round(num(v?.adjust?.[k], -MAX_ADJUST, MAX_ADJUST, 0))])),
  };
}

// The six times as real moments, for one calendar date.
export function timesFor(day, settings) {
  const s = readSettings(settings), p = CalculationMethod[s.method](), [y, m, d] = day.split('-').map(Number);
  if (s.method === 'Other') Object.assign(p, { fajrAngle: s.fajrAngle, ishaAngle: s.ishaAngle });
  Object.assign(p, { madhab: Madhab.Hanafi, highLatitudeRule: s.highLatitude, shafaq: s.shafaq, adjustments: s.adjust });
  const t = new PrayerTimes(LONDON, new Date(y, m - 1, d, 12), p);
  return Object.fromEntries(TIMES.map(([k]) => [k, t[k]]));
}

const clock = new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const date = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
export const showTime = t => clock.format(t);
export const londonDay = now => date.format(now);
// False when the phone is set to another time zone.
export const onLondonTime = (now = new Date()) => showTime(now) === localTime(now) && londonDay(now) === localDay(now);

// The next of the five prayers, from any moment. It looks from the day before, because in summer, with
// some methods, Isha starts after midnight.
export function nextPrayer(now, settings) {
  for (let day = addDays(londonDay(now), -1); ; day = addDays(day, 1)) {
    const t = timesFor(day, settings), hit = TIMES.find(([k]) => k !== 'sunrise' && t[k] > now);
    if (hit) return { id: hit[0], name: hit[1], at: t[hit[0]] };
  }
}

// The saved settings, held here so the day can be worked out without waiting.
class Prayer {
  settings = readSettings(); listeners = new Set();
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  async load() {
    this.settings = readSettings((await db.get('settings', 'prayer'))?.value);
    for (const fn of [...this.listeners]) fn();
  }
  start() { db.subscribe(ch => { if (ch.includes('settings')) this.load().catch(console.error); }); return this.load(); }
  change(fn) { return db.update('settings', 'prayer', old => ({ ...old, value: fn(readSettings(old?.value)) })); }
}
export const prayer = new Prayer();

// The day a tap counts for: it starts at 03:00, or at Fajr when that is earlier
// (June and July). Away from UK time, London's Fajr isn't used.
export function lifeDay(now = new Date(), settings = prayer.settings) {
  return appDay(now, { fajr: onLondonTime(now) ? timesFor(localDay(now), settings).fajr : null });
}
