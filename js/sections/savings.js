import { html, useState, useAction, Card, Button, Field, Chips, LinkRow, ErrorNote, Icon, Remove } from '../ui/kit.js';
import { LineChart } from '../ui/chart.js';
import { db, req } from '../core/db.js';
import { isDay, formatDay } from '../core/dates.js';
import { UserError, uid, plural } from '../core/util.js';
import { monthOf, lastOf, monthName } from '../logic/mind.js';
import { POTS, potNow, totals, pace, snapshotDue, snapshotMonth, pounds, exact, signed, typed } from '../logic/money.js';
import { Form, Money, Bar, amount, pastDay, totalsNow } from './money-ui.js';
import { AccountSheet } from './import.js';

const day = d => formatDay(d, { day: 'numeric', month: 'short', year: 'numeric' }), signedText = p => `${p > 0 ? '+' : ''}${pounds(p)}`;
const PotRow = ({ p, onOpen }) => html`<button type="button" class="row" onClick=${() => onOpen(p)}><span class="row-text"><b>${p.name}</b><small>${p.date ? `${p.kind === 'investment' ? `${signedText(p.amount - p.paidIn)} on ${pounds(p.paidIn)} paid in. ` : ''}Updated ${day(p.date)}` : 'No amount yet'}</small></span><span class="value">${exact(p.amount)}</span><${Icon} name="chevron" /></button>`;

export function Savings({ d, today }) {
  const all = d.pots.map(p => potNow(p, d)).sort((a, b) => a.name.localeCompare(b.name)), t = totals(d, today), [edit, setEdit] = useState(undefined), [aim, setAim] = useState(false), p = d.target && pace(t.saved, d.target, today);
  const goal = (title, to, need) => html`<div><div class="between"><span>${title}, ${pounds(to)}</span><small>${Math.floor(Math.max(0, t.saved) / to * 100)}%</small></div><${Bar} part=${Math.min(t.saved, to)} whole=${to} /><small>${need === null ? t.saved >= to ? 'Reached' : `${pounds(to - t.saved)} short at the end` : need ? `${pounds(need)} a month needed` : 'Reached'}</small></div>`;
  return html`<${Card}><p class="big">${exact(t.saved)}</p><p class="muted">Savings, investments, things you own${t.cars ? ' and cars you haven’t sold, at what you paid' : ''}. Money in your bank accounts isn’t in this.</p>
      ${d.target ? html`${goal('Target', d.target.floor, p.floor)}${d.target.stretch && goal('Stretch', d.target.stretch, p.stretch)}<div class="between"><small>${p.left ? `By ${day(d.target.by)}, ${plural(p.left, 'month')} left` : `Ended ${day(d.target.by)}`}</small><button type="button" class="link" onClick=${() => setAim(true)}>${p.left ? 'Change' : 'New target'}</button></div>` : html`<${Button} onClick=${() => setAim(true)}>Set a yearly target</${Button}>`}</${Card}>
    ${POTS.map(([kind, title]) => { const list = all.filter(x => x.kind === kind); return list.length > 0 && html`<${Card} class="rows" key=${kind}><div class="between row-title"><h2>${kind === 'investment' ? 'Investments' : title}</h2><small>${exact(list.reduce((n, x) => n + x.amount, 0))}</small></div>${list.map(x => html`<${PotRow} key=${x.id} p=${x} onOpen=${setEdit} />`)}</${Card}>`; })}
    ${d.cars.some(c => !c.soldOn) && html`<${Card} class="rows"><${LinkRow} to="money/cars" title="Cars to sell" detail=${`${exact(t.cars)} at what you paid`} /></${Card}>`}
    <${Button} kind=${all.length ? '' : 'main'} icon="plus" onClick=${() => setEdit(null)}>Add a pot or investment</${Button}>
    ${!all.length && html`<p class="muted">Update these by hand, once a month is enough. Don’t add money that’s already in a bank account’s balance.</p>`}
    ${edit !== undefined && html`<${PotSheet} key=${edit?.id ?? 'new'} p=${edit} d=${d} today=${today} onClose=${() => setEdit(undefined)} />`}${aim && html`<${TargetSheet} target=${d.target} today=${today} onClose=${() => setAim(false)} />`}`;
}

