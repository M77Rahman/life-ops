import { html, useState, useLive, useAction, useDraft, Button, Field, Chips, Select, Sheet, ErrorNote, Remove, Icon } from '../ui/kit.js';
import { db, req } from '../core/db.js';
import { isDay } from '../core/dates.js';
import { UserError, uid } from '../core/util.js';
import { dayName } from '../logic/tasks.js';
import { addMonths, monthName } from '../logic/mind.js';
import { FAMILY, categoriesFrom, toPence, signed, typed, sameKey, toSort, possiblePairs, unpair, canPair, homeless, backToSort, totals } from '../logic/money.js';

const STORES = ['accounts', 'categories', 'transactions', 'importBatches', 'budgets', 'bills', 'pots', 'potBalances', 'investments', 'cars', 'carEntries', 'zakat', 'netWorth', 'weeklyReviews', 'settings'];
export const WORDS = 'transferWords';
// Lines left behind by a car deleted before 0.11.0, or in a backup from then, are shown as unsorted here.
// They're saved that way when the app next opens, and not while you're looking, when a car may be a moment behind.
export const freeLines = () => db.tx(['transactions', 'cars'], 'readwrite', async t => {
  const all = s => req(t.objectStore(s).getAll()), [txs, cars] = [await all('transactions'), await all('cars')], now = homeless(txs, cars);
  for (const [i, x] of txs.entries()) if (now[i] !== x) await db.change(t, 'transactions', x.id, backToSort);
});
// Everything in Money, read together so the sums always agree with each other.
export const useMoney = () => useLive(async () => {
  const d = Object.fromEntries(await db.tx(STORES, 'readonly', t => Promise.all(STORES.map(async s => [s, await req(t.objectStore(s).getAll())])))), set = id => d.settings.find(s => s.id === id)?.value;
  return { ...d, txs: homeless(d.transactions, d.cars), categories: categoriesFrom(d.categories), reviews: d.weeklyReviews.filter(r => r.kind === 'money'), snaps: d.netWorth.sort((a, b) => a.month.localeCompare(b.month)), target: set('moneyTarget') ?? null, zakatSet: set('zakat') ?? null, layouts: set('csvLayouts') ?? {}, words: (set(WORDS) ?? []).map(w => w.text) };
}, STORES);
// Net worth is saved from what's on the phone at that moment, not from the screen, which can be a moment behind.
const SUMS = ['accounts', 'transactions', 'pots', 'potBalances', 'investments', 'cars', 'carEntries'];
export const totalsNow = (today, save, stores) => db.tx([...SUMS, ...stores], 'readwrite', async t => {
  const d = {}; for (const s of SUMS) d[s] = await req(t.objectStore(s).getAll());
  return save(t, totals({ ...d, txs: homeless(d.transactions, d.cars) }, today));
});
export const shownCats = categories => categories.filter(c => !c.gone);
export const catName = (categories, id) => categories.find(c => c.id === id)?.name ?? null;

export const amount = (text, what = 'the amount') => { const p = toPence(text); if (p === null) throw new UserError(`Write ${what} in pounds and pence, like 12.50.`); return p; };
export const pastDay = (d, today) => { if (!isDay(d) || d > today) throw new UserError('Choose today or an earlier day.'); return d; };
export const Money = ({ label = 'Amount', value, onValue, ...p }) => html`<${Field} label=${label} inputmode="decimal" placeholder="0.00" value=${value} onInput=${e => onValue(e.target.value)} ...${p} />`;
// A form in a pop-up: `check` turns what's typed into the saved record, or throws what's wrong.
export function Form({ title, name, start, save, onClose, children, remove }) {
  const draft = useDraft(name, start), close = async () => { await draft.clear(); onClose(); }, go = useAction(async () => { await save(draft.form); await close(); });
  if (!draft.form) return null;
  return html`<${Sheet} title=${title} draft=${draft} onClose=${onClose}><form class="stack" novalidate onSubmit=${e => { e.preventDefault(); go.run(); }}>${children(draft.form, draft.set)}
    <${ErrorNote} error=${go.error} /><${Button} type="submit" kind="main" busy=${go.busy}>Save</${Button}>${remove && html`<${Remove} ...${remove} run=${async () => { await remove.run(); await close(); }}>${remove.text ?? 'Delete'}</${Remove}>`}</form></${Sheet}>`;
}
export const MonthBar = ({ month, last, onPick }) => html`<div class="between day-bar"><button type="button" class="btn small" aria-label="The month before" onClick=${() => onPick(addMonths(month, -1))}><${Icon} name="back" /></button><b>${monthName(month)}</b>${month < last ? html`<button type="button" class="btn small" aria-label="The month after" onClick=${() => onPick(addMonths(month, 1))}><${Icon} name="chevron" /></button>` : html`<span class="gap"></span>`}</div>`;
export const Stat = ({ title, value, detail, tone = '', to }) => html`<a class="card stat" href=${`#/${to}`}><small>${title}</small><b class=${tone}>${value}</b><small>${detail}</small></a>`;
export const Bar = ({ part, whole }) => html`<span class=${`bar ${part > whole ? 'over' : ''}`}><span style=${{ width: `${Math.max(0, Math.min(1, whole ? part / whole : 0)) * 100}%` }}></span></span>`;

