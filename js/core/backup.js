import { db, dumpIdb, readPhoto, req } from './db.js';
import { DEVICE_STORE, PHOTO_STORE, SAFETY_DB_NAME } from './schema.js';
import { storesAt, migrateData, latestVersion } from './migrate.js';
import { ZipWriter, readZip } from './zip.js';
import { protect, unprotect, isProtected } from './vault.js';
import { makeSafetyCopy } from './safety.js';
import { daysBetween, localDay, localTime } from './dates.js';
import { UserError, sha256 } from './util.js';
import { APP_VERSION } from './version.js';

const FORMAT = 1;
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic' };
const broken = why => new UserError(`This backup can’t be used: ${why}. Nothing was changed.`);

// Works on a raw database of any version, so it can also rescue data before an update.
export async function buildBackup({ idb, password = '', now = new Date(), rounds } = {}) {
  idb ??= await db.ready();
  const dump = await dumpIdb(idb), zip = new ZipWriter();
  const photos = dump.photos.map(p => ({ ...p, file: `photos/${p.id}.${EXT[p.type] ?? 'bin'}` }));
  const records = Object.values(dump.stores).reduce((n, r) => n + r.length, 0);
  zip.add('data.json', new TextEncoder().encode(JSON.stringify({
    app: 'life-ops', format: FORMAT, schemaVersion: dump.schemaVersion, appVersion: APP_VERSION,
    createdAt: now.toISOString(), records, photos, stores: dump.stores,
  })));
  for (const p of photos) zip.add(p.file, new Uint8Array((await readPhoto(idb, p.id)).bytes));
  const plain = zip.finish();
  const blob = password ? await protect(plain, password, rounds) : plain;
  const stamp = `${localDay(now)}-${localTime(now).replace(':', '')}`;
  return { blob, records, photos: photos.length, filename: `life-ops-backup-${stamp}.${password ? 'lifeops' : 'zip'}` };
}

// Checks the whole file, every photo included, before anything can be replaced.
export async function readBackup(file, { password = '', migrations = db.migrations } = {}) {
  let blob = file;
  if (await isProtected(file)) {
    if (!password) return { needsPassword: true };
    blob = await unprotect(file, password);
  }
  let files;
  try { files = await readZip(blob); } catch (e) {
    const start = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
    if (start[0] === 0x50 && start[1] === 0x4B) throw e;
    throw new UserError('This isn’t a Life Ops backup. Choose the .zip or .lifeops file you saved from this app.');
  }
  // A backup re-zipped on a Mac has everything inside a folder, plus __MACOSX copies.
  const main = [...files.keys()].filter(n => !n.startsWith('__MACOSX/') && /(^|\/)data\.json$/.test(n));
  if (main.length !== 1) throw new UserError('This zip isn’t a Life Ops backup.');
  const folder = main[0].slice(0, -'data.json'.length);
  let d;
  try { d = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await files.get(main[0]).read())); }
  catch (e) { throw e instanceof UserError ? e : broken('its data can’t be read'); }
  if (d?.app !== 'life-ops') throw new UserError('This zip isn’t a Life Ops backup.');
  if (d.format > FORMAT || d.schemaVersion > latestVersion(migrations)) {
    throw new UserError('This backup was made by a newer version of the app. Update the app first, then try again.');
  }
  if (d.format !== FORMAT || !migrations.some(m => m.to === d.schemaVersion)) throw broken('its version number isn’t valid');
  checkStores(d, migrations);

  const info = new Map();
  for (const p of d.photos) {
    const f = files.get(folder + p.file);
    if (!f) throw broken('a photo is missing from it');
    if (await sha256(await f.read()) !== p.id) throw broken('a photo in it is damaged');
    info.set(p.id, f);
  }
  return {
    schemaVersion: d.schemaVersion, createdAt: d.createdAt, stores: d.stores, photos: d.photos,
    readPhoto: async id => (await info.get(id).read()).buffer,
  };
}

function checkStores(d, migrations) {
  const expected = Object.keys(storesAt(d.schemaVersion, migrations)).filter(s => s !== DEVICE_STORE && s !== PHOTO_STORE);
  if (!d.stores || typeof d.stores !== 'object' || !Array.isArray(d.photos)) throw broken('parts of it are missing');
  for (const s of expected) if (!Array.isArray(d.stores[s])) throw broken(`the “${s}” part is missing`);
  for (const s of Object.keys(d.stores)) if (!expected.includes(s)) throw broken(`it has a part I don’t recognise (“${s}”)`);
  for (const [s, list] of [...Object.entries(d.stores), ['photos', d.photos]]) {
    const ids = new Set();
    for (const r of list) {
      if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !r.id) throw broken(`an entry in “${s}” is damaged`);
      if (ids.has(r.id)) throw broken(`an entry in “${s}” appears twice`);
      ids.add(r.id);
    }
  }
}

// Replaces everything or nothing. Always saves a safety copy first. The passcode
// and other phone-only settings are left alone.
export async function restoreBackup(backup, { database = db, safetyName = SAFETY_DB_NAME } = {}) {
  const data = migrateData(backup.stores, backup.schemaVersion, database.migrations);
  await makeSafetyCopy(await database.ready(), 'before a restore', safetyName);

  const want = new Set(backup.photos.map(p => p.id)), added = [];
  const names = [...database.idb.objectStoreNames].filter(s => s !== DEVICE_STORE);
  try {
    // Photos go in first: extra ones do no harm, and only one is in memory at a time.
    for (const { file, size, ...p } of backup.photos) {
      if (await database.get(PHOTO_STORE, p.id)) continue;
      const bytes = await backup.readPhoto(p.id);
      await database.tx(PHOTO_STORE, 'readwrite', t => req(t.objectStore(PHOTO_STORE).put({ ...p, bytes })));
      added.push(p.id);
    }
    await database.tx(names, 'readwrite', async t => {
      for (const s of names.filter(s => s !== PHOTO_STORE)) {
        const os = t.objectStore(s);
        os.clear();
        for (const r of data[s] ?? []) os.put(r);
        if (await req(os.count()) !== (data[s] ?? []).length) throw new Error(`${s} did not restore in full`);
      }
      const ph = t.objectStore(PHOTO_STORE), keys = await req(ph.getAllKeys());
      for (const id of keys) if (!want.has(id)) ph.delete(id);
      if (![...want].every(id => keys.includes(id))) throw new Error('A photo did not restore');
    });
    database.forgetAll();
  } catch (e) {
    if (added.length) {
      await database.tx(PHOTO_STORE, 'readwrite', async t => { for (const id of added) t.objectStore(PHOTO_STORE).delete(id); }).catch(() => {});
    }
    throw e?.name === 'QuotaExceededError'
      ? new UserError('There isn’t enough free space on this phone to restore. Nothing was changed.') : e;
  }
}

// Due a week after the last one. With none yet, due as soon as there is something to lose.
export function backupDue(lastBackupAt, hasData, now = new Date()) {
  if (!lastBackupAt) return hasData;
  return daysBetween(localDay(new Date(lastBackupAt)), localDay(now)) >= 7;
}

export async function hasAnyData(database = db) {
  const names = Object.keys(storesAt(database.version, database.migrations)).filter(s => s !== DEVICE_STORE);
  return database.tx(names, 'readonly', async t => (await Promise.all(names.map(s => req(t.objectStore(s).count())))).some(Boolean));
}
