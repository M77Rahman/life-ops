import { DB_NAME, MIGRATIONS, DEVICE_STORE, PHOTO_STORE } from './schema.js';
import { latestVersion, runUp, migrateData } from './migrate.js';
import { UserError } from './util.js';

export const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

// Opens what is already on the phone without changing it. null if there is nothing.
export function openExisting(name) {
  return new Promise((ok, no) => {
    const r = indexedDB.open(name);
    let fresh = false;
    r.onupgradeneeded = () => { fresh = true; r.transaction.abort(); };
    r.onsuccess = () => ok(r.result);
    r.onerror = e => { e.preventDefault(); fresh ? ok(null) : no(r.error); };
  });
}

async function upgrade(idb, tx, from, migrations) {
  for (const m of migrations.filter(m => m.to > from)) {
    for (const [s, ix] of Object.entries(m.create ?? {})) {
      const os = idb.createObjectStore(s, { keyPath: 'id' });
      for (const f of ix) os.createIndex(f, f);
    }
    if (m.up) {
      const data = {};
      for (const s of m.touches) data[s] = await req(tx.objectStore(s).getAll());
      const out = runUp(m, data);
      // Wait for every write: WebKit cancels the upgrade if a store is removed
      // while it still has work queued.
      for (const s of m.touches.filter(s => !m.remove?.includes(s))) {
        const os = tx.objectStore(s);
        await req(os.clear());
        await Promise.all(out[s].map(r => req(os.put(r))));
      }
    }
    for (const s of m.remove ?? []) idb.deleteObjectStore(s);
  }
}

export class Database {
  constructor(name = DB_NAME, migrations = MIGRATIONS) {
    this.name = name; this.migrations = migrations; this.version = latestVersion(migrations);
    this.idb = null; this.listeners = new Set(); this.active = new Set(); this.leaving = false;
  }

  // beforeUpgrade(oldIdb) must succeed (it saves the safety copy) or nothing is changed.
  // The record changes are then rehearsed in memory before the real data is touched.
  async open({ beforeUpgrade } = {}) {
    const old = await openExisting(this.name);
    if (old) {
      const v = old.version;
      try {
        if (v < this.version) {
          await beforeUpgrade?.(old);
          migrateData((await dumpIdb(old)).stores, v, this.migrations);
        }
      } finally { old.close(); }
      if (v > this.version) throw Object.assign(new Error('Saved data is from a newer version of the app'), { code: 'newer-data' });
    }
    await this.connect();
    return this;
  }

  patience = 8000;

  // A read left unfinished when a page goes away can block the next page's first
  // save for good (seen in WebKit). Cancel reads and let writes finish.
  leave() {
    this.leaving = true;
    for (const t of this.active) if (t.mode === 'readonly') try { t.abort(); } catch {}
    this.close();
  }
  comeBack() { this.leaving = false; }

  connect() {
    return new Promise((ok, no) => {
      const r = indexedDB.open(this.name, this.version);
      let failure = null;
      r.onupgradeneeded = e => {
        const tx = r.transaction;
        upgrade(r.result, tx, e.oldVersion, this.migrations).catch(err => { failure = err; try { tx.abort(); } catch {} });
      };
      r.onsuccess = () => {
        this.idb = r.result;
        this.idb.onversionchange = () => { this.idb?.close(); this.idb = null; this.onreplaced?.(); };
        this.idb.onclose = () => { this.idb = null; };
        ok(this);
      };
      r.onerror = e => { e.preventDefault(); no(failure ?? r.error); };
      r.onblocked = () => this.onblocked?.();
    });
  }

  // Everything in fn happens, or none of it. fn may only await database requests.
  async tx(stores, mode, fn, retry = true) {
    try {
      if (this.leaving) throw new DOMException('The page is closing', 'AbortError');
      if (!this.idb) await this.connect();
      const out = await this.run(this.idb.transaction(stores, mode), fn);
      if (mode === 'readwrite') this.changed([].concat(stores));
      return out;
    } catch (e) {
      // iOS can drop the connection while the app is in the background.
      const lost = e?.name === 'InvalidStateError' || /connection.*lost/i.test(e?.message ?? '');
      if (!lost || !retry) throw e;
      this.idb = null;
      return this.tx(stores, mode, fn, false);
    }
  }