const KIND = { transfer: 'Transfer', income: 'Income' };
export const whatFor = (t, d) => t.kind === 'car' ? `Car: ${d.cars.find(c => c.id === t.carId)?.name ?? 'removed'}` : KIND[t.kind] ?? `${t.amount > 0 ? 'Refund, ' : ''}${catName(d.categories, t.categoryId) ?? 'Not sorted yet'}`;
export const nameOf = (t, d) => t.text || catName(d.categories, t.categoryId) || 'Spend';
export const TxRow = ({ t, d, today, onOpen }) => html`<button type="button" class="row" onClick=${() => onOpen(t)}><span class="row-text"><b>${nameOf(t, d)}</b><small>${dayName(t.date, today)}${t.text || t.kind !== 'spend' ? `. ${whatFor(t, d)}` : ''}${t.person ? `, ${t.person}` : ''}</small></span><span class=${`value ${t.kind === 'income' ? 'good' : ''}`}>${signed(t.amount)}</span></button>`;

// Sorting one sorts the others like it that you haven't looked at yet. Returns how many changed.
export const sortLike = (txs, ids, patch) => db.tx('transactions', 'readwrite', async t => {
  const first = txs.find(x => x.id === ids[0]), all = await req(t.objectStore('transactions').getAll()), asked = new Set(possiblePairs(all).flatMap(p => [p.out.id, p.in.id])), others = first ? toSort(all).filter(x => !ids.includes(x.id) && !asked.has(x.id) && sameKey(x) === sameKey(first)) : [];
  for (const id of ids) await db.change(t, 'transactions', id, old => old && { ...old, ...patch, sorted: true, auto: false, pairOnly: false });
  for (const x of others) await db.change(t, 'transactions', x.id, old => ({ ...old, ...patch, sorted: false, auto: true }));
  return ids.length + others.length;
});
// Your answer to "Possible transfer". Yes makes both a transfer. No leaves both counting, and isn't asked again.
export const answerPair = (p, yes) => db.tx('transactions', 'readwrite', async t => {
  const get = id => req(t.objectStore('transactions').get(id)), a = await get(p.out.id), b = await get(p.in.id);
  if (!a || !b || !canPair(a) || !canPair(b)) return; // changed in the meantime
  if (!yes) { await db.change(t, 'transactions', a.id, old => ({ ...old, notPair: [...(old.notPair ?? []), b.id] })); return; }
  for (const [x, other] of [[a, b], [b, a]]) await db.change(t, 'transactions', x.id, old => ({ ...old, kind: 'transfer', categoryId: null, pair: other.id, ...(!old.sorted && { sorted: true, auto: false, pairOnly: true }) }));
});
// A bank line you delete is remembered as deleted, so the next import can't bring it back.
export const deleteTx = (t, words) => db.tx('transactions', 'readwrite', async tx => {
  if (t.pair) await db.change(tx, 'transactions', t.pair, old => old && unpair(old, words));
  if (t.from) await db.change(tx, 'transactions', t.id, old => old && { ...old, kind: 'ignored', pair: null, billId: null, billDue: null }); else await req(tx.objectStore('transactions').delete(t.id));
});

