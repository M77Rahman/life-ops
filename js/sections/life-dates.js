import { html, useState, useAction, useDraft, useWrites, Card, Button, Field, Area, Chips, Switch, Sheet, ErrorNote } from '../ui/kit.js';
import { db } from '../core/db.js';
import { addDays, daysBetween, isDay, formatDay } from '../core/dates.js';
import { UserError, uid } from '../core/util.js';
import { countdown } from '../logic/day.js';
import { KINDS, AHEAD, everything, once, isDoc, everyYear, fullDay } from '../logic/life.js';
import { OCCASIONS, HIJRI_SOURCES } from '../logic/hijri.js';
import { dayText } from './life-ui.js';
import { Remove } from './money-ui.js';

// A row for anything with a day. Your own dates and estimates open a form here; the rest have a page.
const opens = x => x.type === 'date' || x.type === 'passport' || x.type === 'visa' || (x.type === 'islamic' && x.item.by !== 'deen');
export function DayRow({ x, today, onOpen, detail }) {
  const inside = html`<span class="row-text"><b>${x.title}</b><small>${[x.date && dayText(x, today), detail].filter(Boolean).join('. ')}</small></span>${x.date && (x.endDate ?? x.date) >= today && html`<span class="value">${countdown(x, today)}</span>`}`;
  return opens(x) ? html`<button type="button" class="row" onClick=${() => onOpen(x)}>${inside}</button>` : html`<a class="row" href=${`#/${x.type === 'islamic' ? 'deen/ramadan' : x.to}`}>${inside}</a>`;
}
export const DaySheet = ({ x, today, onClose }) => x.type === 'islamic' ? html`<${IslamicSheet} o=${x.item} onClose=${onClose} />` : html`<${DateSheet} date=${x.item} today=${today} onClose=${onClose} />`;

export function Dates({ d, today }) {
  const [open, setOpen] = useState(undefined), [add, setAdd] = useState(null);
  const all = once(everything({ ...d.data, plans: [] }, today, today, addDays(today, AHEAD))), docs = all.filter(x => isDoc(x.item)), ahead = all.filter(x => !isDoc(x.item)), shown = new Set(all.flatMap(x => [x.id, x.item.own?.id]));
  const past = d.dates.filter(x => !shown.has(x.id) && (x.endDate ?? x.date) < today).sort((a, b) => b.date.localeCompare(a.date)).map(x => ({ key: x.id, id: x.id, type: 'date', title: isDoc(x) ? `${x.title} ran out` : x.title, date: x.date, endDate: x.endDate, expected: false, item: x }));
  const row = x => html`<${DayRow} key=${x.key} x=${x} today=${today} onOpen=${setOpen} detail=${x.type === 'date' && everyYear(x.item) ? 'Every year' : null} />`;
  return html`<${Button} kind="main" icon="plus" onClick=${() => setAdd('event')}>Add date</${Button}>
    <p class="muted">You’re warned in the app 30, 7 and 1 day before each one.</p>
    ${ahead.length ? html`<${Card} class="rows">${ahead.map(row)}</${Card}>` : html`<p class="muted">No dates ahead.</p>`}
    <a class="btn" href="#/life/islamic">Islamic dates</a>
    <h2>Passports and visas</h2>${docs.length > 0 && html`<${Card} class="rows">${docs.map(row)}</${Card}>`}<${Button} icon="plus" onClick=${() => setAdd('passport')}>Add a passport or visa</${Button}>
    ${past.length > 0 && html`<h2>Past</h2><${Card} class="rows">${past.map(row)}</${Card}>`}
    ${add && html`<${DateSheet} key=${`new.${add}`} kind=${add} today=${today} onClose=${() => setAdd(null)} />`}
    ${open && html`<${DaySheet} key=${open.key} x=${open} today=${today} onClose=${() => setOpen(undefined)} />`}`;
}

