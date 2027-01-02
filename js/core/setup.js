import { db, req } from './db.js';
import { isDay, isTime, formatDay } from './dates.js';
import { UserError, sameValue, plural } from './util.js';

// The private setup file. Format: docs/SETUP-FORMAT.md.
// Every entry gets a fixed id from its own "id", so running a file twice can't
// make copies. `setupItems` remembers what was imported, so something you later
// deleted isn't quietly brought back.
const FORMAT = 1, MAX_BYTES = 5 * 1024 ** 2, MAX_ERRORS = 20;

// ---- field checks: each returns an error message, or nothing ----
const text = (max = 200) => v => typeof v === 'string' && v.trim() && v.length <= max ? '' : `must be text, up to ${max} characters`;
const num = (min, max) => v => typeof v === 'number' && v >= min && v <= max ? '' : `must be a number from ${min} to ${max}`;
const int = (min, max) => v => Number.isInteger(v) && v >= min && v <= max ? '' : `must be a whole number from ${min} to ${max}`;
const day = v => isDay(v) ? '' : 'must be a real date like "2030-01-31"';
const time = v => isTime(v) ? '' : 'must be a time like "07:30"';
const bool = v => typeof v === 'boolean' ? '' : 'must be true or false';
const oneOf = (...list) => v => list.includes(v) ? '' : `must be one of: ${list.join(', ')}`;
const list = (shape, max = 200) => Object.assign(() => '', { list: shape, max });
const object = shape => Object.assign(() => '', { object: shape });
const range = (max, like) => v => Array.isArray(v) && v.length === 2 && v.every(n => Number.isInteger(n) && n >= 1 && n <= max) && v[0] <= v[1] ? '' : `must be a pair like ${like}`;
const need = check => Object.assign(v => check(v), check, { need: true });
const ID = need(v => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,59}$/.test(v) ? '' : 'must be a short id using a-z, 0-9 and dashes');

const SET = {
  kind: need(oneOf('ramp', 'warmup', 'top', 'backoff', 'work')), count: need(int(1, 20)), reps: range(100, '[8, 10]'),
  lastToFailure: bool, percentOfTop: num(10, 100), repsLeft: int(0, 5),
};
const EXERCISE = {
  id: ID, name: need(text()), sets: need(list(SET, 10)), restSeconds: range(1200, '[90, 120]'), restLabel: text(60),
  stepKg: num(0.25, 20), step: oneOf('fixed', 'smallest', 'none'), notes: text(500), supersetWith: text(60),
};
const MINIMUM = { exerciseId: need(text(60)), sets: list(SET, 10), notes: text(500) };
const SESSION = {
  id: ID, name: need(text()), focus: text(), minutes: int(5, 300), notes: text(1000),
  exercises: need(list(EXERCISE, 30)), minimumMinutes: int(5, 120), minimum: list(MINIMUM, 15),
};
const CHANGE = { session: need(text(60)), exerciseId: need(text(60)), swapTo: object(EXERCISE), sets: list(SET, 10), notes: text(500) };
const BLOCK = {
  id: ID, name: need(text()), kind: need(oneOf('reset', 'build', 'deload', 'test')), fromWeek: need(int(1, 52)), toWeek: need(int(1, 52)),
  notes: text(1000), changes: list(CHANGE, 30),
};

