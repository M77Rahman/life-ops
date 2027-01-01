import { UserError } from './util.js';

export const latestVersion = migrations => migrations.at(-1).to;

// Store names and indexes as they were at a given version.
export function storesAt(version, migrations) {
  const stores = {};
  for (const m of migrations.filter(m => m.to <= version)) {
    for (const [s, ix] of Object.entries(m.create ?? {})) stores[s] = [...ix];
    for (const s of m.remove ?? []) delete stores[s];
  }
  return stores;
}

// Runs one step's up() on just the stores it touches, and checks what comes back.
export function runUp(m, data) {
  const out = m.up(Object.fromEntries(m.touches.map(s => [s, data[s] ?? []])));
  for (const s of m.touches) {
    if (!Array.isArray(out?.[s])) throw new Error(`Migration ${m.to}: ${s} did not come back as a list`);
    const ids = new Set();
    for (const r of out[s]) {
      if (typeof r?.id !== 'string' || !r.id || ids.has(r.id)) throw new Error(`Migration ${m.to}: bad or repeated id in ${s}`);
      ids.add(r.id);
    }
  }
  return out;
}

// Brings a backup's records up to date. The phone's database uses the same steps.
export function migrateData(data, from, migrations) {
  if (from > latestVersion(migrations)) throw new UserError('This was made by a newer version of the app. Update the app first, then try again.');
  let d = { ...data };
  for (const m of migrations.filter(m => m.to > from)) {
    for (const s of Object.keys(m.create ?? {})) d[s] ??= [];
    if (m.up) d = { ...d, ...runUp(m, structuredClone(Object.fromEntries(m.touches.map(s => [s, d[s] ?? []])))) };
    for (const s of m.remove ?? []) delete d[s];
  }
  return d;
}
