// Shared by the tests for the 0.11.0 fixes. Runs each one in a fresh browser, in both engines, with
// made-up data. ONLY=words runs the tests whose name has those words.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { serve } from '../../tools/serve.mjs';
import { launch, missing, ENGINES } from './driver.mjs';

export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const plus = (date, n) => new Date(Date.parse(date) + n * 864e5).toISOString().slice(0, 10);
export const picture = (n = 192) => [...readFileSync(new URL(`../../icons/icon-${n}.png`, import.meta.url))];

// Everything a test needs for one page: d (the browser), and the helpers below.
export function tools(d, url) {
  const rows = store => d.run(s => new Promise((ok, no) => { const r = indexedDB.open('m77-life-ops'); r.onerror = no; r.onsuccess = () => { const g = r.result.transaction(s).objectStore(s).getAll(); g.onsuccess = () => { r.result.close(); ok(g.result); }; }; }), store);
  const until = async (what, read, ok) => { const end = Date.now() + 6000; for (;;) { const v = await read(); if (ok(v)) return v; if (Date.now() > end) assert.fail(`${what}: ${JSON.stringify(v)}`); await sleep(40); } };
  const h = {
    d, url, rows,
    open: async hash => { await d.rest(); await d.goto('about:blank'); await d.goto(`${url}#/${hash}`); await d.see('More'); await d.waitFor(() => document.querySelector('h1')?.innerText); },
    go: async (hash, title) => { await d.run(h => { location.hash = `#/${h}`; }, hash); await d.waitFor(t => document.querySelector('h1')?.innerText.trim() === t, title, `the ${title} page`); },
    day: (n = 0) => d.run(async n => { const { lifeDay } = await import('/life-ops/js/core/prayer.js'), { addDays } = await import('/life-ops/js/core/dates.js'); return addDays(lifeDay(), n); }, n),
    seed: recs => d.run(async recs => { const { db } = await import('/life-ops/js/core/db.js'); for (const [s, l] of Object.entries(recs)) for (const r of l) await db.put(s, r); }, recs),
    // Written as it is, so a record can be dated in the past.
    raw: (store, rec) => d.run(([s, r]) => new Promise((ok, no) => { const q = indexedDB.open('m77-life-ops'); q.onerror = no; q.onsuccess = () => { const t = q.result.transaction(s, 'readwrite'); t.objectStore(s).put(r); t.oncomplete = () => { q.result.close(); ok(); }; }; }), [store, rec]),
    one: (store, id, ok = r => !!r) => until(`${store} ${id}`, async () => (await rows(store)).find(r => r.id === id) ?? null, ok),
    count: (store, n) => until(`${n} in ${store}`, () => rows(store), l => l.length === n),
    drafts: async () => (await rows('meta')).filter(m => m.id.startsWith('draft.')).map(m => m.id),
    noDrafts: () => until('no drafts', h.drafts, l => !l.length),
    value: label => d.waitFor(l => { const lab = [...document.querySelectorAll('.field label')].filter(e => e.innerText === l).at(-1), i = lab && document.getElementById(lab.htmlFor); return i ? { v: i.value } : false; }, label, `a field called "${label}"`).then(x => x.v),
    holds: (label, v) => d.waitFor(([l, v]) => { const lab = [...document.querySelectorAll('.field label')].filter(e => e.innerText === l).at(-1); return lab && document.getElementById(lab.htmlFor).value === v; }, [label, v], `"${v}" in "${label}"`),
    fill: (name, v) => d.waitFor(([n, v]) => { const i = [...document.querySelectorAll('input')].find(e => e.getAttribute('aria-label') === n); if (!i) return false; i.focus(); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); return true; }, [name, v], `a box named "${name}"`),
    // The button, row or link whose words match, the last one if there are several.
    hit: (re, where = 'button,a') => d.waitFor(([r, w]) => { const b = [...document.querySelectorAll(w)].filter(e => new RegExp(r, 's').test(e.innerText.trim()) && !e.disabled).at(-1); b?.click(); return !!b; }, [re, where], `something like ${re}`),
    inSheet: text => d.waitFor(t => { const b = [...document.querySelectorAll('.sheet button')].find(b => b.innerText.trim() === t && !b.disabled); b?.click(); return !!b; }, text, `"${text}" in the form`),
    closed: () => d.waitFor(() => !document.querySelector('.sheet'), null, 'the form to close'),
    chips: group => d.run(g => [...document.querySelectorAll(`.sheet [aria-label="${g}"] button`)].map(b => [b.innerText.trim(), b.getAttribute('aria-pressed') === 'true']), group),
    hide: on => d.run(on => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => on ? 'hidden' : 'visible' }); document.dispatchEvent(new Event('visibilitychange')); }, on),
    setPasscode: async (pass = '2468') => { await h.go('settings/lock', 'Passcode'); await d.type('New passcode', pass); await d.type('New passcode again', pass); await d.tap('Save passcode'); await d.see('Save your recovery code'); await d.tap('I’ve saved it'); await d.tap('Done'); await d.see('Lock now'); },
    // Opens the app again, which always locks it.
    unlock: async (pass = '2468') => { await d.type('Passcode', pass); await d.tap('Unlock'); await d.gone('Enter your passcode'); },
  };
  return h;
}

export const both = (start, body) => test('both engines', { concurrency: 2 }, top => Promise.all(ENGINES.map(engine => top.test(engine, { skip: missing(engine) }, async t => {
  const s = await serve(), only = process.env.ONLY && new RegExp(process.env.ONLY); let d;
  t.after(async () => { await d?.stop(); await s.stop(); });
  const it = (name, fn) => (!only || only.test(name)) && t.test(name, async () => {
    await d?.stop(); d = await launch(engine); const h = tools(d, s.url); await h.open(start);
    await fn(h, await h.day()); if (d.errors) assert.deepEqual(d.errors, []);
  });
  await body({ it, engine, server: s });
}))));