// ---- sections: where each goes, and how it reads in the preview ----
const SECTIONS = {
  dates: {
    title: 'Dates', store: 'lifeDates', name: r => r.title, detail: r => formatDay(r.date, { day: 'numeric', month: 'short', year: 'numeric' }),
    shape: { id: ID, title: need(text()), date: need(day), endDate: day, kind: oneOf('event', 'deadline', 'islamic', 'birthday', 'passport', 'visa'), expected: bool, yearly: bool, notes: text(1000) },
    check: r => r.endDate && r.endDate < r.date ? ['endDate', 'is before the start date'] : null,
  },
  targets: {
    title: 'Targets', store: 'weeklyTargets', name: r => r.title, detail: r => `${r.amount} ${r.unit} a week`,
    shape: { id: ID, title: need(text()), area: need(text(40)), amount: need(num(0, 1e6)), unit: need(text(40)), notes: text(1000) },
  },
  habits: {
    title: 'Habits', store: 'habits', name: r => r.name, detail: r => ({ core: 'core habit', good: 'building', bad: 'breaking', quit: 'quitting' })[r.kind],
    shape: {
      id: ID, name: need(text()), kind: need(oneOf('core', 'good', 'bad', 'quit')), obvious: text(500), attractive: text(500), easy: text(500),
      satisfying: text(500), invisible: text(500), unattractive: text(500), difficult: text(500), unsatisfying: text(500),
      replacement: text(500), quitDate: day, cleanFrom: day, notes: text(1000),
    },
    check: r => r.kind === 'quit' && !r.quitDate ? ['quitDate', 'is needed for a quit habit'] : null,
  },
  templates: {
    title: 'Day templates', store: 'templates', name: r => r.name, detail: r => plural(r.blocks.length, 'time block'),
    shape: {
      id: ID, name: need(text()), kind: need(oneOf('work', 'off', 'other')), mustBeUpBy: time, getUp: time,
      blocks: need(list({ start: need(time), end: need(time), title: need(text()), area: text(40) }, 60)),
    },
  },
  measures: {
    title: 'Measurements', store: 'measures', name: r => r.kind === 'weight' ? 'Weight' : 'Waist',
    detail: r => `${r.value} ${r.kind === 'weight' ? 'kg' : 'cm'}, ${formatDay(r.date, { day: 'numeric', month: 'short', year: 'numeric' })}`,
    shape: { date: need(day), kind: need(oneOf('weight', 'waist')), value: need(num(20, 400)) }, id: r => `${r.date}|${r.kind}`,
  },
  seasons: {
    title: 'Ramadan and Umrah', store: 'seasons', name: r => r.kind === 'ramadan' ? 'Ramadan' : 'Umrah',
    detail: r => `${formatDay(r.start, { day: 'numeric', month: 'short' })} to ${formatDay(r.end, { day: 'numeric', month: 'short', year: 'numeric' })}`,
    shape: { id: ID, kind: need(oneOf('ramadan', 'umrah')), start: need(day), end: need(day), expected: bool, notes: text(1000) },
    check: r => r.end < r.start ? ['end', 'is before the start date'] : null,
  },
  gymPlans: {
    title: 'Gym plan', store: 'gymPlans', name: r => r.name, detail: r => `${plural(r.sessions.length, 'session')}, ${plural(r.sessions.reduce((n, s) => n + s.exercises.length, 0), 'exercise')}`,
    shape: { id: ID, name: need(text()), notes: text(2000), sessions: need(list(SESSION, 10)), blocks: list(BLOCK, 20) },
    check: checkGym,
  },
  gymBlocks: {
    title: 'Gym block', store: 'gymBlocks', name: () => '12-week block', detail: r => `week 1 starts ${formatDay(r.startDate, { day: 'numeric', month: 'short', year: 'numeric' })}`,
    shape: { id: ID, planId: need(text(60)), startDate: need(day) },
  },
};
const PROFILE = {
  dateOfBirth: { check: day, name: 'Date of birth', detail: v => formatDay(v, { day: 'numeric', month: 'short', year: 'numeric' }) },
  heightCm: { check: num(100, 250), name: 'Height', detail: v => `${v} cm` },
};
const TOP = ['kind', 'format', 'note', 'profile', 'vision', ...Object.keys(SECTIONS)];

function checkGym(plan) {
  const ids = {};
  for (const [i, s] of plan.sessions.entries()) {
    if (ids[s.id]) return [`sessions[${i}].id`, 'is used twice'];
    const ex = s.exercises.map(e => e.id);
    if (new Set(ex).size !== ex.length) return [`sessions[${i}].exercises`, 'use the same id twice'];
    ids[s.id] = new Set(ex);
    for (const [j, e] of s.exercises.entries()) if (e.supersetWith && !ids[s.id].has(e.supersetWith)) return [`sessions[${i}].exercises[${j}].supersetWith`, 'isn’t an exercise in this session'];
    for (const [j, m] of (s.minimum ?? []).entries()) if (!ids[s.id].has(m.exerciseId)) return [`sessions[${i}].minimum[${j}].exerciseId`, 'isn’t an exercise in this session'];
  }
  for (const [i, b] of (plan.blocks ?? []).entries()) {
    if (b.toWeek < b.fromWeek) return [`blocks[${i}].toWeek`, 'is before fromWeek'];
    for (const [j, c] of (b.changes ?? []).entries()) if (!ids[c.session]?.has(c.exerciseId)) return [`blocks[${i}].changes[${j}]`, 'points at an exercise that isn’t in the plan'];
  }
  return null;
}