// `date` edits one you have. `kind` starts a new one. `onSaved` gets its id, so a plan can use it.
export function DateSheet({ date, kind = 'event', onSaved, onClose }) {
  const draft = useDraft(date ? `date.${date.id}` : kind === 'event' ? 'date.new' : `date.new.${kind}`, date ? { ...date, kind: date.kind ?? 'event' } : { id: uid(), title: '', date: '', expected: false, kind }), [sure, setSure] = useState(false);
  const f = draft.form, close = async () => { await draft.clear(); onClose(); };
  const save = useAction(async () => {
    const doc = isDoc(f), many = !doc && f.kind !== 'birthday';
    if (!f.title.trim()) throw new UserError('Give the date a name.');
    if (!isDay(f.date)) throw new UserError(doc ? 'Choose the day it runs out.' : 'Choose a date.');
    if (many && f.endDate && f.endDate < f.date) throw new UserError('The last day is before the first day.');
    if (many && f.endDate && f.yearly && daysBetween(f.date, f.endDate) > 360) throw new UserError('Something that lasts that long can’t come round every year.');
    await db.update('lifeDates', f.id, old => ({ ...old, kind: f.kind, title: f.title.trim(), date: f.date, endDate: many && f.endDate || null, expected: !doc && !!f.expected, yearly: many && f.kind !== 'islamic' && !!f.yearly, notes: f.notes?.trim() || null }));
    await onSaved?.(f.id); await close();
  });
  const del = useAction(async () => { if (!sure) { setSure(true); return; } await db.delete('lifeDates', date.id); await close(); });
  if (!f) return null;
  const doc = isDoc(f), on = k => e => draft.set({ [k]: e.target.value });
  return html`<${Sheet} title=${date ? 'Edit date' : doc ? 'New passport or visa' : 'New date'} draft=${draft} onClose=${onClose}><form class="stack" novalidate onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="Name" maxlength="200" hint=${doc ? `Whose it is${f.kind === 'visa' ? ', and where it’s for' : ''}. You don’t need to write its number.` : undefined} value=${f.title} onInput=${on('title')} />
    <${Chips} label="What is it?" value=${f.kind} options=${!date && kind !== 'event' ? KINDS.filter(([k]) => isDoc({ kind: k })) : KINDS} onChange=${v => draft.set({ kind: v })} />
    <${Field} label=${doc ? 'Runs out on' : 'Date'} type="date" value=${f.date} onInput=${on('date')} />
    ${!doc && f.kind !== 'birthday' && html`<${Field} label="Last day, if it’s more than one" type="date" value=${f.endDate ?? ''} onInput=${e => draft.set({ endDate: e.target.value || null })} />`}
    ${f.kind === 'birthday' ? html`<p class="muted">Comes round every year. 29 February is shown on the 28th in other years.</p>` : !doc && f.kind !== 'islamic' && html`<div class="rows"><${Switch} label="Every year" on=${!!f.yearly} onChange=${v => draft.set({ yearly: v })} /></div>`}
    ${!doc && f.kind !== 'birthday' && html`<${Chips} label="Is the date certain?" value=${!!f.expected} options=${[[false, 'Certain'], [true, 'Expected']]} onChange=${v => draft.set({ expected: v })} />`}
    <${Area} label="Notes (optional)" maxlength="1000" value=${f.notes ?? ''} onValue=${v => draft.set({ notes: v })} />
    <${ErrorNote} error=${save.error ?? del.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>
    ${date && html`<${Button} kind="danger" busy=${del.busy} onClick=${del.run}>${sure ? 'Tap again to delete' : 'Delete'}</${Button}>`}</form></${Sheet}>`;
}

// ---- Islamic dates ----
export function Islamic({ d, today }) {
  const { go, error } = useWrites(), [open, setOpen] = useState(null), list = once(everything({ ...d.data, plans: [] }, today, today, addDays(today, 400)).filter(x => x.type === 'islamic'));
  const set = (id, v) => go(db.update('settings', 'islamicDates', old => ({ ...old, value: { ...old?.value, [id]: v } })));
  return html`<${Card}><p><b>These are estimates.</b> They’re worked out from Saudi Arabia’s Umm al-Qura calendar. The real day depends on the moon being sighted, and can be a day or so either side.</p><p class="muted">When your mosque confirms one, tap it and change it. Each begins at sunset the evening before.</p></${Card}>
    ${list.length ? html`<${Card} class="rows">${list.map(x => html`<${DayRow} key=${x.key} x=${x} today=${today} onOpen=${setOpen} detail=${x.item.by === 'deen' ? 'Set in Deen' : x.item.by === 'you' ? `Set by you. Calculated: ${formatDay(x.item.estimate, { day: 'numeric', month: 'short' })}` : x.item.hijri} />`)}</${Card}>` : html`<p class="muted">None switched on.</p>`}
    <${Card} class="rows"><h2 class="row-title">Which ones to show</h2>${OCCASIONS.map(o => html`<${Switch} key=${o.id} label=${o.title} detail=${o.hijri} on=${d.on[o.id] ?? o.on} onChange=${v => set(o.id, v)} />`)}<${ErrorNote} error=${error} /></${Card}>
    <p class="muted small-text sources">${HIJRI_SOURCES.map(s => html`<a class="source" key=${s.url} href=${s.url} target="_blank" rel="noopener noreferrer">${s.name}</a>`)}</p>
    ${open && html`<${IslamicSheet} key=${open.key} o=${open.item} onClose=${() => setOpen(null)} />`}`;
}
const FAR = 3;
function IslamicSheet({ o, onClose }) {
  const draft = useDraft(`islamic.${o.id}`, { date: o.date, expected: o.expected }), f = draft.form, close = async () => { await draft.clear(); onClose(); };
  const save = useAction(async () => {
    if (!isDay(f.date)) throw new UserError('Choose a date.');
    if (Math.abs(daysBetween(o.estimate, f.date)) > FAR) throw new UserError(`That’s more than ${FAR} days from the calculated date, ${fullDay(o.estimate)}. Check the month.`);
    if (o.own) await db.update('lifeDates', o.own.id, old => ({ ...old, title: old?.title ?? o.title, kind: old?.kind ?? 'islamic', date: f.date, expected: f.expected }));
    else if (f.date !== o.estimate || !f.expected) await db.put('lifeDates', { id: o.id, occasion: o.occasion, kind: 'islamic', title: o.title, date: f.date, endDate: null, expected: f.expected });
    await close();
  });
  if (!f) return null;
  return html`<${Sheet} title=${o.title} draft=${draft} onClose=${onClose}><form class="stack" novalidate onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <p class="muted">${o.hijri}. Calculated: ${formatDay(o.estimate, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}. An estimate until the moon is sighted.</p>
    <${Field} label="Date" type="date" value=${f.date} onInput=${e => draft.set({ date: e.target.value })} />
    <${Chips} label="Has it been confirmed?" value=${f.expected} options=${[[true, 'Still an estimate'], [false, 'Confirmed']]} onChange=${v => draft.set({ expected: v })} />
    <${ErrorNote} error=${save.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>
    ${o.own && html`<${Remove} sure="Tap again to go back to the calculated date" run=${async () => { await db.delete('lifeDates', o.own.id); await close(); }}>Use the calculated date</${Remove}>`}</form></${Sheet}>`;
}
