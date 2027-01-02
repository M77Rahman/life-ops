import { html, useState, useAction, useWrites, Card, Button, Field, Select, Chips, ErrorNote } from '../ui/kit.js';
import { db, req } from '../core/db.js';
import { UserError, uid } from '../core/util.js';
import { EVERY, HOW, contactId, nudge, fullDay } from '../logic/life.js';
import { Form, pastDay } from './money-ui.js';
import { Person } from './life-ui.js';

// Who to keep in touch with. A nudge is optional, and nothing is ever scored.
export function People({ d, today }) {
  const [edit, setEdit] = useState(undefined), list = d.people.map(p => [p, nudge(p, d.log, today).due]).sort(([a, x], [b, y]) => y - x || a.name.localeCompare(b.name)).map(([p]) => p);
  return html`<${Button} kind="main" icon="plus" onClick=${() => setEdit(null)}>Add someone</${Button}>
    ${list.length ? list.map(p => html`<${Card} key=${p.id}><${Person} p=${p} d=${d} today=${today} onOpen=${setEdit} /></${Card}>`) : html`<p class="muted">People you want to keep close. One tap when you’ve called or seen them.</p>`}
    ${edit !== undefined && html`<${PersonSheet} key=${edit?.id ?? 'new'} p=${edit} d=${d} today=${today} onClose=${() => setEdit(undefined)} />`}`;
}

export function PersonSheet({ p, d, today, onClose }) {
  const save = async f => {
    const name = f.name.trim(), every = f.every ? Number(f.every) : null; if (!name) throw new UserError('Write their name.');
    await db.update('people', f.id, old => ({ ...old, name, every, since: every ? old?.every ? old.since : today : null }));
  };
  const remove = p && { text: 'Remove this person', sure: 'Tap again to remove them and their history', run: () => db.tx(['people', 'contactLog'], 'readwrite', async t => { await req(t.objectStore('people').delete(p.id)); for (const c of await req(t.objectStore('contactLog').getAll())) if (c.personId === p.id) await req(t.objectStore('contactLog').delete(c.id)); }) };
  return html`<${Form} title=${p ? p.name : 'Add someone'} name=${`person.${p?.id ?? 'new'}`} start=${{ id: p?.id ?? uid(), name: p?.name ?? '', every: p?.every ? String(p.every) : '' }} save=${save} onClose=${onClose} remove=${remove}>${(f, set) => html`
    <${Field} label="Name" maxlength="80" value=${f.name} onInput=${e => set({ name: e.target.value })} />
    <${Select} label="Remind me to catch up" hint="Only in the app, and only when it’s been that long." value=${f.every} options=${EVERY.map(([n, t]) => [n ? String(n) : '', t])} onChange=${v => set({ every: v })} />
    ${p && html`<${History} p=${p} d=${d} today=${today} />`}`}</${Form}>`;
}
function History({ p, d, today }) {
  const { go, error } = useWrites(), [date, setDate] = useState(today), [how, setHow] = useState('called'), list = d.log.filter(c => c.personId === p.id).sort((a, b) => b.date.localeCompare(a.date));
  const add = useAction(async () => { pastDay(date, today); await db.put('contactLog', { id: contactId(date, p.id, how), date, personId: p.id, how }); });
  return html`<details><summary>Add another day</summary><div class="stack"><${Chips} label="What was it?" value=${how} options=${HOW} onChange=${setHow} /><${Field} label="Day" type="date" max=${today} value=${date} onInput=${e => setDate(e.target.value)} /><${ErrorNote} error=${add.error} /><${Button} busy=${add.busy} onClick=${add.run}>Add this day</${Button}></div></details>
    ${list.length > 0 && html`<details><summary>Earlier</summary>${list.slice(0, 30).map(c => html`<div class="row" key=${c.id}><span class="row-text">${HOW.find(([h]) => h === c.how)[1]}<small>${fullDay(c.date)}</small></span><button type="button" class="btn small" aria-label=${`Remove ${fullDay(c.date)}`} onClick=${() => go(db.delete('contactLog', c.id))}>Remove</button></div>`)}</details>`}<${ErrorNote} error=${error} />`;
}
