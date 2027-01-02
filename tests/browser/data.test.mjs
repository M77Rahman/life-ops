// Storage, migrations, backup, restore and setup import, in real IndexedDB.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { serve } from '../../tools/serve.mjs';
import { launch, missing, ENGINES } from './driver.mjs';

const setup = JSON.parse(readFileSync(new URL('../../docs/SETUP-FORMAT.md', import.meta.url), 'utf8').match(/```json\n([\s\S]*?)```/)[1]);

test('both engines', { concurrency: 2 }, top => Promise.all(ENGINES.map(engine => top.test(engine, { skip: missing(engine) }, async t => {
  const s = await serve(), d = await launch(engine);
  t.after(async () => { await d.stop(); await s.stop(); });
  const fresh = async () => {
    await d.goto(s.url + 'tests/browser/harness.html'); await d.waitFor(() => window.ready);
    await d.run(async () => {
      app.db.close();
      for (const n of ['m77-life-ops', 'm77-life-ops-safety', 'mig', 'mig-safety']) await new Promise((ok, no) => { const r = indexedDB.deleteDatabase(n); r.onsuccess = ok; r.onerror = no; r.onblocked = no; });
    });
  };
  const it = (name, fn) => t.test(name, async () => { await fresh(); await fn(); });

  await it('1.13 words kept by an older version go back in the new shape after a database upgrade', async () => {
    const r = await d.run(async () => {
      // Made up: version 2 renames a field and moves what's typed in `side` to a store of its own.
      const M1 = [{ to: 1, create: { things: ['date'], other: [], meta: [] } }], M2 = [...M1, { to: 2, create: { sides: [] }, touches: ['things', 'sides', 'other'], up: ({ things, sides, other }) => ({
        things: things.map(({ old, side, ...r }) => ({ ...r, name: old })), sides: [...sides, ...things.filter(t => t.side).map(t => ({ id: `side|${t.id}`, side: t.side, updatedAt: t.updatedAt }))], other: other.length ? other : [{ id: 'start', name: 'made by the step' }] }) }];
      const one = new app.Database('mig', M1); await one.open(); await one.put('other', { id: 'start', name: 'yours' }); await one.put('things', { id: 'a', date: '2030-01-01', old: 'saved' });
      // The last words typed never reached the database: the page closed first.
      one.tx = async () => { throw new Error('closing'); }; await one.putNow('things', { id: 'a', date: '2030-01-01', old: 'typed last', side: 'fake side' }).catch(() => {}); one.keepUnsaved(); one.close();
      localStorage.setItem('mig.unsaved.things.b', JSON.stringify({ store: 'things', record: { id: 'b', date: '2030-01-02', old: 'kept by 0.11.0', updatedAt: '2999-01-01T00:00:00Z' } })); // no version on it
      const two = new app.Database('mig', M2); await two.open(); await two.recover(); const strip = l => l.map(({ createdAt, updatedAt, ...r }) => r);
      const out = { things: strip(await two.all('things')), sides: strip(await two.all('sides')), other: strip(await two.all('other')), left: Object.keys(localStorage).filter(k => k.startsWith('mig.')) };
      // A step that can't cope with it: the words stay kept, and the app still opens.
      localStorage.setItem('mig.unsaved.things.c', JSON.stringify({ v: 2, store: 'things', record: { id: 'c', date: '2030-01-03', name: 'odd', updatedAt: '2999-01-01T00:00:00Z' } })); two.close();
      const real = console.error; console.error = () => {}; const three = new app.Database('mig', [...M2, { to: 3, touches: ['things'], up: ({ things }) => { if (things.some(t => t.name === 'odd')) throw new Error('fake'); return { things }; } }]); await three.open(); await three.recover(); console.error = real;
      out.after = (await three.count('things')); out.stays = Object.keys(localStorage).filter(k => k.startsWith('mig.')); three.close(); localStorage.clear(); return out;
    });
    assert.deepEqual(r, { things: [{ id: 'a', date: '2030-01-01', name: 'typed last' }, { id: 'b', date: '2030-01-02', name: 'kept by 0.11.0' }], sides: [{ id: 'side|a', side: 'fake side' }], other: [{ id: 'start', name: 'yours' }], left: [], after: 2, stays: ['mig.unsaved.things.c'] });
  });
  await it('words kept from a closing page are put back once, and never over anything newer', async () => {
    const r = await d.run(async () => {
      const { db } = app, key = id => `m77-life-ops.unsaved.journal.${id}`, out = {};
      const keep = (id, did, updatedAt) => localStorage.setItem(key(id), JSON.stringify({ store: 'journal', record: { id, date: id, did, updatedAt } }));
      await db.open(); await db.put('journal', { id: '2030-01-01', date: '2030-01-01', did: 'newer' }); await db.put('journal', { id: '2030-01-02', date: '2030-01-02', did: 'older' });
      keep('2030-01-01', 'stale', '2000-01-01T00:00:00Z'); const same = await db.put('journal', { id: '2030-01-05', date: '2030-01-05', did: 'tap 1' }); keep('2030-01-05', 'tap 2, same moment', same.updatedAt); keep('2030-01-02', 'kept', '2999-01-01T00:00:00Z'); keep('2030-01-03', 'new day', '2030-01-01T00:00:00Z');
      localStorage.setItem(key('broken'), '{oops'); localStorage.setItem('someone-else', 'x');
      await db.recover(); out.did = (await db.all('journal')).map(x => x.did); out.left = Object.keys(localStorage);
      const b = await app.buildBackup(); keep('2030-01-01', 'from before the restore', '2999-01-01T00:00:00Z');
      await app.restoreBackup(await app.readBackup(b.blob)); await db.recover(); out.restored = (await db.get('journal', '2030-01-01')).did;
      // an update counts each change even when they all start together
      await Promise.all(Array.from({ length: 30 }, () => db.update('ticks', 't', o => ({ ...o, date: '2030-01-01', item: 'x', value: (o?.value ?? 0) + 1 })))); out.n = (await db.get('ticks', 't')).value;
      // typing that can't be saved stays kept
      const real = db.tx; db.tx = async () => { throw new Error('no'); }; await db.putNow('journal', { id: '2030-01-04', date: '2030-01-04', did: 'held' }).catch(() => {}); db.tx = real;
      db.keepUnsaved(); out.held = JSON.parse(localStorage.getItem(key('2030-01-04'))).record.did; db.forgetAll(); localStorage.removeItem('someone-else');
      return out;
    });
    assert.deepEqual(r, { did: ['newer', 'kept', 'new day', 'tap 2, same moment'], left: ['someone-else'], restored: 'newer', n: 30, held: 'held' });
  });

  await it('full backup and restore brings back every store and photo exactly', async () => {
    const r = await d.run(async () => {
      const { db } = app; await db.open();
      const stores = Object.keys(app.storesAt(db.version, db.migrations)).filter(s => s !== 'meta' && s !== 'photos');
      for (const s of stores) for (let i = 0; i < 3; i++) await db.put(s, { id: `fake-${i}`, date: `2030-01-0${i + 1}`, text: 'Fake “quotes” é 日本 😀\n', n: i / 3, list: [1, { a: null }], yes: true });
      const bytes = n => crypto.getRandomValues(new Uint8Array(n));
      for (const n of [1, 1000, 65536]) await app.savePhoto(new Blob([bytes(n)], { type: 'image/jpeg' }));
      const big = new Uint8Array(3e6).map((_, i) => i * 31);
      const pid = await app.savePhoto(new Blob([big], { type: 'image/png' }));
      await app.savePhoto(new Blob([big], { type: 'image/png' })); // the same photo twice is stored once
      await db.put('memories', { id: 'm', date: '2030-01-01', photos: [pid] });
      await db.put('meta', { id: 'lock', secret: 'phone only' });
      const before = await everything(db.idb), out = {};
      for (const password of ['', 'fake password']) {
        const b = await app.buildBackup({ password, rounds: 1000 });
        out.photos = b.photos;
        if (!password) out.leak = (await b.blob.text()).includes('phone only');
        else out.ask = (await app.readBackup(b.blob)).needsPassword;
        // wreck everything, then restore
        for (const s of stores) { await db.delete(s, 'fake-0'); await db.put(s, { id: 'fake-1', text: 'changed' }); await db.put(s, { id: 'new', text: 'extra' }); }
        await db.delete('photos', pid); await app.savePhoto(new Blob([bytes(50)]));
        const wrecked = await everything(db.idb);
        await app.restoreBackup(await app.readBackup(b.blob, { password }));
        out[`same${password && 'Protected'}`] = await everything(db.idb) === before && wrecked !== before;
        out.lock = (await db.get('meta', 'lock')).secret;
        // the safety copy undoes the restore
        const [copy] = await app.listSafetyCopies();
        await app.restoreBackup(await app.readSafetyCopy(copy.id));
        out[`undo${password && 'Protected'}`] = await everything(db.idb) === wrecked;
        await app.restoreBackup(await app.readBackup(b.blob, { password }));
      }
      out.copies = (await app.listSafetyCopies()).length;
      out.stores = stores.length;
      return out;
    });
    assert.deepEqual(r, { photos: 4, leak: false, ask: true, same: true, lock: 'phone only', undo: true, sameProtected: true, undoProtected: true, copies: 3, stores: r.stores });
    assert.ok(r.stores > 50);
  });

  await it('bad backups are refused and change nothing', async () => {
    const r = await d.run(async () => {
      const { db } = app; await db.open();
      await db.put('tasks', { id: 'keep', text: 'fake' });
      const pid = await app.savePhoto(new Blob([new Uint8Array(500)], { type: 'image/jpeg' }));
      const before = await everything(db.idb), { blob } = await app.buildBackup(), raw = new Uint8Array(await blob.arrayBuffer());
      const { ZipWriter, readZip } = await import('../../js/core/zip.js');
      const files = await readZip(blob), data = JSON.parse(new TextDecoder().decode(await files.get('data.json').read()));
      const make = async (change, { photo = true, prefix = '' } = {}) => {
        const c = structuredClone(data); change(c); const z = new ZipWriter();
        z.add(`${prefix}data.json`, new TextEncoder().encode(JSON.stringify(c)));
        if (photo) z.add(`${prefix}photos/${pid}.jpg`, photo === true ? new Uint8Array(500) : photo);
        return z.finish();
      };
      const flip = raw.slice(); flip[200] ^= 1;
      const bad = {
        text: new Blob(['hello']), empty: new Blob([]), cut: new Blob([raw.slice(0, raw.length - 100)]), flip: new Blob([flip]),
        otherZip: (() => { const z = new ZipWriter(); z.add('a.txt', new Uint8Array(3)); return z.finish(); })(),
        otherApp: await make(c => { c.app = 'x'; }), newer: await make(c => { c.schemaVersion = 999; }), zero: await make(c => { c.schemaVersion = 0; }),
        missingPart: await make(c => { delete c.stores.journal; }), extraPart: await make(c => { c.stores.mystery = []; }),
        noId: await make(c => { c.stores.tasks.push({}); }), twice: await make(c => { c.stores.tasks.push({ id: 'keep' }); }),
        nullRow: await make(c => { c.stores.tasks.push(null); }),
        noPhoto: await make(() => {}, { photo: false }), badPhoto: await make(() => {}, { photo: new Uint8Array(501) }),
      };
      const out = {};
      for (const [k, f] of Object.entries(bad)) out[k] = await fails(async () => app.restoreBackup(await app.readBackup(f)));
      const folder = await app.readBackup(await make(() => {}, { prefix: 'life-ops-backup/' })); // re-zipped on a Mac
      return { out, folder: folder.photos.length, same: await everything(db.idb) === before, copies: (await app.listSafetyCopies()).length };
    });
    for (const [k, m] of Object.entries(r.out)) assert.match(m, /damaged|isn’t a Life Ops|can’t be used|newer version/, k);
    assert.equal(r.same, true); assert.equal(r.folder, 1); assert.equal(r.copies, 0);
  });

  await it('a restore that fails halfway leaves everything as it was', async () => {
    const r = await d.run(async () => {
      const { db } = app; await db.open();
      await db.put('tasks', { id: 'keep', text: 'fake' });
      const before = await everything(db.idb);
      const b = await app.readBackup((await app.buildBackup()).blob);
      b.stores.tasks = []; b.stores.weeklyReviews = [{ id: 'x', f() {} }]; // can't be stored, and comes near the end
      const error = await fails(() => app.restoreBackup(b));
      // and if the safety copy can't be made, the restore never starts
      const open = indexedDB.open.bind(indexedDB);
      const real = IDBFactory.prototype.open; IDBFactory.prototype.open = function (n, v) { if (n.endsWith('safety')) throw new Error('no space'); return real.call(this, n, v); };
      const error2 = await fails(async () => app.restoreBackup(await app.readBackup((await app.buildBackup()).blob)));
      IDBFactory.prototype.open = real;
      return { error, error2, same: await everything(db.idb) === before };
    });
    assert.notEqual(r.error, 'no error'); assert.equal(r.error2, 'no space'); assert.equal(r.same, true);
  });

  await it('updating the data format keeps every record and saves a safety copy first', async () => {
    const r = await d.run(async () => {
      const M1 = [{ to: 1, create: { meta: [], photos: [], a: ['date'], old: [] } }];
      const M3 = [...M1,
        { to: 2, create: { b: ['date'] }, touches: ['a'], up: x => ({ a: x.a.map(r => ({ ...r, pence: r.pounds * 100 })) }) },
        { to: 3, touches: ['old', 'b'], up: x => ({ old: [], b: x.old.map(r => ({ ...r, moved: true })) }), remove: ['old'] }];
      const v1 = await new app.Database('mig', M1).open();
      await v1.put('a', { id: '1', date: '2030-01-01', kind: 'k', pounds: 2 }); await v1.put('old', { id: 'x' }); await v1.put('meta', { id: 'lock', v: 1 });
      await app.savePhoto(new Blob([new Uint8Array(9)]), v1);
      const oldBackup = (await app.buildBackup({ idb: v1.idb })).blob;
      v1.close();
      const reasons = [], before = idb => app.makeSafetyCopy(idb, 'before an app update', 'mig-safety').then(() => reasons.push(idb.version));

      // 1. no safety copy, no update
      const stopped = await fails(() => new app.Database('mig', M3).open({ beforeUpgrade: () => { throw new Error('no space'); } }));
      // 2. a step that breaks rolls all the way back
      const broke = await fails(() => new app.Database('mig', [...M3.slice(0, 2), { to: 3, touches: ['old'], up() { throw new Error('step broke'); } }]).open({ beforeUpgrade: before }));
      // 2b. one that only fails while writing also rolls back, and the next update still works
      const broke2 = await fails(() => new app.Database('mig', [...M3.slice(0, 2), { to: 3, touches: ['b'], up: () => ({ b: [{ id: 'z', f() {} }] }) }]).open({ beforeUpgrade: before }));
      const still = await app.openExisting('mig'), version = still.version, raw = await app.dumpIdb(still); still.close();
      // 3. the real update
      const v3 = await new app.Database('mig', M3).open({ beforeUpgrade: before });
      const strip = r => r.map(({ createdAt, updatedAt, ...x }) => x);
      const out = {
        stopped, broke, broke2, version, rawA: strip(raw.stores.a), a: strip(await v3.all('a')), b: strip(await v3.all('b')), stores: [...v3.idb.objectStoreNames],
        index: (await v3.between('a', '2029-12-31', '2030-01-01')).length,
        meta: (await v3.get('meta', 'lock')).v, photos: await v3.count('photos'), reasons, copies: (await app.listSafetyCopies('mig-safety')).map(c => [c.schemaVersion, c.reason, c.records]),
      };
      // 4. an old backup, and the old safety copy, both restore into the new format
      for (const [k, get] of [['fromFile', () => app.readBackup(oldBackup, { migrations: M3 })], ['fromCopy', async () => app.readSafetyCopy((await app.listSafetyCopies('mig-safety')).at(-1).id, 'mig-safety')]]) {
        const bk = await get(); await v3.delete('a', '1'); await v3.delete('b', 'x');
        await app.restoreBackup(bk, { database: v3, safetyName: 'mig-safety' });
        out[k] = [strip(await v3.all('a')), strip(await v3.all('b')), await v3.count('photos')];
      }
      // 5. opening again changes nothing; older app code refuses newer data
      v3.close(); let asked = 0; const again = await new app.Database('mig', M3).open({ beforeUpgrade: () => asked++ });
      again.close(); out.asked = asked; out.older = await fails(() => new app.Database('mig', M1).open());
      return out;
    });
    const a = [{ id: '1', date: '2030-01-01', kind: 'k', pounds: 2, pence: 200 }], b = [{ id: 'x', moved: true }];
    assert.equal(r.stopped, 'no space'); assert.equal(r.broke, 'step broke'); assert.notEqual(r.broke2, 'no error'); assert.equal(r.version, 1);
    assert.deepEqual(r.rawA, [{ id: '1', date: '2030-01-01', kind: 'k', pounds: 2 }]);
    assert.deepEqual([r.a, r.b, r.stores, r.index, r.meta, r.photos], [a, b, ['a', 'b', 'meta', 'photos'], 1, 1, 1]);
    assert.deepEqual(r.reasons, [1, 1, 1]); assert.deepEqual(r.copies, Array(3).fill([1, 'before an app update', 2]));
    assert.deepEqual(r.fromFile, [a, b, 1]); assert.deepEqual(r.fromCopy, [a, b, 1]);
    assert.equal(r.asked, 0); assert.match(r.older, /newer version/);
  });

  await it('a save that storage never starts is reported, not left spinning', async () => {
    const r = await d.run(async () => {
      const { db } = app; await db.open(); await db.put('tasks', { id: 'a', v: 1 }); db.patience = 300;
      const other = await app.openExisting('m77-life-ops'); // another page holding a read open
      let hold = true; const t = other.transaction('tasks', 'readonly'), spin = () => { if (hold) t.objectStore('tasks').count().onsuccess = spin; }; spin();
      const message = await fails(() => db.put('tasks', { id: 'a', v: 2 }));
      hold = false; await new Promise(ok => { t.oncomplete = ok; }); other.close();
      const kept = (await db.get('tasks', 'a')).v; await db.put('tasks', { id: 'a', v: 3 });
      db.patience = 8000;
      return { message, kept, after: (await db.get('tasks', 'a')).v };
    });
    assert.match(r.message, /isn’t responding, so nothing was saved/); assert.deepEqual([r.kept, r.after], [1, 3]);
  });

  await it('a setup file is safe to run twice and never overwrites without asking', async () => {
    const r = await d.run(async raw => {
      const { db } = app; await db.open(); const out = {};
      const plan = async x => app.planImport(app.parseSetup(JSON.stringify(x))), tally = p => p.items.reduce((n, i) => ({ ...n, [i.status]: (n[i.status] ?? 0) + 1 }), {});
      await db.put('habits', { id: 'mine', name: 'example GOOD habit', kind: 'good' }); // typed by hand, same name
      const first = await plan(raw); out.first = tally(first);
      const [x, y] = await Promise.all([app.applyImport(first), app.applyImport(first)]); // double tap
      out.applied = [x, y];
      const snap = await everything(db.idb).then(s => s.replace(/"(updatedAt|importedAt)":"[^"]*"/g, ''));
      out.second = tally(await plan(raw)); out.again = await app.applyImport(await plan(raw));
      out.stable = snap === (await everything(db.idb)).replace(/"(updatedAt|importedAt)":"[^"]*"/g, '');
      // you edit one, add to one, delete one
      const ev = await db.get('lifeDates', 'setup.example-event'); await db.put('lifeDates', { ...ev, title: 'My edit', extra: 'kept' });
      await db.delete('weeklyTargets', 'setup.example-target');
      const third = await plan(raw); out.third = tally(third);
      out.keep = await app.applyImport(third); out.mine = (await db.get('lifeDates', 'setup.example-event')).title; out.gone = await db.get('weeklyTargets', 'setup.example-target') ?? null;
      // an edit made after the preview still wins, even if you chose the file
      const late = await plan(raw); await db.put('lifeDates', { ...ev, title: 'Later edit', extra: 'kept' });
      await app.applyImport(late, new Set(['lifeDates/setup.example-event'])); out.late = (await db.get('lifeDates', 'setup.example-event')).title;
      // choosing the file replaces its fields and keeps yours
      out.use = await app.applyImport(await plan(raw), new Set(['lifeDates/setup.example-event', 'weeklyTargets/setup.example-target']));
      const e2 = await db.get('lifeDates', 'setup.example-event'); out.after = [e2.title, e2.extra, !!await db.get('weeklyTargets', 'setup.example-target')];
      out.habits = (await db.all('habits')).length;
      return out;
    }, setup);
    const n = r.first.new;
    assert.ok(n >= 10); assert.deepEqual(r.first, { new: n, similar: 1 });
    assert.deepEqual(r.applied, [{ added: n, replaced: 0, kept: 1, same: 0 }, { added: 0, replaced: 0, kept: 1, same: n }]);
    assert.deepEqual(r.second, { same: n, similar: 1 }); assert.equal(r.again.added, 0); assert.equal(r.stable, true);
    assert.deepEqual(r.third, { same: n - 2, changed: 1, deleted: 1, similar: 1 });
    assert.equal(r.keep.added + r.keep.replaced, 0); assert.equal(r.mine, 'My edit'); assert.equal(r.gone, null);
    assert.equal(r.late, 'Later edit');
    assert.deepEqual(r.after, ['Example event', 'kept', true]); assert.equal(r.habits, 2);
  });
}))));