const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);

// Copies only the fields the app knows, so nothing unexpected gets stored.
function clean(value, shape, path, errors, warnings) {
  if (!isObject(value)) { errors.push(`${path} must be a group in { }`); return null; }
  const out = {};
  for (const k of Object.keys(value)) if (!Object.hasOwn(shape, k)) warnings.push(`${path}.${k} isn’t a field I know, so it will be left out`);
  for (const [k, check] of Object.entries(shape)) {
    const v = Object.hasOwn(value, k) ? value[k] : undefined, at = `${path}.${k}`;
    if (v === undefined || v === null) { if (check.need) errors.push(`${at} is missing`); continue; }
    if (check.list) out[k] = cleanList(v, check, at, errors, warnings);
    else if (check.object) out[k] = clean(v, check.object, at, errors, warnings);
    else { const e = check(v); if (e) errors.push(`${at} ${e}`); else out[k] = v; }
  }
  return out;
}
function cleanList(v, { list: shape, max }, at, errors, warnings) {
  if (!Array.isArray(v)) { errors.push(`${at} must be a list in [ ]`); return []; }
  if (v.length > max) { errors.push(`${at} has more than ${max} entries`); return []; }
  return v.map((x, i) => clean(x, shape, `${at}[${i}]`, errors, warnings));
}

// Text -> { entries, warnings }. Throws a UserError with .list when anything is wrong.
export function parseSetup(raw) {
  let d;
  try { d = JSON.parse(raw.replace(/^\uFEFF/, '')); } catch { throw new UserError('This file isn’t valid JSON, so it can’t be read. Nothing was changed.'); }
  if (isObject(d) && d.app === 'life-ops') throw new UserError('This is a backup, not a setup file. Use Restore instead.');
  if (!isObject(d) || d.kind !== 'life-ops-setup') throw new UserError('This isn’t a Life Ops setup file. It should start with "kind": "life-ops-setup".');
  if (d.format !== FORMAT) throw new UserError(`This setup file uses format ${JSON.stringify(d.format)}, but this app reads format ${FORMAT}.`);

  const errors = [], warnings = [], entries = [], seen = new Set();
  for (const k of Object.keys(d)) if (!TOP.includes(k)) warnings.push(`“${k}” isn’t a section I know yet, so it will be left out`);
  if (d.vision != null) {
    const e = text(5000)(d.vision);
    if (e) errors.push(`vision ${e}`); else entries.push({ group: 'About you', store: 'settings', label: 'Vision', detail: d.vision, record: { id: 'vision', value: d.vision } });
  }
  if (d.profile != null) {
    if (!isObject(d.profile)) errors.push('profile must be a group in { }');
    else for (const [k, v] of Object.entries(d.profile)) {
      const f = Object.hasOwn(PROFILE, k) && PROFILE[k];
      if (!f) { warnings.push(`profile.${k} isn’t a field I know, so it will be left out`); continue; }
      const e = f.check(v);
      if (e) errors.push(`profile.${k} ${e}`); else entries.push({ group: 'About you', store: 'settings', label: f.name, detail: f.detail(v), record: { id: `profile.${k}`, value: v } });
    }
  }
  for (const [key, s] of Object.entries(SECTIONS)) {
    if (d[key] == null) continue;
    const before = errors.length, rows = cleanList(d[key], { list: s.shape, max: 1000 }, key, errors, warnings);
    if (errors.length > before) continue;
    rows.forEach((r, i) => {
      const wrong = s.check?.(r);
      if (wrong) { errors.push(`${key}[${i}].${wrong[0]} ${wrong[1]}`); return; }
      const id = s.id ? s.id(r) : `setup.${r.id}`;
      if (seen.has(`${s.store}/${id}`)) { errors.push(`${key}[${i}] has the same id as an earlier entry`); return; }
      seen.add(`${s.store}/${id}`);
      entries.push({ group: s.title, store: s.store, label: s.name(r), detail: s.detail(r), record: { ...r, id } });
    });
  }
  if (errors.length) {
    throw new UserError(`${errors.length === 1 ? 'One thing needs' : `${errors.length} things need`} fixing in this file. Nothing was changed.`,
      { list: errors.length > MAX_ERRORS ? [...errors.slice(0, MAX_ERRORS), `…and ${errors.length - MAX_ERRORS} more`] : errors });
  }
  if (!entries.length) throw new UserError('This setup file has nothing in it to import.');
  return { entries, warnings };
}

