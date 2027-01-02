import { h } from '../../vendor/preact.js';
import { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from '../../vendor/preact-hooks.js';
import htm from '../../vendor/htm.js';
import { icon } from './icons.js';
import { UserError } from '../core/util.js';
import { typing } from '../core/updates.js';
import { db } from '../core/db.js';

export const html = htm.bind(h);
export { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo };

// Re-reads whenever one of `stores` changes. undefined until the first read.
export function useLive(read, stores, deps = []) {
  const [v, set] = useState();
  useEffect(() => {
    let live = true;
    const run = () => read().then(x => live && set(() => x), e => e?.name !== 'AbortError' && console.error(e));
    run();
    const off = db.subscribe(ch => { if (!stores || ch.some(s => stores.includes(s))) run(); });
    return () => { live = false; off(); };
  }, deps);
  return v;
}
export function useStore(store) {
  const [, tick] = useState(0);
  useEffect(() => store.subscribe(() => tick(n => n + 1)), []);
  return store;
}

// One action at a time: a second tap while it runs does nothing.
export function useAction(fn) {
  const busyRef = useRef(false), [busy, setBusy] = useState(false), [error, setError] = useState(null);
  const run = async (...a) => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setError(null);
    try { return await fn(...a); }
    catch (e) {
      if (!(e instanceof UserError)) console.error(e);
      setError(e instanceof UserError ? e : new UserError(`That didn’t work: ${e?.message || e}. Your data hasn’t been changed.`));
    } finally { busyRef.current = false; setBusy(false); }
  };
  return { run, busy, error, clear: () => setError(null) };
}

// Tells the updater something here is half-typed.
export function useTyping(on) {
  const id = useRef({}).current;
  useEffect(() => { typing.set(id, !!on); return () => typing.set(id, false); }, [!!on]);
}

export const Icon = ({ name }) => html`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icon(name)}</svg>`;

export function Page({ title, back, children }) {
  const ref = useRef();
  useEffect(() => { document.title = `${title} · Life Ops`; ref.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); }, [title]);
  return html`<main class="page">
    ${back && html`<a class="back" href=${`#/${back.to}`}><${Icon} name="back" />${back.label}</a>`}
    <h1 tabindex="-1" ref=${ref}>${title}</h1>
    ${children}
  </main>`;
}
export const Card = ({ title, children, class: c = '' }) => html`<section class=${`card ${c}`}>${title && html`<h2>${title}</h2>`}${children}</section>`;