// Every amount is kept with its day, so the history stays. Investments keep one a month.
function PotSheet({ p, d, today, onClose }) {
  const rows = p ? (p.kind === 'investment' ? d.investments : d.potBalances).filter(b => b.potId === p.id).sort((a, b) => b.date.localeCompare(a.date)) : [];
  const save = async f => {
    const name = f.name.trim(); if (!name) throw new UserError('Write a name.'); const inv = f.kind === 'investment', now = amount(f.amount, inv ? 'the value' : 'the amount'), paidIn = inv ? amount(f.paidIn, 'the total paid in') : null, date = pastDay(f.date, today);
    await db.tx(['pots', 'potBalances', 'investments'], 'readwrite', async t => {
      await db.change(t, 'pots', f.id, old => ({ ...old, name, kind: f.kind }));
      if (p && now === p.amount && paidIn === p.paidIn && date === p.date) return;
      if (inv) await db.change(t, 'investments', `${f.id}|${monthOf(date)}`, () => ({ potId: f.id, date, value: now, paidIn })); else await db.change(t, 'potBalances', `${f.id}|${date}`, () => ({ potId: f.id, date, amount: now }));
    });
  };
  const remove = p && { sure: 'Tap again to delete it and its history', run: () => db.tx(['pots', 'potBalances', 'investments'], 'readwrite', async t => { await req(t.objectStore('pots').delete(p.id)); for (const s of ['potBalances', 'investments']) for (const b of await req(t.objectStore(s).getAll())) if (b.potId === p.id) await req(t.objectStore(s).delete(b.id)); }) };
  return html`<${Form} title=${p ? p.name : 'New pot or investment'} name=${`pot.${p?.id ?? 'new'}`} start=${{ id: p?.id ?? uid(), name: p?.name ?? '', kind: p?.kind ?? 'savings', amount: p?.date ? typed(p.amount) : '', paidIn: typed(p?.paidIn), date: today }} save=${save} onClose=${onClose} remove=${remove}>${(f, set) => html`
    <${Field} label="Name" maxlength="60" value=${f.name} onInput=${e => set({ name: e.target.value })} />${!p && html`<${Chips} label="What is it?" value=${f.kind} options=${POTS} onChange=${v => set({ kind: v })} />`}
    <${Money} label=${f.kind === 'investment' ? 'Value now' : f.kind === 'debt' ? 'Still to pay' : 'Amount now'} value=${f.amount} onValue=${v => set({ amount: v })} />${f.kind === 'investment' && html`<${Money} label="Total you’ve paid in" value=${f.paidIn} onValue=${v => set({ paidIn: v })} />`}<${Field} label="On" type="date" max=${today} value=${f.date} onInput=${e => set({ date: e.target.value })} />
    ${rows.length > 1 && html`<details><summary>History</summary>${rows.slice(0, 24).map(b => html`<div class="between" key=${b.id}><small>${day(b.date)}</small><span>${exact(b.value ?? b.amount)}${b.paidIn != null ? html` <small>paid in ${exact(b.paidIn)}</small>` : ''}</span></div>`)}</details>`}`}</${Form}>`;
}
export function TargetSheet({ target, today, onClose }) {
  const old = target && target.by >= today ? target : null;
  const save = async f => { const floor = amount(f.floor, 'the target'), stretch = f.stretch.trim() ? amount(f.stretch, 'the stretch target') : null; if (!floor) throw new UserError('Write a target above zero.'); if (stretch !== null && stretch <= floor) throw new UserError('The stretch target needs to be more than the target.'); if (!isDay(f.by) || f.by < today) throw new UserError('Choose a day that’s still to come.'); await db.put('settings', { id: 'moneyTarget', value: { floor, stretch, by: f.by } }); };
  return html`<${Form} title="Yearly target" name="target" start=${{ floor: typed(old?.floor), stretch: typed(old?.stretch), by: old?.by ?? `${today.slice(0, 4)}-12-31` }} save=${save} onClose=${onClose} remove=${target && { text: 'Remove the target', run: () => db.delete('settings', 'moneyTarget') }}>${(f, set) => html`
    <p class="muted">The total you want to have by then, counting what you’ve already saved.</p><${Money} label="Target" value=${f.floor} onValue=${v => set({ floor: v })} /><${Money} label="Stretch target (optional)" value=${f.stretch} onValue=${v => set({ stretch: v })} /><${Field} label="By" type="date" min=${today} value=${f.by} onInput=${e => set({ by: e.target.value })} />`}</${Form}>`;
}

