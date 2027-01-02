import { html, useState, useStore, useAction, useDraft, useWrites, Page, Card, Button, Field, Area, Chips, Select, Switch, Sheet, Tick, ErrorNote, Icon } from '../ui/kit.js';
import { Locked } from '../ui/locked.js';
import { lock } from '../core/lock.js';
import { db } from '../core/db.js';
import { isDay, daysBetween, formatDay } from '../core/dates.js';
import { UserError, uid, plural } from '../core/util.js';
import { countdown } from '../logic/day.js';
import { monthOf, monthName } from '../logic/mind.js';
import { pounds, exact, typed } from '../logic/money.js';
import { STATUS, LEAVE, SPARE, planWhen, monthText, isPast, isDoc, fullDay, potShares, needOf, stillToPay } from '../logic/life.js';
import { Form, Money, amount, Bar } from './money-ui.js';
import { inText, finishStep, docText } from './life-ui.js';
import { DateSheet } from './life-dates.js';
import { MemorySheet, MemoryCard } from './memories.js';

const change = (id, fn) => db.update('plans', id, old => old && fn(old));

// ---- name, when, who ----
const monthsFor = (today, value) => {
  const now = Number(today.slice(0, 4)), years = [...new Set([now - 1, now, now + 1, now + 2, now + 3, ...(value ? [Number(value.slice(0, 4))] : [])])].sort();
  return [['', 'No date yet'], ...years.flatMap(y => [[String(y), monthText(String(y))], ...Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`).map(m => [m, monthName(m)])])];
};
export function PlanSheet({ p, preset = {}, people, today, onClose }) {
  const start = p ? { id: p.id, title: p.title, status: p.status, month: p.month ?? '', start: p.start ?? '', end: p.end ?? '', who: p.who ?? '', notes: p.notes ?? '' } : { id: uid(), title: '', status: 'idea', month: '', start: '', end: '', who: '', notes: '', ...preset };
  const save = async f => {
    if (!f.title.trim()) throw new UserError('Give the plan a name.');
    if (f.start && !isDay(f.start)) throw new UserError('Choose the first day again.');
    if (f.end && !f.start) throw new UserError('Choose the first day too.');
    if (f.end && f.end < f.start) throw new UserError('The last day is before the first day.');
    if (p?.bookBy && f.start && p.bookBy > f.start) throw new UserError(`The book-by date, ${fullDay(p.bookBy)}, is after it starts. Change that first.`);
    await db.update('plans', f.id, old => ({ checklist: [], steps: [], docs: [], ...old, title: f.title.trim(), ...(!p && { status: f.status, doneOn: f.status === 'done' ? today : null }), month: f.start ? monthOf(f.start) : f.month || null, start: f.start || null, end: f.end || null, who: f.who.trim() || null, notes: f.notes.trim() || null }));
    if (!p) location.hash = `#/life/plan/${f.id}`;
  };
  const remove = p && { sure: 'Tap again to delete the plan. Its memories are kept', run: async () => { await db.delete('plans', p.id); location.hash = '#/life/year'; } };
  const has = (who, n) => who.split(',').some(w => w.trim() === n);
  return html`<${Form} title=${p ? 'Edit plan' : 'New plan'} name=${`plan.${p?.id ?? 'new'}`} start=${start} save=${save} onClose=${onClose} remove=${remove}>${(f, set) => html`
    <${Field} label="What’s the plan?" maxlength="200" value=${f.title} onInput=${e => set({ title: e.target.value })} />
    ${!p && html`<${Chips} label="Where is it up to?" value=${f.status} options=${STATUS} onChange=${v => set({ status: v })} />`}
    ${!f.start && html`<${Select} label="When?" value=${f.month} options=${monthsFor(today, f.month)} onChange=${v => set({ month: v })} />`}
    <${Field} label="First day, if you know it" type="date" value=${f.start} onInput=${e => set({ start: e.target.value, ...(!e.target.value && f.start && { month: monthOf(f.start) }) })} />
    ${(f.start || f.end) && html`<${Field} label="Last day, if it’s more than one" type="date" value=${f.end} onInput=${e => set({ end: e.target.value })} />`}
    <${Field} label="Who with? (optional)" maxlength="200" value=${f.who} onInput=${e => set({ who: e.target.value })} />
    ${people.length > 0 && html`<div class="chips" role="group" aria-label="People">${people.slice(0, 12).map(x => html`<button type="button" key=${x.id} aria-pressed=${has(f.who, x.name) ? 'true' : 'false'} onClick=${() => set(f => ({ who: has(f.who, x.name) ? f.who.split(',').map(w => w.trim()).filter(w => w && w !== x.name).join(', ') : [f.who.trim().replace(/,$/, ''), x.name].filter(Boolean).join(', ') }))}>${x.name}</button>`)}</div>`}
    <${Area} label="Notes (optional)" maxlength="5000" value=${f.notes} onValue=${v => set({ notes: v })} />`}</${Form}>`;
}

// ---- the plan's own page ----
export function PlanPage({ id, d, today }) {
  const p = d.plans.find(x => x.id === id), back = { to: 'life/year', label: 'Plans' }, { go, error } = useWrites(), [edit, setEdit] = useState(false), [memory, setMemory] = useState(false);
  if (!p) return html`<${Page} title="Plan" back=${back}><p class="muted">That plan isn’t here any more.</p></${Page}>`;
  const past = isPast(p, today), mine = d.memories.filter(m => m.planId === p.id).sort((a, b) => b.date.localeCompare(a.date)), status = v => go(change(p.id, old => ({ ...old, status: v, doneOn: v === 'done' ? old.doneOn ?? today : null })));
  return html`<${Page} title=${p.title} back=${back}>
    <${Card}><p>${planWhen(p)}${p.start && !past && p.status !== 'done' ? html`. <b>${inText({ date: p.start, endDate: p.end }, today)}</b>` : ''}</p>${p.who && html`<p class="muted">With ${p.who}</p>`}${p.notes && html`<p class="pre">${p.notes}</p>`}
      <${Chips} label="Where is it up to?" value=${p.status} options=${STATUS} onChange=${status} />${past && p.status !== 'done' && html`<p class="warn-text">Its date has passed. Mark it done, or change the date.</p>`}
      <${ErrorNote} error=${error} /><${Button} onClick=${() => setEdit(true)}>Edit name, dates and notes</${Button}></${Card}>
    ${p.status === 'done' && html`<${Button} kind="main" icon="camera" onClick=${() => setMemory(true)}>Add a memory</${Button}>`}
    <${Step} p=${p} today=${today} /><${PlanMoney} p=${p} d=${d} today=${today} /><${Checklist} p=${p} /><${Before} p=${p} d=${d} today=${today} />
    ${mine.length > 0 && html`<h2>Memories</h2>${mine.map(m => html`<${MemoryCard} key=${m.id} m=${m} d=${d} today=${today} />`)}`}
    ${p.status !== 'done' && html`<${Button} icon="camera" onClick=${() => setMemory(true)}>Add a memory</${Button}>`}
    ${edit && html`<${PlanSheet} p=${p} people=${d.people} today=${today} onClose=${() => setEdit(false)} />`}${memory && html`<${MemorySheet} planId=${p.id} plans=${d.plans} today=${today} onClose=${() => setMemory(false)} />`}</${Page}>`;
}

// ---- the next action ----
function Step({ p, today }) {
  const { go, error } = useWrites(), [edit, setEdit] = useState(false), s = p.step, done = [...(p.steps ?? [])].reverse(), late = s?.date && s.date < today;
  const redo = x => go(change(p.id, old => old.step ? old : { ...old, step: { text: x.text, date: null }, steps: old.steps.filter(y => y.id !== x.id) }));
  const save = async f => { const text = f.text.trim(); if (!text) throw new UserError('Write the next step.'); if (f.date && !isDay(f.date)) throw new UserError('Choose the day again.'); await change(p.id, old => ({ ...old, step: { text, date: f.date || null } })); };
  return html`<${Card}><div class="between"><h2>Next step</h2>${s && html`<button type="button" class="link" onClick=${() => setEdit(true)}>Change</button>`}</div>
    ${s ? html`<${Tick} on=${false} label=${s.text} detail=${s.date && html`<span class=${late ? 'warn-text' : ''}>${formatDay(s.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}, ${late ? `${plural(daysBetween(s.date, today), 'day')} late` : countdown({ date: s.date }, today).toLowerCase()}</span>`} onChange=${() => go(finishStep(p, today))} />`
      : html`<p class="muted">${done.length ? 'Done. What’s the next small thing?' : 'The one thing that moves this forward.'}</p><${Button} onClick=${() => setEdit(true)}>Add the next step</${Button}>`}
    ${done.length > 0 && html`<details><summary>${plural(done.length, 'step')} done</summary>${done.map(x => html`<div class="between row" key=${x.id}><span class="row-text">${x.text}<small>${fullDay(x.on)}</small></span>${!s && html`<button type="button" class="btn small" aria-label=${`Put back: ${x.text}`} onClick=${() => redo(x)}>Put back</button>`}</div>`)}</details>`}<${ErrorNote} error=${error} /></${Card}>
    ${edit && html`<${Form} title="Next step" name=${`step.${p.id}`} start=${{ text: s?.text ?? '', date: s?.date ?? '' }} save=${save} onClose=${() => setEdit(false)} remove=${s && { text: 'Remove this step', run: () => change(p.id, old => ({ ...old, step: null })) }}>${(f, set) => html`
      <${Field} label="What’s next?" maxlength="200" value=${f.text} onInput=${e => set({ text: e.target.value })} /><${Field} label="By (optional)" type="date" hint="It shows on Today from that day." value=${f.date} onInput=${e => set({ date: e.target.value })} />`}</${Form}>`}`;
}

// ---- cost, pot and what's needed a month. Behind the passcode, like the pots themselves. ----
function PlanMoney({ p, d, today }) {
  useStore(lock);
  const [ask, setAsk] = useState(false), [edit, setEdit] = useState(false);
  if (lock.locked) return ask ? html`<${Locked} what="this plan’s money" />` : html`<${Card}><h2>Money</h2><${Button} icon="lock" onClick=${() => setAsk(true)}>Unlock to see the money</${Button}></${Card}>`;
  const shares = potShares(d.plans, d.pots, today), pot = d.pots.find(x => x.id === p.potId), share = shares.get(p.id), n = needOf(p, shares, today), open = p.status !== 'done', by = n.by && (n.by.day ? fullDay(n.by.day) : monthName(n.by.month));
  const line = { covered: () => html`<p class="good-text"><b>${p.cost ? 'All covered. Nothing more to save.' : 'This one’s free.'}</b></p>`, 'no-date': () => html`<p><b>${exact(n.short)} still to save.</b></p><p class="muted">Choose a month to see how much that is a month.</p>`, past: () => html`<p class="warn-text"><b>${exact(n.short)} short, and ${by} has passed.</b></p><p class="muted">Change the date, or mark it done.</p>`, saving: () => html`<p class="big">${pounds(n.monthly)} <small>a month</small></p><p class="muted">${exact(n.short)} to go over ${plural(n.months, 'month')}${n.months === 1 ? ': this one' : ', this one included'}. Needed by ${by}.</p><${Bar} part=${p.cost - n.short} whole=${p.cost} />` }[n.state];
  return html`<${Card}><div class="between"><h2>Money</h2>${p.cost != null && html`<button type="button" class="link" onClick=${() => setEdit(true)}>Change</button>`}</div>
    ${p.cost == null ? html`<p class="muted">Add what it costs to see how much to save a month.</p><${Button} onClick=${() => setEdit(true)}>Add the cost</${Button}>`
      : html`${open && line()}<dl class="sums"><div><dt>Cost</dt><dd>${exact(p.cost)}</dd></div>${p.paid > 0 && html`<div><dt>Already paid</dt><dd>${exact(p.paid)}</dd></div>`}${open && pot && html`<div><dt>In ${pot.name}</dt><dd>${exact(pot.amount)}</dd></div>`}</dl>
        ${open && share && share.first.length > 0 && html`<p class="muted">${pot.name} is also for ${share.first.join(' and ')}, which comes first. ${share.amount ? `${exact(share.amount)} of it is left for this.` : stillToPay(p) ? 'None of it is left for this.' : ''}</p>`}${open && p.potId && !pot && html`<p class="warn-text">The pot this was linked to is gone. Choose another.</p>`}`}
    ${edit && html`<${MoneySheet} p=${p} pots=${d.pots} onClose=${() => setEdit(false)} />`}</${Card}>`;
}
function MoneySheet({ p, pots, onClose }) {
  const mine = pots.filter(x => x.kind === 'savings' || x.kind === 'investment').sort((a, b) => a.name.localeCompare(b.name));
  const save = async f => { const cost = amount(f.cost, 'the cost'), paid = f.paid.trim() ? amount(f.paid, 'what you’ve paid') : 0; if (paid > cost) throw new UserError('You’ve paid more than the cost. Check both amounts.'); await change(p.id, old => ({ ...old, cost, paid, potId: mine.some(x => x.id === f.potId) ? f.potId : null, payBy: f.payBy })); };
  return html`<${Form} title="Money for this plan" name=${`plan-money.${p.id}`} start=${{ cost: typed(p.cost), paid: p.paid ? typed(p.paid) : '', potId: p.potId ?? '', payBy: p.payBy ?? 'start' }} save=${save} onClose=${onClose} remove=${p.cost != null && { text: 'Remove the cost', run: () => change(p.id, old => ({ ...old, cost: null, paid: 0, potId: null })) }}>${(f, set) => html`
    <${Money} label="What will it cost?" value=${f.cost} onValue=${v => set({ cost: v })} /><${Money} label="Already paid (optional)" value=${f.paid} onValue=${v => set({ paid: v })} />
    <${Select} label="Savings pot" hint=${mine.length ? 'What’s in it counts towards the cost. Update the pot in Money.' : 'Add a pot in Money, Savings, and it can be linked here.'} value=${f.potId} options=${[['', 'None'], ...mine.map(x => [x.id, `${x.name}, ${exact(x.amount)}`])]} onChange=${v => set({ potId: v })} />
    ${p.bookBy && html`<${Chips} label="When do you need the money?" value=${f.payBy} options=${[['start', 'When it starts'], ['book', 'By the book-by date']]} onChange=${v => set({ payBy: v })} />`}`}</${Form}>`;
}

// ---- checklist ----
function Checklist({ p }) {
  const draft = useDraft(`check.${p.id}`, { id: uid(), text: '' }), { go, error } = useWrites(), [edit, setEdit] = useState(null), list = p.checklist ?? [], left = list.filter(i => !i.done).length;
  const items = fn => change(p.id, old => ({ ...old, checklist: fn(old.checklist ?? []) }));
  const add = useAction(async () => { const { id, text } = draft.form; if (!text.trim()) throw new UserError('Write it first.'); await items(l => [...l.filter(i => i.id !== id), { id, text: text.trim(), done: false }]); draft.set({ id: uid(), text: '' }); });
  if (!draft.form) return null;
  return html`<${Card}><div class="between"><h2>Checklist</h2>${list.length > 0 && html`<small>${left ? `${left} left` : 'All done'}</small>`}</div>
    ${list.length > 0 && html`<div>${list.map(i => html`<${Tick} key=${i.id} on=${i.done} label=${i.text} onChange=${v => go(items(l => l.map(x => x.id === i.id ? { ...x, done: v } : x)))} onOpen=${() => setEdit(i)} />`)}</div>`}
    <form class="stack" onSubmit=${e => { e.preventDefault(); add.run(); }}><div class="quick"><${Field} label="Add to the checklist" maxlength="200" value=${draft.form.text} onInput=${e => draft.set({ text: e.target.value })} /><${Button} type="submit" busy=${add.busy}>Add</${Button}></div><${ErrorNote} error=${add.error ?? error} /></form>
    ${edit && html`<${Form} key=${edit.id} title="Checklist" name=${`check.${p.id}.${edit.id}`} start=${{ text: edit.text }} save=${async f => { const text = f.text.trim(); if (!text) throw new UserError('Write it first.'); await items(l => l.map(x => x.id === edit.id ? { ...x, text } : x)); }} onClose=${() => setEdit(null)} remove=${{ text: 'Remove', sure: 'Tap again to remove it', run: () => items(l => l.filter(x => x.id !== edit.id)) }}>${(f, set) => html`<${Field} label="Text" maxlength="200" value=${f.text} onInput=${e => set({ text: e.target.value })} />`}</${Form}>`}</${Card}>`;
}

// ---- book by, leave, passports and visas ----
function Before({ p, d, today }) {
  const [edit, setEdit] = useState(''), docs = (p.docs ?? []).map(id => d.dates.find(x => x.id === id && isDoc(x))).filter(Boolean), open = p.status !== 'done', booked = p.status === 'booked' || !open;
  const late = !booked && p.bookBy && p.bookBy < today, row = (k, title, detail, value, warn) => html`<button type="button" class="row" onClick=${() => setEdit(k)}><span class="row-text"><b>${title}</b>${detail && html`<small class=${warn ? 'warn-text' : ''}>${detail}</small>`}</span><span class="value">${value}</span><${Icon} name="chevron" /></button>`;
  const leave = LEAVE.find(([k]) => k === (p.leave ?? 'none'))[1];
  return html`<${Card} class="rows"><h2 class="row-title">Before you go</h2>
      ${row('book', 'Book by', p.bookBy && (booked ? 'Booked' : late ? `${plural(daysBetween(p.bookBy, today), 'day')} ago, and not booked yet` : inText({ date: p.bookBy }, today)), p.bookBy ? fullDay(p.bookBy) : 'Not set', late)}
      ${row('leave', 'Leave from work', p.leaveDays && p.leave !== 'none' ? plural(p.leaveDays, 'day') : null, leave)}
      ${row('docs', 'Passports and visas', null, docs.length ? plural(docs.length, 'chosen', 'chosen') : 'None chosen')}
      ${docs.map(x => { const bad = docText(x, p); return html`<div class="row" key=${x.id}><span class="row-text">${x.title}<small class=${bad ? 'warn-text' : ''}>${x.date < today ? 'Ran' : 'Runs'} out ${fullDay(x.date)}${bad ? `, ${bad}` : ''}</small></span></div>`; })}</${Card}>
    ${edit === 'docs' && html`<${Docs} p=${p} d=${d} onClose=${() => setEdit('')} />`}${(edit === 'book' || edit === 'leave') && html`<${BeforeSheet} p=${p} what=${edit} onClose=${() => setEdit('')} />`}`;
}
function BeforeSheet({ p, what, onClose }) {
  const save = async f => {
    if (what === 'book') { if (f.bookBy && !isDay(f.bookBy)) throw new UserError('Choose the day again.'); if (f.bookBy && p.start && f.bookBy > p.start) throw new UserError('That’s after the plan starts.'); await change(p.id, old => ({ ...old, bookBy: f.bookBy || null })); return; }
    const n = f.days.trim() === '' ? null : Number(f.days.replace(',', '.')); if (f.leave !== 'none' && n !== null && !(n > 0 && n <= 365 && Number.isInteger(n * 2))) throw new UserError('Write the days as a number, like 5 or 2.5.');
    await change(p.id, old => ({ ...old, leave: f.leave, leaveDays: f.leave === 'none' ? null : n }));
  };
  return html`<${Form} title=${what === 'book' ? 'Book by' : 'Leave from work'} name=${`before.${what}.${p.id}`} start=${what === 'book' ? { bookBy: p.bookBy ?? '' } : { leave: p.leave ?? 'none', days: p.leaveDays ? String(p.leaveDays) : '' }} save=${save} onClose=${onClose} remove=${what === 'book' && p.bookBy && { text: 'Remove the date', run: () => change(p.id, old => ({ ...old, bookBy: null })) }}>${(f, set) => what === 'book'
    ? html`<${Field} label="Book it by" type="date" hint="You’re warned 30, 7 and 1 day before, until it’s booked." value=${f.bookBy} onInput=${e => set({ bookBy: e.target.value })} />`
    : html`<${Chips} label="Leave" value=${f.leave} options=${LEAVE} onChange=${v => set({ leave: v })} />${f.leave !== 'none' && html`<${Field} label="How many days?" inputmode="decimal" value=${f.days} onInput=${e => set({ days: e.target.value })} />`}`}</${Form}>`;
}
function Docs({ p, d, onClose }) {
  const { go, error } = useWrites(), [add, setAdd] = useState(false), all = d.dates.filter(isDoc).sort((a, b) => a.title.localeCompare(b.title)), pick = (id, on) => change(p.id, old => ({ ...old, docs: on ? [...new Set([...(old.docs ?? []), id])] : (old.docs ?? []).filter(x => x !== id) }));
  if (add) return html`<${DateSheet} kind="passport" onSaved=${id => pick(id, true)} onClose=${() => setAdd(false)} />`;
  return html`<${Sheet} title="Passports and visas" onClose=${onClose}><div class="stack">
    ${all.length ? html`<div class="rows">${all.map(x => html`<${Switch} key=${x.id} label=${x.title} detail=${`Runs out ${fullDay(x.date)}`} on=${(p.docs ?? []).includes(x.id)} onChange=${v => go(pick(x.id, v))} />`)}</div>` : html`<p class="muted">Add each one once, and use it for every trip.</p>`}
    <${Button} icon="plus" onClick=${() => setAdd(true)}>Add a passport or visa</${Button}>
    <${Chips} label="Months a passport needs left after the trip" value=${p.spare ?? SPARE} options=${[[0, 'None'], [3, '3'], [6, '6']]} onChange=${v => go(change(p.id, old => ({ ...old, spare: v })))} />
    <p class="muted">Every country has its own rule. Check <a class="source link-in" href="https://www.gov.uk/foreign-travel-advice" target="_blank" rel="noopener noreferrer">GOV.UK travel advice</a> for yours.</p><${ErrorNote} error=${error} /></div></${Sheet}>`;
}
