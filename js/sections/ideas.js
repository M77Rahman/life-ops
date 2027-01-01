import { html, useState, useLive, useAction, useDraft, Card, Button, Field, Chips, Sheet, ErrorNote, Icon } from '../ui/kit.js';
import { db } from '../core/db.js';
import { UserError, uid } from '../core/util.js';

// Ideas sorted by how long they take, kept in settings as [{ id, minutes, text }].
// Used for "Got extra time?" and the boredom menu.
export const useIdeas = (id, start) => useLive(async () => (await db.get('settings', id))?.value ?? start, ['settings']);
export function IdeaList({ id, start, lengths, top }) {
  const list = useIdeas(id, start), draft = useDraft(`idea.${id}`, { id: uid(), minutes: lengths[0][0], text: '' }), [edit, setEdit] = useState(null);
  const add = useAction(async () => {
    const text = draft.form.text.trim(), item = draft.form.id, { minutes } = draft.form;
    if (!text) throw new UserError('Write the idea first.');
    await db.update('settings', id, old => ({ ...old, value: [...(old?.value ?? start).filter(i => i.id !== item), { id: item, minutes, text }] })); draft.set({ id: uid(), text: '' });
  });
  if (!list || !draft.form) return null;
  const groups = lengths.map(([m, , title]) => { const l = list.filter(i => i.minutes === m); return l.length > 0 && html`<${Card} class="rows" key=${m}><h2 class="row-title">${title}</h2>${l.map(i => html`<button type="button" class="row" key=${i.id} onClick=${() => setEdit(i)}><span class="row-text">${i.text}</span><${Icon} name="chevron" /></button>`)}</${Card}>`; });
  return html`${top && groups}<form onSubmit=${e => { e.preventDefault(); add.run(); }}><${Card}>
      <${Field} label="New idea" maxlength="200" value=${draft.form.text} onInput=${e => draft.set({ text: e.target.value })} />
      <${Chips} label="Needs" value=${draft.form.minutes} options=${lengths.map(([m, short]) => [m, short])} onChange=${v => draft.set({ minutes: v })} />
      <${ErrorNote} error=${add.error} /><${Button} type="submit" kind=${top ? '' : 'main'} busy=${add.busy}>Add idea</${Button}></${Card}></form>${!top && groups}
    ${edit && html`<${IdeaSheet} key=${edit.id} list=${id} start=${start} lengths=${lengths} item=${edit} onClose=${() => setEdit(null)} />`}`;
}
function IdeaSheet({ list, start, lengths, item, onClose }) {
  const draft = useDraft(`idea.${list}.${item.id}`, { text: item.text, minutes: item.minutes }), close = async () => { await draft.clear(); onClose(); };
  const write = fn => db.update('settings', list, old => ({ ...old, value: fn(old?.value ?? start) }));
  const save = useAction(async () => { const text = draft.form.text.trim(); if (!text) throw new UserError('Write the idea first.'); await write(l => l.map(i => i.id === item.id ? { ...i, text, minutes: draft.form.minutes } : i)); await close(); });
  const del = useAction(async () => { await write(l => l.filter(i => i.id !== item.id)); await close(); });
  if (!draft.form) return null;
  return html`<${Sheet} title="Edit idea" draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="Idea" maxlength="200" value=${draft.form.text} onInput=${e => draft.set({ text: e.target.value })} />
    <${Chips} label="Needs" value=${draft.form.minutes} options=${lengths.map(([m, short]) => [m, short])} onChange=${v => draft.set({ minutes: v })} />
    <${ErrorNote} error=${save.error ?? del.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}><${Button} kind="danger" busy=${del.busy} onClick=${del.run}>Remove</${Button}></form></${Sheet}>`;
}
