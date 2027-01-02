import { html, useState, useAction, Card, Button, Field, Chips, Select, Sheet, ErrorNote, Icon, Remove, useDraft } from '../ui/kit.js';
import { db } from '../core/db.js';
import { isDay, addDays, daysBetween, formatDay } from '../core/dates.js';
import { UserError, uid, plural } from '../core/util.js';
import { dayName } from '../logic/tasks.js';
import { monthOf, lastOf } from '../logic/mind.js';
import { EVERY, WARN, unpaid, nextDue, lateFrom, fromNext, dueText, exact, typed, counted, newest } from '../logic/money.js';
import { Form, Money, amount, pastDay, nameOf } from './money-ui.js';

const day = d => formatDay(d, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), often = b => ({ month: 'Every month', week: 'Every week', year: 'Every year', once: 'Just once' })[b.every];
export function Bills({ d, today }) {
  const [edit, setEdit] = useState(undefined), [pay, setPay] = useState(null), end = [lastOf(monthOf(today)), addDays(today, WARN)].sort()[1], due = unpaid(d.bills, d.txs, end), paid = d.txs.filter(t => t.billId && counted(t) && t.date >= `${monthOf(today)}-01`).sort(newest), on = d.bills.map(b => ({ b, next: nextDue(b, d.txs, today) })).sort((x, y) => (x.next ?? '9').localeCompare(y.next ?? '9') || x.b.name.localeCompare(y.b.name)), total = due.reduce((n, u) => n + u.bill.amount, 0);
  return html`${due.length > 0 && html`<${Card} class="rows"><div class="between row-title"><h2>To pay</h2><small>${exact(total)}</small></div>${due.map(u => { const n = daysBetween(today, u.due); return html`<button type="button" class="row" key=${u.bill.id + u.due} onClick=${() => setPay(u)}><span class="row-text"><b>${u.bill.name}</b><small class=${n < 0 ? 'bad-text' : n <= WARN ? 'warn-text' : ''}>${dueText(u.due, today)}, ${day(u.due)}</small></span><span class="value">${exact(u.bill.amount)}</span><${Icon} name="chevron" /></button>`; })}</${Card}>`}
    ${paid.length > 0 && html`<${Card} class="rows"><h2 class="row-title">Paid this month</h2>${paid.map(t => html`<button type="button" class="row" key=${t.id} onClick=${() => setPay({ bill: d.bills.find(b => b.id === t.billId) ?? { id: t.billId, name: 'Removed bill' }, due: t.billDue, tx: t })}><span class="row-text"><b>${d.bills.find(b => b.id === t.billId)?.name ?? 'Removed bill'}</b><small>${dayName(t.date, today)}</small></span><span class="value good">${exact(-t.amount)}</span></button>`)}</${Card}>`}
    <${Button} kind=${d.bills.length ? '' : 'main'} icon="plus" onClick=${() => setEdit(null)}>Add a bill</${Button}>
    ${on.length ? html`<${Card} class="rows"><h2 class="row-title">All bills</h2>${on.map(({ b, next }) => html`<button type="button" class="row" key=${b.id} onClick=${() => setEdit(b)}><span class="row-text"><b>${b.name}</b><small>${often(b)}. ${next ? `Next ${day(next)}` : 'Nothing more due'}</small></span><span class="value">${exact(b.amount)}</span><${Icon} name="chevron" /></button>`)}</${Card}>` : html`<p class="muted">Add what goes out on a date, like rent or your phone. You’re warned 3 days before, here and on Today.</p>`}
    ${edit !== undefined && html`<${BillSheet} key=${edit?.id ?? 'new'} b=${edit} d=${d} today=${today} onClose=${() => setEdit(undefined)} />`}${pay && html`<${PaySheet} key=${pay.bill.id + pay.due} u=${pay} d=${d} today=${today} onClose=${() => setPay(null)} />`}`;
}

function BillSheet({ b, d, today, onClose }) {
  const next = b && (nextDue(b, d.txs, today) ?? b.start), fresh = f => !b || f.next !== next || f.every !== b.every;
  // An old date makes every payment since then late. You're asked before any are added.
  const made = f => ({ id: f.id, every: f.every, start: f.next, skipped: [], stopped: null }), lateOnes = f => fresh(f) && isDay(f.next) ? lateFrom(made(f), d.txs, today) : [];
  const save = async f => {
    const p = amount(f.amount); if (!f.name.trim()) throw new UserError('Write what the bill is for.'); if (!p) throw new UserError('Write an amount above zero.'); if (!isDay(f.next)) throw new UserError('Choose when it’s next due.');
    if (lateOnes(f).length && !f.late) throw new UserError('Choose what to do with the late ones.'); const from = f.late === 'skip' ? fromNext(made(f), d.txs, today) : made(f);
    await db.update('bills', f.id, old => ({ skipped: [], stopped: null, ...old, name: f.name.trim(), amount: p, every: f.every, categoryId: f.categoryId, ...((!old || fresh(f)) && { start: from.start, skipped: from.skipped }) }));
  };
  return html`<${Form} title=${b ? 'Edit bill' : 'New bill'} name=${`bill.${b?.id ?? 'new'}`} start=${b ? { id: b.id, name: b.name, amount: typed(b.amount), every: b.every, next, categoryId: b.categoryId, late: null } : { id: uid(), name: '', amount: '', every: 'month', next: '', categoryId: 'home', late: null }} save=${save} onClose=${onClose} remove=${b && { run: () => db.delete('bills', b.id), sure: 'Tap again. What you’ve paid stays in Spending' }}>${(f, set) => html`
    <${Field} label="Bill" maxlength="100" value=${f.name} onInput=${e => set({ name: e.target.value })} /><${Money} value=${f.amount} onValue=${v => set({ amount: v })} /><${Field} label="Next due" type="date" hint="On the 31st? Shorter months use their last day." value=${f.next} onInput=${e => set({ next: e.target.value, late: null })} />
    <${Chips} label="How often?" value=${f.every} options=${EVERY} onChange=${v => set({ every: v, late: null })} /><${Late} f=${f} list=${lateOnes(f)} next=${() => nextDue(fromNext(made(f), d.txs, today), d.txs, today)} set=${set} /><${Select} label="Category" value=${f.categoryId} options=${d.categories.filter(c => !c.gone || c.id === f.categoryId).map(c => [c.id, c.name])} onChange=${v => set({ categoryId: v })} />`}</${Form}>`;
}

