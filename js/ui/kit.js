import { h } from '../../vendor/preact.js';
import { useState, useEffect, useRef, useCallback, useMemo } from '../../vendor/preact-hooks.js';
import htm from '../../vendor/htm.js';
import { icon } from './icons.js';
import { UserError } from '../core/util.js';
import { typing } from '../core/updates.js';
import { db } from '../core/db.js';

export const html = htm.bind(h);
export { useState, useEffect, useRef, useCallback, useMemo };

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
export function FilePick({ children, onFile, busy }) {
  // No "accept" filter: iOS greys out file types it doesn't recognise.
  return html`<label class=${`btn ${busy ? 'busy' : ''}`}><${Icon} name="file" /><span>${children}</span>
    <input type="file" class="hidden-input" disabled=${busy} onChange=${e => { const f = e.target.files[0]; e.target.value = ''; if (f) onFile(f); }} /></label>`;
}
export function Choice({ label, value, options, onChange }) {
  return html`<div class="choice" role="radiogroup" aria-label=${label}>${options.map(([v, text]) => html`
    <button type="button" role="radio" aria-checked=${v === value ? 'true' : 'false'} onClick=${() => onChange(v)}>${text}</button>`)}</div>`;
}
export const Switch = ({ label, detail, on, onChange }) => html`<label class="row"><span class="row-text"><b>${label}</b>${detail && html`<small>${detail}</small>`}</span>
  <input type="checkbox" class="switch" role="switch" checked=${on} onChange=${e => onChange(e.target.checked)} /></label>`;