export function Button({ children, kind = '', busy, icon: i, ...p }) {
  return html`<button type="button" class=${`btn ${kind}`} aria-busy=${busy ? 'true' : undefined} disabled=${busy} ...${p}>
    ${i && html`<${Icon} name=${i} />`}<span>${children}</span></button>`;
}
export const LinkRow = ({ to, icon: i, title, detail }) => html`<a class="row" href=${`#/${to}`}>
  ${i && html`<span class="row-icon"><${Icon} name=${i} /></span>`}
  <span class="row-text"><b>${title}</b>${detail && html`<small>${detail}</small>`}</span><${Icon} name="chevron" /></a>`;
export const InfoRow = ({ title, value, tone }) => html`<div class="row"><span class="row-text">${title}</span><span class=${`value ${tone ?? ''}`}>${value}</span></div>`;

export const Note = ({ tone = '', title, children, actions }) => html`<div class=${`note ${tone}`} role=${tone === 'bad' ? 'alert' : undefined}>
  ${title && html`<b>${title}</b>`}<div>${children}</div>${actions && html`<div class="actions">${actions}</div>`}</div>`;
export const ErrorNote = ({ error }) => error && html`<${Note} tone="bad">${error.message}
  ${error.list && html`<ul>${error.list.map(x => html`<li>${x}</li>`)}</ul>`}</${Note}>`;

let fieldId = 0;
export function Field({ label, hint, ...p }) {
  const id = useMemo(() => `f${++fieldId}`, []);
  return html`<div class="field"><label for=${id}>${label}</label><input id=${id} autocomplete="off" ...${p} />${hint && html`<small>${hint}</small>`}</div>`;
}
export function FilePick({ children, onFile, onFiles, busy, accept }) {
  // No "accept" filter unless it's for photos: iOS greys out file types it doesn't recognise.
  return html`<label class=${`btn ${busy ? 'busy' : ''}`}><${Icon} name=${accept ? 'camera' : 'file'} /><span>${children}</span>
    <input type="file" class="hidden-input" accept=${accept} multiple=${!!onFiles} disabled=${busy} onChange=${e => { const l = [...e.target.files]; e.target.value = ''; if (l.length) onFiles ? onFiles(l) : onFile(l[0]); }} /></label>`;
}
export function Choice({ label, value, options, onChange }) {
  return html`<div class="choice" role="radiogroup" aria-label=${label}>${options.map(([v, text]) => html`
    <button type="button" role="radio" aria-checked=${v === value ? 'true' : 'false'} onClick=${() => onChange(v)}>${text}</button>`)}</div>`;
}
export const Switch = ({ label, detail, on, onChange }) => html`<label class="row"><span class="row-text"><b>${label}</b>${detail && html`<small>${detail}</small>`}</span>
  <input type="checkbox" class="switch" role="switch" checked=${on} onChange=${e => onChange(e.target.checked)} /></label>`;

// Saves as you type: shortly after you stop, when you leave the screen, and when
// the app is put away. `save(value)` must write straight away (db.putNow).
export function useAutosave(save) {
  const pending = useRef(null), timer = useRef(0), saveRef = useRef(save), [state, setState] = useState('');
  saveRef.current = save;
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    if (!pending.current) return;
    const { value } = pending.current;
    pending.current = null;
    setState('saving');
    saveRef.current(value).then(() => { if (!pending.current) setState('saved'); }, e => {
      pending.current ??= { value }; setState(e instanceof UserError ? e.message : 'This couldn’t be saved. Keep this screen open and try again.');
    });
  }, []);
  const change = useCallback(value => {
    pending.current = { value }; setState('saving');
    clearTimeout(timer.current); timer.current = setTimeout(flush, 400);
  }, []);
  useEffect(() => { db.beforeLeave.add(flush); return () => { flush(); db.beforeLeave.delete(flush); }; }, []);
  useTyping(state && state !== 'saved');
  return { change, flush, state };
}
export const SaveState = ({ state }) => html`<p class="save-state" role="status">${state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : state && html`<span class="bad-text">${state}</span>`}</p>`;

// A form that survives the app closing. Kept in `meta`: this phone only, until you
// save or discard it. undefined while loading. `dirty` = there's something to lose.
const words = f => JSON.stringify({ ...f, id: null });
// `refresh(form, savedAt)` can bring an old draft up to date when it's opened again.
export function useDraft(key, start, refresh = f => f) {
  const id = `draft.${key}`, now = useRef(), first = useRef(start), [form, setForm] = useState(), [restored, setRestored] = useState(false);
  now.current = start;
  const auto = useAutosave(value => db.putNow('meta', { id, value }));
  useEffect(() => {
    let live = true;
    db.get('meta', id).then(d => { if (live) { first.current = now.current; setForm(d ? refresh(d.value, d.updatedAt) : first.current); setRestored(!!d); } });
    return () => { live = false; };
  }, [key]);
  const touched = useRef(false);
  useTyping(touched.current);
  // Typing that arrives while it's being cleared, or after it's closed, would bring the draft back.
  const shut = useRef(false), left = useRef(false);
  useLayoutEffect(() => () => { left.current = true; }, []); // at once: other tidying up waits a moment
  return {
    form, restored, dirty: !!form && words(form) !== words(first.current),
    set: patch => { if (shut.current || left.current) return; touched.current = true; setForm(f => { const n = { ...f, ...(typeof patch === 'function' ? patch(f) : patch) }; auto.change(n); return n; }); },
    // For a form that's about to close.
    clear: async () => {
      shut.current = true; auto.flush();
      try { await db.delete('meta', id); touched.current = false; first.current = now.current; setForm(first.current); setRestored(false); } finally { shut.current = false; }
    },
    // For a form that stays on screen: it starts afresh at once, from `next` if it's given, and what's typed from then on is kept.
    again: async next => { auto.flush(); touched.current = false; first.current = next ?? now.current; setForm(first.current); setRestored(false); await db.delete('meta', id); },
  };
}

// A panel from the bottom of the screen. Closing it never loses typing: if there's
// something to lose (`draft.dirty`, or `dirty`), it asks first.
export function Sheet({ title, draft, dirty = draft?.dirty, onClose, children }) {
  const ref = useRef(), keep = useRef(), [ask, setAsk] = useState(false);
  useEffect(() => { const d = ref.current; d.showModal(); document.body.classList.add('sheet-open'); return () => { document.body.classList.remove('sheet-open'); d.close(); }; }, []);
  useEffect(() => { if (ask) keep.current?.focus(); }, [ask]);
  const discard = async () => { try { await draft?.clear(); } catch (e) { console.error(e); } onClose(); };
  const close = () => { if (dirty) setAsk(true); else discard(); };
  return html`<dialog class="sheet" ref=${ref} aria-label=${title} onCancel=${e => { e.preventDefault(); close(); }}
    onClick=${e => { if (e.target === ref.current) close(); }}><div class="sheet-in">
    <div class="sheet-top"><div class="between"><h2 tabindex="-1" autofocus>${title}</h2>${!ask && html`<button type="button" class="btn small" onClick=${close}>Close</button>`}</div>
      ${ask && html`<div class="note warn" role="alertdialog" aria-label="Discard what you typed?"><b>Discard what you typed?</b><div class="actions">
        <button type="button" class="btn small main" ref=${keep} onClick=${() => setAsk(false)}>Keep editing</button>
        <button type="button" class="btn small danger" onClick=${discard}>Discard</button></div></div>`}</div>
    ${draft?.restored && html`<${Note}>Picked up where you left off.</${Note}>`}${children}</div></dialog>`;
}

export const intoView = el => el?.scrollIntoView({ block: 'center' }); // as a ref: for a question that could open off the screen

// Deletes on the second tap. `label` is for a screen reader, where the button alone doesn't say what it deletes.
export function Remove({ run, children = 'Delete', sure = 'Tap again to delete', kind = 'danger', label }) {
  const [ask, setAsk] = useState(false), go = useAction(async () => { if (!ask) { setAsk(true); return; } try { await run(); } finally { setAsk(false); } });
  return html`<${ErrorNote} error=${go.error} /><${Button} kind=${kind} busy=${go.busy} aria-label=${label && `${ask ? `${sure}: ` : ''}${label}`} onClick=${go.run}>${ask ? sure : children}</${Button}>`;
}

// For quick taps: every tap is saved, none are skipped while another is saving.
export function useWrites() {
  const [error, setError] = useState(null);
  return { error, go: p => p.then(() => setError(null), e => { console.error(e); setError(e instanceof UserError ? e : new UserError('That couldn’t be saved. Try again.')); }) };
}

// A tick that takes the first tap and ignores an accidental second one.
export function Tick({ on, label, detail, onChange, onOpen }) {
  const last = useRef(0);
  const tap = () => { const n = Date.now(); if (n - last.current < 500) return; last.current = n; onChange(!on); };
  return html`<div class="tick-row"><button type="button" class="tick" role="checkbox" aria-checked=${on ? 'true' : 'false'} aria-label=${label} onClick=${tap}><${Icon} name="tick" /></button>
    ${onOpen ? html`<button type="button" class="tick-text" onClick=${onOpen}><span class=${on ? 'done' : ''}>${label}</span>${detail && html`<small>${detail}</small>`}</button>`
      : html`<span class="tick-text" onClick=${tap}><span class=${on ? 'done' : ''}>${label}</span>${detail && html`<small>${detail}</small>`}</span>`}</div>`;
}
let areaId = 0;
export function Area({ label, hint, value, onValue, rows = 2, ...p }) {
  const id = useMemo(() => `a${++areaId}`, []), ref = useRef();
  // In a pop-up that isn't open yet there's nothing to measure, so it's measured again once it is.
  useEffect(() => { let wait = 0; const fit = () => { const t = ref.current; if (!t) return; t.style.height = 'auto'; if (t.scrollHeight) t.style.height = `${t.scrollHeight + 2}px`; else if (!wait) wait = requestAnimationFrame(fit); }; fit(); return () => cancelAnimationFrame(wait); }, [value]);
  return html`<div class="field"><label for=${id}>${label}</label>${hint && html`<small>${hint}</small>`}<textarea id=${id} ref=${ref} rows=${rows} value=${value ?? ''} onInput=${e => onValue(e.target.value)} ...${p}></textarea></div>`;
}
export function Select({ label, hint, value, options, onChange }) {
  const id = useMemo(() => `s${++areaId}`, []);
  return html`<div class="field"><label for=${id}>${label}</label><select id=${id} value=${value} onChange=${e => onChange(e.target.value)}>${options.map(([v, t]) => html`
    <option value=${v} selected=${v === value}>${t}</option>`)}</select>${hint && html`<small>${hint}</small>`}</div>`;
}
export const Chips = ({ label, value, options, onChange }) => html`<div class="field"><span class="label">${label}</span><div class="chips" role="group" aria-label=${label}>${options.map(([v, t]) => html`
  <button type="button" aria-pressed=${v === value ? 'true' : 'false'} onClick=${() => onChange(v)}>${t}</button>`)}</div></div>`;