const Late = ({ f, list, next, set }) => list.length > 0 && html`<div class="stack"><p class="warn-text">That date has passed, so ${list.length === 1 ? '1 payment is' : `${list.length} payments are`} late already.</p>
  <${Chips} label="What about the late ones?" value=${f.late} options=${[['skip', `Start from ${day(next())}`], ['keep', list.length === 1 ? 'Keep the late one' : `Keep the ${list.length} late ones`]]} onChange=${v => set({ late: v })} /></div>`;

// Paying points a transaction at the bill: one you already have, or a new one. So it's in Spending once.
function PaySheet({ u: { bill, due, tx }, d, today, onClose }) {
  const like = d.txs.filter(t => counted(t) && !t.billId && t.kind !== 'car' && t.amount < 0 && Math.abs(daysBetween(t.date, due)) <= 10 && Math.abs(-t.amount - bill.amount) <= bill.amount / 4).sort((a, b) => Math.abs(-a.amount - bill.amount) - Math.abs(-b.amount - bill.amount)).slice(0, 4), draft = useDraft(`pay.${bill.id}.${due}`, { paid: typed(bill.amount ?? 0), on: today }), f = draft.form, link = { billId: bill.id, billDue: due }, close = async () => { await draft.clear(); onClose(); };
  const use = useAction(async t => { await db.update('transactions', t.id, old => old && { ...old, ...link, ...(!old.sorted && old.kind === 'spend' && { categoryId: bill.categoryId, sorted: true, auto: false }) }); await close(); });
  const add = useAction(async () => { const n = amount(f.paid); if (!n) throw new UserError('Write an amount above zero.'); const date = pastDay(f.on, today); const id = `bill|${bill.id}|${due}`; await db.update('transactions', d.txs.some(t => t.id === id) ? uid() : id, () => ({ date, amount: -n, text: bill.name, kind: 'spend', categoryId: bill.categoryId, accountId: null, sorted: true, auto: false, from: null, pair: null, note: '', ...link })); await close(); });
  const skip = useAction(async () => { await db.update('bills', bill.id, old => old && { ...old, skipped: [...(old.skipped ?? []), due] }); await close(); });
  // A payment typed here is deleted, so it takes two taps. A line from the bank only stops being this bill.
  const typedIn = tx?.id.startsWith('bill|') && !tx.from, undo = useAction(async () => { await db.update('transactions', tx.id, old => old && { ...old, billId: null, billDue: null }); onClose(); });
  if (!f) return null;
  return html`<${Sheet} title=${bill.name} draft=${tx ? null : draft} onClose=${onClose}><div class="stack"><p class="muted">${tx ? `${exact(-tx.amount)}, paid ${dayName(tx.date, today)}` : `${exact(bill.amount)}, due ${day(due)}`}</p><${ErrorNote} error=${use.error ?? add.error ?? skip.error ?? undo.error} />
    ${tx ? typedIn ? html`<${Remove} kind="" sure="Tap again. The payment is deleted" run=${async () => { await db.delete('transactions', tx.id); onClose(); }}>It wasn’t this bill</${Remove}>` : html`<${Button} busy=${undo.busy} onClick=${undo.run}>It wasn’t this bill</${Button}>` : html`
    ${like.length > 0 && html`<div><h2>Is it one of these?</h2><div class="rows">${like.map(t => html`<button type="button" class="row" key=${t.id} onClick=${() => use.run(t)}><span class="row-text"><b>${nameOf(t, d)}</b><small>${dayName(t.date, today)}</small></span><span class="value">${exact(-t.amount)}</span></button>`)}</div></div>`}
    <form class="stack" novalidate onSubmit=${e => { e.preventDefault(); add.run(); }}>${like.length > 0 && html`<h2>Or add it</h2>`}<${Money} label="Amount paid" value=${f.paid} onValue=${v => draft.set({ paid: v })} /><${Field} label="Day paid" type="date" max=${today} value=${f.on} onInput=${e => draft.set({ on: e.target.value })} /><${Button} type="submit" kind="main" busy=${add.busy}>Mark as paid</${Button}></form>
    <p class="muted">It’s added to Spending. When the bank file has it too, the two are matched, not counted twice.</p><${Button} busy=${skip.busy} onClick=${skip.run}>Nothing to pay this time</${Button}>`}</div></${Sheet}>`;
}
