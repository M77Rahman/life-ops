import { html, useState, useEffect, useRef, useDraft, useAction, Page, Card, LinkRow, ErrorNote, Icon } from '../ui/kit.js';
import { Locked } from '../ui/locked.js';
import { useDay } from '../ui/day.js';
import { db } from '../core/db.js';
import { UserError, uid, plural } from '../core/util.js';
import { daysBetween } from '../core/dates.js';
import { monthName, monthOf } from '../logic/mind.js';
import { leftToSpend, totals, pace, pounds, exact, toPence, toSort, moneyDue, billsDue, dueText, nextDue } from '../logic/money.js';
import { useMoney, shownCats, catName, Stat, Bar, TxSheet } from './money-ui.js';
import { Spending, Sort, Review, Family, Words } from './spending.js';
import { Budgets } from './budgets.js';
import { Bills } from './bills.js';
import { Import } from './import.js';
import { Savings, NetWorth, TargetSheet } from './savings.js';
import { Cars, Car } from './cars.js';
import { Zakat } from './zakat.js';

const PAGES = {
  spending: ['Spending', Spending], sort: ['Sort', Sort, { to: 'money/spending', label: 'Spending' }], review: ['Sunday spending review', Review], budgets: ['Budgets', Budgets], bills: ['Bills', Bills], import: ['Bank files', Import],
  words: ['Transfer words', Words, { to: 'money/import', label: 'Bank files' }], savings: ['Savings and investments', Savings], 'net-worth': ['Net worth', NetWorth], family: ['Family giving', Family], cars: ['Cars', Cars], car: ['Car', Car, { to: 'money/cars', label: 'Cars' }], zakat: ['Zakat', Zakat],
};
export function Money({ page, sub }) {
  const today = useDay(), known = Object.hasOwn(PAGES, page ?? ''), [title, View, back] = known ? PAGES[page] : ['Money', Home];
  return html`<${Page} title=${title} back=${known ? back ?? { to: 'money', label: 'Money' } : { to: 'more', label: 'More' }}><${Locked} what="Money" suggest=${!known}><${Loaded} View=${View} today=${today} id=${sub} /></${Locked}></${Page}>`;
}
function Loaded({ View, today, id }) { const d = useMoney(); return d ? html`<${View} d=${d} today=${today} id=${id} />` : null; }

function Home({ d, today }) {
  const left = leftToSpend(d, today), all = totals(d, today), p = d.target && pace(all.saved, d.target, today), due = billsDue(d.bills, d.txs, today), sort = toSort(d.txs).length, [aim, setAim] = useState(false);
  const any = d.accounts.length + d.pots.length + d.cars.length > 0, now = moneyDue({ ...d, hasMoney: any }, today), month = monthName(monthOf(today), false), zakat = d.zakatSet?.date, away = zakat ? daysBetween(today, zakat) : null, next = d.bills.map(b => nextDue(b, d.txs, today)).filter(Boolean).sort()[0];
  const todo = [due.length > 0 && ['bills', due.length === 1 ? due[0].bill.name : `${plural(due.length, 'bill')} to pay`, dueText(due[0].due, today)], sort > 0 && ['sort', `${plural(sort, 'bank line')} to sort`, 'Choose what each one was'], now.review && ['review', 'Sunday spending review', 'A few minutes on the week’s spending'], now.month && ['net-worth', `${monthName(now.month, false)} net worth`, 'Update your pots, then save it'], away !== null && away <= 30 && ['zakat', 'Zakat', away < 0 ? 'Your date has passed' : away ? `Your date is in ${plural(away, 'day')}` : 'Your date is today']].filter(Boolean);
  return html`<${QuickAdd} d=${d} today=${today} />
    <div class="grid">
      <${Stat} to=${left.left === null ? 'money/budgets' : 'money/spending'} title=${`Left to spend, ${month}`} value=${left.left === null ? '–' : pounds(left.left)} tone=${left.left < 0 ? 'bad-text' : ''} detail=${left.left === null ? 'Set a budget first' : left.left > 0 ? `${pounds(Math.floor(left.left / left.days / 100) * 100)} a day for ${plural(left.days, 'day')}` : 'Over what you planned'} />
      <${Stat} to="money/savings" title="Saved" value=${pounds(all.saved)} detail=${d.target ? `of ${pounds(d.target.floor)}${d.target.stretch ? `, or ${pounds(d.target.stretch)}` : ''}` : 'No target yet'} />
      ${p ? html`<${Stat} to="money/savings" title="Needed a month" value=${p.floor === null ? 'Ended' : p.floor ? pounds(p.floor) : 'Done'} detail=${p.floor === null ? 'Set a new target' : p.stretch ? `${pounds(p.stretch)} for the stretch` : p.floor ? `${plural(p.left, 'month')} left` : 'You’ve reached it'} />` : html`<button type="button" class="card stat" onClick=${() => setAim(true)}><small>Needed a month</small><b>–</b><small class="good-text">Set a yearly target</small></button>`}
      <${Stat} to="money/net-worth" title="Net worth" value=${pounds(all.net)} detail=${any ? 'Accounts, savings and cars, less debts' : 'Add accounts and pots'} /></div>
    ${d.target && html`<${Bar} part=${all.saved} whole=${d.target.floor} />`}
    ${todo.length > 0 && html`<${Card} class="rows">${todo.map(([to, title, detail]) => html`<${LinkRow} key=${to} to=${`money/${to}`} title=${title} detail=${html`<span class="warn-text">${detail}</span>`} />`)}</${Card}>`}
    <${Card} class="rows"><${LinkRow} to="money/spending" title="Spending" detail=${`${pounds(left.spent)} in ${month}${left.budget ? ` of ${pounds(left.budget)}` : ''}`} /><${LinkRow} to="money/budgets" title="Budgets and categories" detail=${left.budget ? `${pounds(left.budget)} a month` : 'What you plan to spend'} /><${LinkRow} to="money/bills" title="Bills" detail=${left.bills ? `${pounds(left.bills)} still to pay this month` : next ? 'Nothing left to pay this month' : 'With a warning 3 days before'} /><${LinkRow} to="money/import" title="Bank files" detail="Bring in Revolut, Lloyds or another bank" /></${Card}>
    <${Card} class="rows"><${LinkRow} to="money/savings" title="Savings and investments" detail=${pounds(all.savings + all.investments + all.assets)} /><${LinkRow} to="money/net-worth" title="Net worth" detail="Month by month" /><${LinkRow} to="money/family" title="Family giving" detail="Who you’ve helped, and how much" /><${LinkRow} to="money/cars" title="Cars" detail=${d.cars.some(c => !c.soldOn) ? `${plural(d.cars.filter(c => !c.soldOn).length, 'car')} to sell` : 'Profit, loss and shares owed'} /><${LinkRow} to="money/zakat" title="Zakat" detail=${zakat ? 'An estimate, to confirm with a scholar' : 'Set your date'} /><${LinkRow} to="money/review" title="Sunday spending review" detail="Week by week" /></${Card}>
    ${aim && html`<${TargetSheet} target=${null} today=${today} onClose=${() => setAim(false)} />`}`;
}

