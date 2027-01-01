import { Database, dumpIdb, readPhoto, req } from './db.js';
import { SAFETY_DB_NAME } from './schema.js';
import { uid } from './util.js';

const KEEP = 3;
const MIGRATIONS = [{ to: 1, create: { snapshots: [], photos: [] } }];
const open = name => new Database(name, MIGRATIONS).open();

// Copies everything into a second database. Photos never change once saved, so
// copies share them. Throws if it could not be saved in full.
export async function makeSafetyCopy(idb, reason, name = SAFETY_DB_NAME) {
  const sdb = await open(name);
  try {
    const dump = await dumpIdb(idb);
    for (const p of dump.photos) {
      if (await sdb.tx('photos', 'readonly', t => req(t.objectStore('photos').getKey(p.id)))) continue;
      const photo = await readPhoto(idb, p.id);
      await sdb.tx('photos', 'readwrite', t => req(t.objectStore('photos').put(photo)));
    }
    const snap = {
      id: uid(), reason, createdAt: new Date().toISOString(), schemaVersion: dump.schemaVersion,
      records: Object.values(dump.stores).reduce((n, r) => n + r.length, 0), stores: dump.stores, photos: dump.photos,
    };
    await sdb.tx('snapshots', 'readwrite', t => req(t.objectStore('snapshots').add(snap)));
    await prune(sdb);
    return snap.id;
  } finally { sdb.close(); }
}

async function prune(sdb) {
  await sdb.tx(['snapshots', 'photos'], 'readwrite', async t => {
    const snaps = (await req(t.objectStore('snapshots').getAll())).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    for (const s of snaps.slice(KEEP)) t.objectStore('snapshots').delete(s.id);
    const used = new Set(snaps.slice(0, KEEP).flatMap(s => s.photos.map(p => p.id)));
    for (const id of await req(t.objectStore('photos').getAllKeys())) if (!used.has(id)) t.objectStore('photos').delete(id);
  });
}

export async function listSafetyCopies(name = SAFETY_DB_NAME) {
  const sdb = await open(name);
  try {
    return (await sdb.all('snapshots')).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(({ stores, photos, ...s }) => ({ ...s, photoCount: photos.length }));
  } finally { sdb.close(); }
}

// Same shape as a backup file, so both restore through one path.
export async function readSafetyCopy(id, name = SAFETY_DB_NAME) {
  const sdb = await open(name);
  try {
    const s = await sdb.get('snapshots', id);
    if (!s) return null;
    const bytes = new Map();
    for (const p of s.photos) bytes.set(p.id, (await sdb.get('photos', p.id)).bytes);
    return { schemaVersion: s.schemaVersion, createdAt: s.createdAt, stores: s.stores, photos: s.photos, readPhoto: async pid => bytes.get(pid) };
  } finally { sdb.close(); }
}
