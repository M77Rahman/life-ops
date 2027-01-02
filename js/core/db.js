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
    this.idb = null; this.listeners = new Set(); this.active = new Map(); this.leaving = false; this.beforeLeave = new Set(); this.unsaved = new Map();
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

  // Anything left unfinished when a page goes away can block the next page's storage
  // for good (seen in WebKit). Cancel reads, every queued save whose latest words are
  // safe in localStorage, and writes with steps still to run: none of their steps can
  // run once the page has gone. Writes only waiting to finish are left to finish.
  leave() {
    this.leaving = true; // so typing goes to localStorage only: a write begun now can block the next page too
    this.keepUnsaved();
    for (const [t, now] of this.active) if (t.mode === 'readonly' || this.unsaved.has(now.key) || !now.ready) try { t.abort(); } catch {}
    this.close();
  }
  // Resolves once nothing is being written, or after 2 seconds.
  async settled() { for (let i = 0; i < 100 && [...this.active.keys()].some(t => t.mode === 'readwrite'); i++) await new Promise(r => setTimeout(r, 20)); }
  // The same page shown again after being put away.
  comeBack() {
    this.leaving = false;
    for (const save of [...this.beforeLeave]) save();
    for (const { store, record } of [...this.unsaved.values()]) this.putNow(store, record).catch(console.error);
  }

  // A database save started as the page closes is often lost (WebKit lost every
  // one of 60). localStorage writes at once, so unfinished saves wait there until
  // the database has them, or until recover() puts them in on the next start. `v` is the shape they're in.
  keepUnsaved() {
    for (const save of [...this.beforeLeave]) save();
    for (const [key, { store, record }] of this.unsaved) try { localStorage.setItem(key, JSON.stringify({ v: this.version, store, record })); } catch {}
  }
  async recover() {
    const mine = `${this.name}.unsaved.`, keys = Object.keys(localStorage).filter(k => k.startsWith(mine) && !this.unsaved.has(k));
    for (const key of keys) {
      let kept = null, now = [];
      try { kept = JSON.parse(localStorage.getItem(key)); } catch {}
      // Words that can't be brought up to date stay where they are. They mustn't stop the app opening.
      if (kept?.record?.id) try { now = this.upToDate(kept); } catch (e) { console.error(e); continue; }
      for (const [store, record] of now) await this.tx(store, 'readwrite', async t => {
        const os = t.objectStore(store), old = await req(os.get(record.id));
        // The same moment counts as newer: quick taps can share a millisecond.
        if (!old || (old.updatedAt ?? '') <= record.updatedAt) await req(os.put(record));
      });
      localStorage.removeItem(key);
    }
  }

  // Words kept by an older version, in the shape this one uses. The steps can give back more than that
  // one record, so only what was made from it is used: it has the same moment on it.
  upToDate({ v = 1, store, record }) {
    const data = v < this.version ? migrateData({ [store]: [record] }, v, this.migrations) : { [store]: [record] };
    return Object.entries(data).flatMap(([s, l]) => this.idb.objectStoreNames.contains(s) ? l.filter(r => r.updatedAt === record.updatedAt).map(r => [s, r]) : []);
  }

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
    const now = { key: null, ready: false };
    this.active.set(t, now);
    const done = new Promise((ok, no) => {
      t.oncomplete = ok;
      t.onabort = () => no(t.error ?? new DOMException('The change was cancelled', 'AbortError'));
    }).finally(() => this.active.delete(t));
    done.catch(() => {});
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
    const work = async () => {
      let out;
      try { out = await fn(t, now); now.ready = true; } catch (e) { try { t.abort(); } catch {} await done.catch(() => {}); throw e; }
      await done;
      return out;
    };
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
  // Reads and writes in one step, so quick taps can't undo each other.
  // fn(old or null) returns the new record, or null to leave things alone.
  update(store, id, fn) { return this.tx(store, 'readwrite', t => this.change(t, store, id, fn)); }
  // The same, inside a transaction that changes several things together.
  async change(t, store, id, fn) {
    const os = t.objectStore(store), now = new Date().toISOString(), old = await req(os.get(id)) ?? null;
    const next = fn(old);
    if (!next) return old;
    const r = { ...next, id, createdAt: old?.createdAt ?? now, updatedAt: now };
    await req(os.put(r));
    return r;
  }
  // For saving as you type. keepUnsaved() covers it if the app closes mid-save.
  async putNow(store, record) {
    const now = new Date().toISOString(), r = { ...record, createdAt: record.createdAt ?? now, updatedAt: now };
    const key = this.unsavedKey(store, r.id), mine = { store, record: r };
    this.unsaved.set(key, mine);
    await this.tx(store, 'readwrite', (t, now) => { now.key = key; return req(t.objectStore(store).put(r)); });
    if (this.unsaved.get(key) === mine) this.forget(key);
    return r;
  }
  unsavedKey(store, id) { return `${this.name}.unsaved.${store}.${id}`; }
  // After a restore, words left from before it must not come back over the top.
  forgetAll() { for (const k of Object.keys(localStorage)) if (k.startsWith(`${this.name}.unsaved.`)) this.forget(k); }
  forget(key) { this.unsaved.delete(key); localStorage.removeItem(key); }
  delete(store, id) { this.forget(this.unsavedKey(store, id)); return this.tx(store, 'readwrite', (t, now) => { now.ready = true; return req(t.objectStore(store).delete(id)); }); }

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
  // iOS hides the app before it closes it, so this is the moment to save typing.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') db.keepUnsaved(); });
  addEventListener('pagehide', () => db.leave());
  addEventListener('pageshow', e => { if (e.persisted) db.comeBack(); });
}