export async function readSetupFile(file) {
  if (file.size > MAX_BYTES) throw new UserError('This file is too big to be a setup file.');
  return parseSetup(await file.text());
}

const key = e => `${e.store}/${e.record.id}`;
const sameFields = (mine, theirs) => Object.keys(theirs).every(k => sameValue(mine[k], theirs[k]));
const plainName = r => (r.title ?? r.name ?? '').trim().toLowerCase();

// new      not on the phone                       -> added
// same     already matches                        -> nothing to do
// changed  yours differs from the file            -> yours kept unless you choose
// similar  one you made has the same name         -> left out unless you choose
//          (two in the same file can share a name: both are added)
// deleted  imported before, then you deleted it   -> left out unless you choose
function statusOf(entry, mine, yours, imported) {
  if (mine) return sameFields(mine, entry.record) ? 'same' : 'changed';
  if (imported) return 'deleted';
  const n = plainName(entry.record);
  return n && yours.some(r => plainName(r) === n && (!entry.record.date || r.date === entry.record.date)) ? 'similar' : 'new';
}

// What was on the phone that isn't in this file, by store.
async function yoursIn(t, entries) {
  const out = {};
  for (const s of new Set(entries.map(e => e.store))) { const file = new Set(entries.filter(e => e.store === s).map(e => e.record.id)); out[s] = (await req(t.objectStore(s).getAll())).filter(r => !file.has(r.id)); }
  return out;
}

export async function planImport({ entries, warnings }, database = db) {
  const stores = [...new Set([...entries.map(e => e.store), 'setupItems'])];
  return database.tx(stores, 'readonly', async t => {
    const all = {};
    await Promise.all(stores.map(async s => { all[s] = await req(t.objectStore(s).getAll()); }));
    const log = new Set(all.setupItems.map(r => r.id)), yours = await yoursIn(t, entries);
    return {
      warnings,
      items: entries.map(e => {
        const mine = all[e.store].find(r => r.id === e.record.id) ?? null;
        return { ...e, key: key(e), mine, status: statusOf(e, mine, yours[e.store], log.has(key(e))) };
      }),
    };
  });
}

// `useFile` is the set of keys you chose to take from the file. All or nothing,
// and each entry is checked again so an edit made since the preview still wins.
export async function applyImport(plan, useFile = new Set(), database = db) {
  const stores = [...new Set([...plan.items.map(e => e.store), 'setupItems'])];
  return database.tx(stores, 'readwrite', async t => {
    const done = { added: 0, replaced: 0, kept: 0, same: 0 }, now = new Date().toISOString(), yours = await yoursIn(t, plan.items);
    for (const e of plan.items) {
      const os = t.objectStore(e.store), log = t.objectStore('setupItems');
      const mine = await req(os.get(e.record.id)) ?? null;
      const imported = !!await req(log.get(e.key));
      const status = statusOf(e, mine, yours[e.store], imported);
      const chosen = useFile.has(e.key) && status === e.status && sameValue(mine, e.mine);
      if (status === 'same') { done.same++; log.put({ id: e.key, importedAt: now }); continue; }
      if (status !== 'new' && !chosen) { done.kept++; continue; }
      os.put({ ...mine, ...e.record, createdAt: mine?.createdAt ?? now, updatedAt: now });
      log.put({ id: e.key, importedAt: now });
      done[mine ? 'replaced' : 'added']++;
    }
    return done;
  });
}