// ---- net worth: worked out now, and saved once a month ----
const big = v => Math.abs(v) >= 1e6 ? `${Math.round(v / 1e5) / 10}m` : Math.abs(v) >= 1000 ? `${Math.round(v / 100) / 10}k` : String(Math.round(v * 100) / 100);
export function NetWorth({ d, today }) {
  const t = totals(d, today), due = snapshotDue(d.snaps, today), month = snapshotMonth(today), had = d.snaps.find(s => s.month === month), [pot, setPot] = useState(null), [acc, setAcc] = useState(null), pots = d.pots.map(p => potNow(p, d)), prev = d.snaps.filter(s => s.month < month).at(-1), old = x => !x || x < `${month}-01`;
  const save = useAction(() => totalsNow(today, (t, sums) => db.change(t, 'netWorth', month, () => ({ month, date: today, ...sums })), ['netWorth'])), stale = [...d.accounts.filter(a => old(a.balanceOn)), ...pots.filter(p => old(p.date))].length, any = d.accounts.length + d.pots.length + d.cars.length > 0;
  return html`<${Card}><p class="big">${exact(t.net)}</p>${prev && html`<p class="muted">${signedText(t.net - prev.net)} since ${monthName(prev.month, prev.month.slice(0, 4) !== month.slice(0, 4))}</p>`}<dl class="sums">${[['Bank accounts', t.accounts], ['Savings', t.savings], ['Investments', t.investments], ['Things you own', t.assets], ['Cars to sell', t.cars], ['Money you owe', -t.debts], ['Car shares you owe', -t.owed]].filter(([, v]) => v).map(([k, v]) => html`<div key=${k}><dt>${k}</dt><dd>${exact(v)}</dd></div>`)}</dl></${Card}>
    ${any ? html`<${Card} class="rows"><h2 class="row-title">Is each one up to date?</h2>${d.accounts.map(a => html`<button type="button" class="row" key=${a.id} onClick=${() => setAcc(a)}><span class="row-text"><b>${a.name}</b><small class=${old(a.balanceOn) ? 'warn-text' : ''}>${a.balanceOn ? `Balance on ${day(a.balanceOn)}` : 'No balance yet'}</small></span><span class="value">${a.balance == null ? '–' : exact(a.balance)}</span><${Icon} name="chevron" /></button>`)}${pots.map(p => html`<button type="button" class="row" key=${p.id} onClick=${() => setPot(p)}><span class="row-text"><b>${p.name}</b><small class=${old(p.date) ? 'warn-text' : ''}>${p.date ? `Updated ${day(p.date)}` : 'No amount yet'}</small></span><span class="value">${exact(p.kind === 'debt' ? -p.amount : p.amount)}</span><${Icon} name="chevron" /></button>`)}</${Card}>
      <${ErrorNote} error=${save.error} /><${Button} kind=${due ? 'main' : ''} busy=${save.busy} onClick=${save.run}>${had ? `Save ${monthName(month, false)} again` : `Save ${monthName(month, false)}’s net worth`}</${Button}>${stale > 0 && html`<p class="warn-text">${plural(stale, 'amount')} not updated in ${monthName(month, false)} yet.</p>`}` : html`<p class="muted">Add your bank accounts and pots first. Then save your net worth once a month to see it move.</p><a class="btn" href="#/money/import">Bank accounts</a><a class="btn" href="#/money/savings">Savings and investments</a>`}
    ${d.snaps.length > 0 && html`<${Card}><h2>Month by month</h2><${LineChart} label="Net worth" points=${d.snaps.map(s => ({ date: lastOf(s.month), value: s.net / 100 }))} format=${v => pounds(Math.round(v * 100))} axis=${big} when=${{ month: 'short', year: 'numeric' }} /></${Card}>
      <${Card} class="rows">${[...d.snaps].reverse().map((s, i, l) => html`<details key=${s.id} class="row snap"><summary><span>${monthName(s.month)}</span><span class="value">${exact(s.net)}</span></summary><p class="muted">${l[i + 1] ? `${signed(s.net - l[i + 1].net)} from ${monthName(l[i + 1].month)}. ` : ''}Saved ${day(s.date)}.</p><${Remove} run=${() => db.delete('netWorth', s.id)}>Delete this month</${Remove}></details>`)}</${Card}>`}
    ${pot && html`<${PotSheet} key=${pot.id} p=${pot} d=${d} today=${today} onClose=${() => setPot(null)} />`}${acc && html`<${AccountSheet} key=${acc.id} a=${acc} d=${d} today=${today} onClose=${() => setAcc(null)} />`}`;
}