// Amount, then one tap on a category: saved. What's half-typed survives the app closing.
function QuickAdd({ d, today }) {
  const [done, setDone] = useState(null), [n, setN] = useState(0), [edit, setEdit] = useState(null), last = useRef(0);
  useEffect(() => { if (!done) return; const t = setTimeout(() => setDone(null), 15000); return () => clearTimeout(t); }, [done]);
  const undo = useAction(async () => { await db.delete('transactions', done.id); setDone(null); });
  return html`<${Card}><${AmountBox} key=${n} d=${d} today=${today} last=${last} onStart=${() => setDone(null)} onSaved=${t => { setDone(t); setN(n + 1); }} /><${ErrorNote} error=${undo.error} />
    ${done && html`<div class="between" role="status"><span class="saved"><${Icon} name="tick" />${exact(-done.amount)}, ${catName(d.categories, done.categoryId)}</span><span class="side"><button type="button" class="link" onClick=${() => setEdit(d.txs.find(t => t.id === done.id) ?? done)}>Edit</button><button type="button" class="link" onClick=${undo.run}>Undo</button></span></div>`}
    ${edit && html`<${TxSheet} tx=${edit} d=${d} today=${today} onClose=${() => { setEdit(null); setDone(null); }} />`}</${Card}>`;
}
function AmountBox({ d, today, last, onStart, onSaved }) {
  const draft = useDraft('spend', { amount: '' }), box = useRef(), text = draft.form?.amount ?? '';
  const add = useAction(async c => {
    if (Date.now() - last.current < 600) return; // the second half of a double tap
    const p = toPence(text);
    if (!p) { box.current.focus(); throw new UserError(text.trim() ? 'Write the amount in pounds and pence, like 12.50.' : 'Type the amount first, then tap a category.'); }
    const t = { id: uid(), date: today, amount: -p, text: '', kind: 'spend', categoryId: c.id, accountId: null, sorted: true, auto: false, from: null, pair: null, note: '' };
    onStart(); // so Undo can never mean the one before
    await db.put('transactions', t); last.current = Date.now(); box.current.blur(); await draft.again(); onSaved(t);
  });
  return html`<div class="spend"><label for="spend">Add a spend</label><div><span aria-hidden="true">£</span><input id="spend" ref=${box} inputmode="decimal" autocomplete="off" placeholder="0.00" disabled=${!draft.form} value=${text} onInput=${e => { draft.set({ amount: e.target.value }); add.clear(); }} /></div></div>
    <div class="chips" role="group" aria-label="Save it as">${shownCats(d.categories).map(c => html`<button type="button" key=${c.id} onClick=${() => add.run(c)}>${c.name}</button>`)}</div><${ErrorNote} error=${add.error} />`;
}

// On Today: a way in, and counts of what's waiting. Never a name or an amount.
export function MoneyNow({ today }) {
  const d = useMoney();
  if (!d) return null;
  const n = moneyDue({ ...d, hasMoney: d.snaps.length > 0 }, today);
  return html`<${Card} class="rows"><${LinkRow} to="money" icon="money" title="Add a spend" detail="Amount, then one tap" />
    ${n.bills > 0 && html`<${LinkRow} to="money/bills" icon="money" title=${`${plural(n.bills, 'bill')} to pay`} detail="Due within 3 days, or late" />`}${n.review && html`<${LinkRow} to="money/review" icon="review" title="Sunday spending review" detail="A few minutes on the week" />`}${n.month && html`<${LinkRow} to="money/net-worth" icon="review" title=${`${monthName(n.month, false)} net worth`} detail="Time for the monthly update" />`}</${Card}>`;
}
