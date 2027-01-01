import { html, useState, useLive, useAction, useDraft, Card, Button, Field, ErrorNote, Sheet, Icon } from './kit.js';
import { TEXTS, source } from '../logic/texts.js';
import { db } from '../core/db.js';
import { UserError, uid } from '../core/util.js';

// Links open outside the app, and only when tapped.
const links = (label, refs) => refs.length > 0 && html`<span>${label}: ${refs.map((r, i) => { const s = source(r); return html`${i ? ', ' : ''}<a class="source" href=${s.url} target="_blank" rel="noopener noreferrer">${s.name}</a>`; })}</span>`;
export const Sources = ({ refs, label = 'Source' }) => refs.length > 0 && html`<p class="muted small-text sources">${links(label, refs)}</p>`;

// Arabic by its key in texts.js, always with its source. A key with no checked text
// shows a marked placeholder, never a guess. `also` adds where the practice comes from.
export const Arabic = ({ id, also, label }) => { const t = TEXTS[id]; return t
  ? html`<div class="arabic"><div lang="ar" dir="rtl">${t.ar.map(l => html`<p>${l}</p>`)}</div><p class="muted small-text sources">${links(also?.some(r => r !== t.from) ? 'Text' : 'Source', [t.from])}${also && links(label, also.filter(r => r !== t.from))}</p></div>`
  : html`<p class="placeholder">[Arabic not added yet: no checked source]</p>`; };

// A list you can edit, kept in settings as [{ id, text, from? }].
export const useList = (id, start) => useLive(async () => (await db.get('settings', id))?.value ?? start, ['settings']);
export function ListEditor({ id, start, label, hint, empty }) {
  const list = useList(id, start), draft = useDraft(`list.${id}`, { id: uid(), text: '' }), [edit, setEdit] = useState(null);
  const add = useAction(async () => {
    const text = draft.form.text.trim(), item = draft.form.id;
    if (!text) throw new UserError('Write it first.');
    await db.update('settings', id, old => { const l = old?.value ?? start; return { ...old, value: [...l.filter(i => i.id !== item), { id: item, text }] }; });
    draft.set({ id: uid(), text: '' });
  });
  if (!list || !draft.form) return null;
  return html`<form onSubmit=${e => { e.preventDefault(); add.run(); }}><${Card}>
      <${Field} label=${label} hint=${hint} maxlength="500" value=${draft.form.text} onInput=${e => draft.set({ text: e.target.value })} />
      <${ErrorNote} error=${add.error} /><${Button} type="submit" kind="main" busy=${add.busy}>Add</${Button}></${Card}></form>
    ${list.length ? html`<${Card} class="rows">${list.map(i => html`<button type="button" class="row" key=${i.id} onClick=${() => setEdit(i)}><span class="row-text">${i.text}</span><${Icon} name="chevron" /></button>`)}</${Card}>` : html`<p class="muted">${empty}</p>`}
    ${edit && html`<${ItemSheet} key=${edit.id} list=${id} start=${start} item=${edit} onClose=${() => setEdit(null)} />`}`;
}
function ItemSheet({ list, start, item, onClose }) {
  const draft = useDraft(`item.${item.id}`, { text: item.text }), close = async () => { await draft.clear(); onClose(); };
  const write = fn => db.update('settings', list, old => ({ ...old, value: fn(old?.value ?? start) }));
  const save = useAction(async () => {
    const text = draft.form.text.trim(); if (!text) throw new UserError('Write it first.');
    // New words of your own no longer come from the old source.
    await write(l => l.map(i => i.id === item.id ? { id: i.id, text, ...(i.from && text === i.text && { from: i.from }) } : i)); await close();
  });
  const up = useAction(async () => { await write(l => { const at = l.findIndex(i => i.id === item.id); if (at < 1) return l; const n = [...l]; [n[at - 1], n[at]] = [n[at], n[at - 1]]; return n; }); onClose(); });
  const del = useAction(async () => { await write(l => l.filter(i => i.id !== item.id)); await close(); });
  if (!draft.form) return null;
  return html`<${Sheet} title="Edit" draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="Text" maxlength="500" value=${draft.form.text} onInput=${e => draft.set({ text: e.target.value })} />${item.from && html`<${Sources} refs=${[item.from]} />`}
    <${ErrorNote} error=${save.error ?? del.error ?? up.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>
    ${!draft.dirty && html`<${Button} busy=${up.busy} onClick=${up.run}>Move up</${Button}>`}<${Button} kind="danger" busy=${del.busy} onClick=${del.run}>Remove</${Button}></form></${Sheet}>`;
}