export function TxSheet({ tx, d, today, onClose, preset = {}, title }) {
  const bank = tx?.from, start = tx ? { id: tx.id, way: tx.amount < 0 ? 'out' : 'in', amount: typed(Math.abs(tx.amount)), text: tx.text, date: tx.date, kind: tx.kind, categoryId: tx.categoryId, person: tx.person ?? '', carId: tx.carId ?? '', carPart: tx.carPart ?? 'cost', note: tx.note ?? '' }
    : { id: uid(), way: 'out', amount: '', text: '', date: today, kind: 'spend', categoryId: null, person: '', carId: '', carPart: 'cost', note: '', ...preset };
  const people = [...new Set(d.txs.filter(t => t.person).map(t => t.person))].slice(0, 8);
  const save = async f => {
    const p = bank ? tx.amount : amount(f.amount) * (f.way === 'out' ? -1 : 1);
    if (!p) throw new UserError('Write an amount above zero.');
    const date = bank ? tx.date : pastDay(f.date, today);
    if (f.kind === 'spend' && !f.categoryId) throw new UserError('Choose a category.');
    if (f.kind === 'car' && !f.carId) throw new UserError('Choose which car.');
    const patch = { kind: f.kind, categoryId: f.kind === 'spend' ? f.categoryId : null, person: f.kind === 'spend' && f.categoryId === FAMILY && f.person.trim() ? f.person.trim() : null, carId: f.kind === 'car' ? f.carId : null, carPart: f.kind === 'car' ? f.carPart : null };
    await db.tx('transactions', 'readwrite', async t => {
      const old = tx && await req(t.objectStore('transactions').get(tx.id));
      if (old?.pair && f.kind !== 'transfer') await db.change(t, 'transactions', old.pair, o => o && unpair(o, d.words));
      await db.change(t, 'transactions', f.id, o => ({ accountId: null, from: null, pair: null, ...o, ...patch, ...(f.kind !== 'transfer' && { pair: null, pairOnly: false }), date, amount: p, text: bank ? o.text : f.text.trim(), note: f.note.trim(), sorted: true, auto: false }));
    });
    if (bank && f.kind !== 'car' && !(tx.pairOnly && f.kind === 'transfer')) await sortLike(d.txs, [tx.id], { kind: patch.kind, categoryId: patch.categoryId });
  };
  return html`<${Form} title=${title ?? (tx ? bank ? 'Bank line' : 'Edit' : 'Add')} name=${tx ? `tx.${tx.id}` : `tx.new.${preset.categoryId ?? ''}`} start=${start} save=${save} onClose=${onClose} remove=${tx && { run: () => deleteTx(tx, d.words), sure: bank ? 'Tap again. It won’t come back when you import' : undefined }}>${(f, set) => html`
    ${bank ? html`<div class="tip"><b>${signed(tx.amount)}</b><p>${tx.from.text}</p><p class="muted small-text">${dayName(tx.from.date, today)}, ${d.accounts.find(a => a.id === tx.accountId)?.name ?? 'bank'}</p></div>`
      : html`<${Money} value=${f.amount} onValue=${v => set({ amount: v })} /><${Chips} label="Which way?" value=${f.way} options=${[['out', 'Money out'], ['in', 'Money in']]} onChange=${v => set({ way: v, ...(v === 'in' && f.kind === 'spend' && !tx && { kind: 'income' }), ...(v === 'out' && f.kind === 'income' && { kind: 'spend' }) })} />`}
    <${Chips} label="What is it?" value=${f.kind} options=${[['spend', (bank ? tx.amount < 0 : f.way === 'out') ? 'Spending' : 'Refund'], ...((bank ? tx.amount > 0 : f.way === 'in') ? [['income', 'Income']] : []), ['transfer', 'My own transfer'], ...(d.cars.length ? [['car', 'For a car']] : [])]} onChange=${v => set({ kind: v })} />
    ${f.kind === 'transfer' && html`<p class="muted">Between your own accounts, pots or investments. It never counts as spending or income.</p>`}
    ${f.kind === 'spend' && html`<${Chips} label="Category" value=${f.categoryId} options=${d.categories.filter(c => !c.gone || c.id === f.categoryId).map(c => [c.id, c.name])} onChange=${v => set({ categoryId: v })} />`}
    ${f.kind === 'spend' && f.categoryId === FAMILY && html`<${Field} label="Who for? (optional)" maxlength="60" value=${f.person} onInput=${e => set({ person: e.target.value })} />${people.length > 0 && html`<div class="chips" role="group" aria-label="People">${people.map(p => html`<button type="button" key=${p} aria-pressed=${f.person === p ? 'true' : 'false'} onClick=${() => set({ person: p })}>${p}</button>`)}</div>`}`}
    ${f.kind === 'car' && html`<${Select} label="Which car?" value=${f.carId} options=${[['', 'Choose'], ...d.cars.map(c => [c.id, c.name])]} onChange=${v => set({ carId: v })} /><${Chips} label="Which part?" value=${f.carPart} options=${[['cost', 'A cost'], ['price', 'Buying or selling it']]} onChange=${v => set({ carPart: v })} /><p class="muted">${f.carPart === 'cost' ? 'It’s added to this car’s costs. Don’t type it there too.' : 'The price is already on the car’s page, so this is only kept out of your spending.'}</p>`}
    ${!bank && html`<${Field} label="What was it? (optional)" maxlength="200" value=${f.text} onInput=${e => set({ text: e.target.value })} /><${Field} label="Day" type="date" max=${today} value=${f.date} onInput=${e => set({ date: e.target.value })} />`}
    <${Field} label="Note (optional)" maxlength="300" value=${f.note} onInput=${e => set({ note: e.target.value })} />`}</${Form}>`;
}