  run(t, fn) {
    this.active.add(t);
    const done = new Promise((ok, no) => {
      t.oncomplete = ok;
      t.onabort = () => no(t.error ?? new DOMException('The change was cancelled', 'AbortError'));
    }).finally(() => this.active.delete(t));
    done.catch(() => {});
    const work = async () => {
      let out;
      try { out = await fn(t); } catch (e) { try { t.abort(); } catch {} await done.catch(() => {}); throw e; }
      await done;
      return out;
    };
    // If storage hasn't even begun in time, cancel and say so. The message can't
    // wait for the cancel to finish: WebKit holds that back too.
    const stuck = new Promise((_, no) => {
      // Counted in short steps: when iOS pauses the app, the time away is one step.
      let steps = 0;
      const timer = setInterval(() => {
        if (++steps < 8) return;
        clearInterval(timer);
        try { t.abort(); } catch {}
        no(new UserError('The phone’s storage isn’t responding, so nothing was saved. Copy anything you’ve typed, close the app fully, then open it again.'));
      }, this.patience / 8);
      t.objectStore(t.objectStoreNames[0]).count().onsuccess = () => clearInterval(timer);
      done.catch(() => {}).then(() => clearInterval(timer));
    });
    return Promise.race([work(), stuck]);
  }

  // A working connection, reopened if iOS dropped it.
  async ready() { if (!this.idb) await this.connect(); await this.count(this.idb.objectStoreNames[0]); return this.idb; }

  get(store, id) { return this.tx(store, 'readonly', t => req(t.objectStore(store).get(id))); }
  all(store) { return this.tx(store, 'readonly', t => req(t.objectStore(store).getAll())); }
  count(store) { return this.tx(store, 'readonly', t => req(t.objectStore(store).count())); }
  between(store, from, to) {
    return this.tx(store, 'readonly', t => req(t.objectStore(store).index('date').getAll(IDBKeyRange.bound(from, to))));
  }
  put(store, record) {
    return this.tx(store, 'readwrite', async t => {
      const os = t.objectStore(store), now = new Date().toISOString();
      const old = await req(os.get(record.id));
      const r = { ...record, createdAt: old?.createdAt ?? record.createdAt ?? now, updatedAt: now };
      await req(os.put(r));
      return r;
    });
  }
  delete(store, id) { return this.tx(store, 'readwrite', t => req(t.objectStore(store).delete(id))); }

  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  changed(stores) { for (const fn of [...this.listeners]) fn(stores); }
  close() { this.idb?.close(); this.idb = null; }
}

// One consistent picture of every record except photo contents (listed in `photos`).
export async function dumpIdb(idb) {
  const names = [...idb.objectStoreNames].filter(s => s !== DEVICE_STORE);
  const t = idb.transaction(names, 'readonly');
  const stores = {}, photos = [];
  await Promise.all(names.map(async s => {
    if (s !== PHOTO_STORE) { stores[s] = await req(t.objectStore(s).getAll()); return; }
    await new Promise((ok, no) => {
      const c = t.objectStore(s).openCursor();
      c.onerror = () => no(c.error);
      c.onsuccess = () => {
        const cur = c.result;
        if (!cur) return ok();
        const { bytes, ...info } = cur.value;
        photos.push({ ...info, size: bytes.byteLength });
        cur.continue();
      };
    });
  }));
  return { schemaVersion: idb.version, stores, photos };
}

export const readPhoto = (idb, id) => req(idb.transaction(PHOTO_STORE, 'readonly').objectStore(PHOTO_STORE).get(id));

export const db = new Database();
if (globalThis.document) {
  addEventListener('pagehide', () => db.leave());
  addEventListener('pageshow', () => db.comeBack());
}
