import { addDays, askedWeek, daysBetween } from '../core/dates.js';
import { addMonths, lastOf, monthOf } from './mind.js';

// Every amount is whole pence. Money out is negative and money in is positive.
export const MAX = 1e11;
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);

// What someone types: "4", "4.5", "1,234.50", with or without the pound sign. null if it isn't an
// amount, or has more than 2 decimal places. Worked out from the text, so 0.1 + 0.2 never happens.
export function toPence(text) {
  const s = String(text ?? '').replace(/[\s£]/g, '').replace(/^([^.,]*),(\d{1,2})$/, '$1.$2'), m = /^(\d{1,3}(?:,\d{3})+|\d*)(?:\.(\d{0,2}))?$/.exec(s);
  if (!m || !/\d/.test(s)) return null;
  const n = Number(m[1].replaceAll(',', '') || 0) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return n <= MAX ? n : null;
}
const digits = (p, pence) => `£${(Math.abs(p) / 100).toLocaleString('en-GB', { minimumFractionDigits: pence ? 2 : 0, maximumFractionDigits: pence ? 2 : 0 })}`;
export const pounds = p => `${p < 0 ? '−' : ''}${digits(p, p % 100 !== 0)}`;
export const exact = p => `${p < 0 ? '−' : ''}${digits(p, true)}`;
export const signed = p => `${p > 0 ? '+' : ''}${exact(p)}`;
export const typed = p => p == null ? '' : p % 100 ? (p / 100).toFixed(2) : String(p / 100);
// A share of an amount to the nearest penny. Halves go away from zero, the same for money owed either way.
export const percentOf = (p, percent) => Math.sign(p) * Math.round(Math.abs(p) * Math.round(percent * 100) / 10000);

// ---- categories: { id, name, order, gone }. These are the start; your edits are saved over them by id. ----
export const FAMILY = 'family';
export const CATEGORIES = [['groceries', 'Groceries'], ['eating-out', 'Eating out'], ['transport', 'Transport'], ['home', 'Home and bills'], ['shopping', 'Shopping'], ['health', 'Health'], ['fun', 'Fun'], [FAMILY, 'Family giving'], ['charity', 'Charity'], ['other', 'Other']]
  .map(([id, name], order) => ({ id, name, order }));
export function categoriesFrom(saved) {
  const mine = new Map(saved.map(c => [c.id, c]));
  return [...CATEGORIES.map(c => ({ ...c, ...mine.get(c.id) })), ...saved.filter(c => !CATEGORIES.some(x => x.id === c.id))].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

// ---- transactions ----
// { id, date, amount, text, kind, categoryId, accountId, sorted, auto, from, pair, pairOnly, notPair, person, carId, carPart, billId, billDue, note }
// kind: 'spend' (money in with this kind is a refund), 'income', 'transfer' between your own accounts,
// 'car' (kept with the car, not your spending), or 'ignored' (deleted, but remembered so the bank file
// can't bring it back). `from` is the bank's own line: { date, amount, text, batch }. `sorted` = you
// chose, `auto` = the app did from something you chose before.
export const counted = t => t.kind !== 'ignored';
export const between = (txs, from, to) => txs.filter(t => t.date >= from && t.date <= to && counted(t));
export const inMonth = (txs, month) => between(txs, `${month}-01`, lastOf(month));
export const spent = txs => -sum(txs.filter(t => t.kind === 'spend'), t => t.amount) || 0;
export const income = txs => sum(txs.filter(t => t.kind === 'income'), t => t.amount);
export const toSort = txs => txs.filter(t => counted(t) && !t.sorted && !t.auto);
export const newest = (a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? '').localeCompare(a.createdAt ?? '') || a.id.localeCompare(b.id);
export function byCategory(txs, categories) {
  const out = new Map();
  for (const t of txs) if (t.kind === 'spend') { const id = categories.some(c => c.id === t.categoryId) ? t.categoryId : null; out.set(id, (out.get(id) ?? 0) - t.amount); }
  return out;
}

// The name on a bank line without its card numbers, dates and references, so the same shop matches next time.
export function shop(text) {
  const words = text.toLowerCase().replace(/[^\p{L}\p{N}&']+/gu, ' ').trim().split(' '), plain = words.filter(w => !/\d/.test(w));
  return (plain.length ? plain : words).join(' ');
}
// Your transfer words: your own name, or your investment account. Shorter than 3 letters would match almost anything.
const squash = s => s.toLowerCase().replace(/\s+/g, ' ').trim();
export const isOwn = (text, words) => words.some(w => squash(w).length >= 3 && squash(text).includes(squash(w)));
// A line from your savings or a pocket, in the same file as your main account (see readRows), is your own money
// moving, except interest, and what a pocket pays straight to someone else. So it's never spending or income.
export const aside = r => !!r.product && !/\binterest\b/i.test(r.text), ownMove = r => aside(r) && !(/pocket/i.test(r.product) && r.amount < 0);
export const sameKey = t => `${t.amount < 0 ? 'out' : 'in'}|${shop(t.from?.text ?? t.text)}`;

// ---- transfers between two of your accounts, or two parts of one: `from.product` is savings in the same file ----
// The same amount out of one and into another within 3 days might be a transfer, or a coffee and a
// friend paying you back. It's only paired by itself when a line has a transfer word (planImport).
// Otherwise both keep counting, and Sort asks. Saying no is kept as `notPair` on the line out.
// `pairOnly` = you said yes to this pair, which says nothing about other lines with the same name.
export const PAIR_DAYS = 3;
export const canPair = t => !!t.from && counted(t) && !t.pair && (t.kind === 'transfer' || (!t.sorted && !t.auto));
export function possiblePairs(txs) {
  const into = new Map(), found = [], used = new Set(), out = [];
  for (const t of txs) if (canPair(t)) { if (t.amount < 0) out.push(t); else into.set(t.amount, [...(into.get(t.amount) ?? []), t]); }
  for (const a of out) for (const b of into.get(-a.amount) ?? []) { const gap = Math.abs(daysBetween(a.date, b.date)); if ((a.accountId !== b.accountId || (a.from.product ?? '') !== (b.from.product ?? '')) && gap <= PAIR_DAYS && !(a.kind === 'transfer' && b.kind === 'transfer') && !a.notPair?.includes(b.id)) found.push({ out: a, in: b, gap }); }
  return found.sort((x, y) => x.gap - y.gap || y.out.date.localeCompare(x.out.date) || x.out.id.localeCompare(y.out.id) || x.in.id.localeCompare(y.in.id)).filter(p => !used.has(p.out.id) && !used.has(p.in.id) && used.add(p.out.id) && used.add(p.in.id));
}
// What's left of a pair when its other side is deleted, undone or turns out to be something else. It only
// stays a transfer if that's true without the pair. If not it counts again, and goes back to Sort.
export const unpair = (t, words) => (t.sorted && !t.pairOnly) || isOwn(t.from?.text ?? t.text, words) || (t.from && ownMove(t.from)) ? { ...t, pair: null, pairOnly: false } : { ...t, pair: null, pairOnly: false, kind: t.amount < 0 ? 'spend' : 'income', categoryId: null, sorted: false, auto: false };

// ---- budgets: { id: 'month|category', month, categoryId, amount }. Each lasts until you change it. ----
export function budgetsFor(budgets, month) {
  const out = new Map();
  for (const b of budgets.filter(b => b.month <= month).sort((a, b) => a.month.localeCompare(b.month))) out.set(b.categoryId, b.amount);
  for (const [k, v] of out) if (!v) out.delete(k);
  return out;
}

// ---- bills: { id, name, amount, every, start, stopped, skipped, categoryId } ----
// Due dates are worked out. One is paid when a transaction points at it with billId and billDue.
export const EVERY = [['month', 'Month'], ['week', 'Week'], ['year', 'Year'], ['once', 'Just once']];
export const WARN = 3;
const onDay = (month, day) => { const last = lastOf(month); return `${month}-${String(Math.min(day, Number(last.slice(8)))).padStart(2, '0')}`; };
export function dueDates(bill, to) {
  const out = [], day = Number(bill.start.slice(8)), first = monthOf(bill.start);
  for (let n = 0; n < 1000; n++) {
    const d = bill.every === 'week' ? addDays(bill.start, n * 7) : bill.every === 'once' ? (n ? null : bill.start) : onDay(addMonths(first, n * (bill.every === 'year' ? 12 : 1)), day);
    if (!d || d > to || (bill.stopped && d >= bill.stopped)) break;
    if (!bill.skipped?.includes(d)) out.push(d);
  }
  return out;
}
const paidSet = txs => new Set(txs.filter(t => t.billId && counted(t)).map(t => `${t.billId}|${t.billDue}`));
export function unpaid(bills, txs, to) {
  const paid = paidSet(txs);
  return bills.flatMap(bill => dueDates(bill, to).filter(due => !paid.has(`${bill.id}|${due}`)).map(due => ({ bill, due }))).sort((a, b) => a.due.localeCompare(b.due) || a.bill.name.localeCompare(b.bill.name));
}
// A bill that was first due in the past: the ones already late, and the same bill from the next one on. A
// weekly one starts on a new day. The others keep their start, so the 31st stays the 31st.
export const lateFrom = (bill, txs, today) => bill.every === 'once' ? [] : unpaid([bill], txs, addDays(today, -1)).map(u => u.due);
export const fromNext = (bill, txs, today) => bill.every === 'week' ? { ...bill, start: addDays(bill.start, Math.max(0, Math.ceil(daysBetween(bill.start, today) / 7)) * 7) } : { ...bill, skipped: [...new Set([...(bill.skipped ?? []), ...lateFrom(bill, txs, today)])] };
// Late, or due within 3 days.
export const billsDue = (bills, txs, today) => unpaid(bills, txs, addDays(today, WARN));
export const nextDue = (bill, txs, today) => unpaid([bill], txs, addDays(today, 800))[0]?.due ?? null;
export const dueText = (due, today) => { const n = daysBetween(today, due); return n < 0 ? `${n === -1 ? '1 day' : `${-n} days`} late` : n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : `Due in ${n} days`; };

// Budgets less what's spent this month, less bills still to pay by the end of it. Paying a bill moves
// it from unpaid to spent, so it's never taken off twice. null until there's a budget.
export function leftToSpend({ txs, budgets, bills }, today) {
  const month = monthOf(today), plan = budgetsFor(budgets, month), budget = [...plan.values()].reduce((a, b) => a + b, 0), out = spent(inMonth(txs, month)), owed = sum(unpaid(bills, txs, lastOf(month)), u => u.bill.amount);
  return { budget, spent: out, bills: owed, left: plan.size ? budget - out - owed : null, days: daysBetween(today, lastOf(month)) + 1 };
}

// ---- accounts, pots and investments ----
// pots: { id, name, kind }. Savings, other assets and debts get their amounts by hand in potBalances;
// investments get a value and the total paid in, once a month, in `investments`.
export const POTS = [['savings', 'Savings'], ['investment', 'Investment'], ['asset', 'Something I own'], ['debt', 'Money I owe']];
const last = (list, potId) => list.filter(b => b.potId === potId).sort((a, b) => a.date.localeCompare(b.date)).at(-1) ?? null;
export function potNow(pot, { potBalances, investments }) {
  const b = last(pot.kind === 'investment' ? investments : potBalances, pot.id);
  return { ...pot, amount: (pot.kind === 'investment' ? b?.value : b?.amount) ?? 0, paidIn: b?.paidIn ?? null, date: b?.date ?? null };
}

// A line sorted to a car you've since deleted isn't the car's cost any more: it counts again and goes back to Sort.
export const backToSort = t => ({ ...t, kind: t.amount < 0 ? 'spend' : 'income', categoryId: null, carId: null, carPart: null, sorted: false, auto: false });
export const homeless = (txs, cars) => txs.map(t => t.kind === 'car' && !cars.some(c => c.id === t.carId) ? backToSort(t) : t);

// ---- cars: { id, name, boughtOn, price, soldOn, sale, partners: [{ id, name, paidIn, percent }] } ----
// carEntries: { carId, date, kind: 'cost', what, amount } and { carId, date, kind: 'paid', partnerId, amount }.
// Bank lines marked as a cost for a car count too. A partner is owed what they put in plus their share
// of the profit (or less their share of a loss), once it's sold.
export function carSums(car, entries, txs, today) {
  const mine = entries.filter(e => e.carId === car.id), bank = txs.filter(t => t.kind === 'car' && t.carId === car.id && t.carPart === 'cost');
  const costs = sum(mine.filter(e => e.kind === 'cost'), e => e.amount) - sum(bank, t => t.amount), sold = !!car.soldOn, profit = sold ? car.sale - car.price - costs : null;
  const partners = (car.partners ?? []).map(p => { const share = sold ? percentOf(profit, p.percent) : null, paid = sum(mine.filter(e => e.kind === 'paid' && e.partnerId === p.id), e => e.amount); return { ...p, share, paid, owed: sold ? p.paidIn + share - paid : 0 }; });
  return { costs, sold, profit, spent: car.price + costs, days: Math.max(0, daysBetween(car.boughtOn, car.soldOn ?? today)), partners, owed: sum(partners, p => p.owed), mine: sold ? 0 : Math.max(0, car.price - sum(partners, p => p.paidIn)), bank };
}

// ---- what it all comes to ----
// Everything saved: savings, investments, things owned, and unsold cars at what you paid for them.
export function totals({ accounts, pots, potBalances, investments, cars, carEntries, txs }, today) {
  const all = pots.map(p => potNow(p, { potBalances, investments })), of = kind => sum(all.filter(p => p.kind === kind), p => p.amount), c = cars.map(x => carSums(x, carEntries, txs, today));
  const t = { accounts: sum(accounts, a => a.balance ?? 0), savings: of('savings'), investments: of('investment'), assets: of('asset'), cars: sum(c, x => x.mine), debts: of('debt'), owed: sum(c, x => x.owed) };
  t.saved = t.savings + t.investments + t.assets + t.cars;
  t.net = t.accounts + t.saved - t.debts - t.owed;
  return t;
}
// The yearly target, settings 'moneyTarget': { floor, stretch, by }. Months left includes this one.
export const monthsLeft = (today, by) => by < today ? 0 : (Number(by.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + Number(by.slice(5, 7)) - Number(today.slice(5, 7)) + 1;
export function pace(saved, target, today) {
  const left = monthsLeft(today, target.by), need = goal => goal == null ? null : goal <= saved ? 0 : left ? Math.ceil((goal - saved) / left) : null;
  return { left, floor: need(target.floor), stretch: need(target.stretch) };
}

// ---- month-end net worth: { id: month, month, date, ...totals }. Asked for like the pillar ratings. ----
export const ASK_BEFORE = 3, ASK_AFTER = 14;
// Which month a save is for: the one before during the first 14 days, so it can still be corrected.
export const snapshotMonth = today => addMonths(monthOf(today), Number(today.slice(8)) <= ASK_AFTER ? -1 : 0);
export function snapshotDue(snaps, today) {
  const now = monthOf(today), before = addMonths(now, -1), has = m => snaps.some(s => s.month === m);
  if (Number(today.slice(8)) <= ASK_AFTER) return has(before) || has(now) ? null : before;
  return !has(now) && (!snaps.length || daysBetween(today, lastOf(now)) < ASK_BEFORE) ? now : null;
}

// ---- zakat ----
// An estimate only. What counts is ticked by you, and nothing here is a ruling.
export const NISAB_DAYS = 30;
export const zakatOn = (total, nisab) => nisab && total >= nisab ? Math.round(total / 40) : 0;

// ---- the Sunday spending review: weeklyReviews { id: 'monday|money', date: monday, kind: 'money', note } ----
// It looks at Monday to Sunday. Asked for on Sunday, and until Wednesday if you missed it.
export const reviewId = monday => `${monday}|money`;
export function reviewDue(reviews, txs, today) {
  const monday = askedWeek(today);
  return monday && !reviews.some(r => r.id === reviewId(monday)) && between(txs, monday, addDays(monday, 6)).length ? monday : null;
}
export function week(txs, monday) {
  const of = m => between(txs, m, addDays(m, 6)), now = of(monday), before = [1, 2, 3, 4].map(n => of(addDays(monday, -7 * n))).filter(l => l.length);
  return { txs: now, spent: spent(now), last: before.length && of(addDays(monday, -7)).length ? spent(of(addDays(monday, -7))) : null, usual: before.length ? Math.round(sum(before, spent) / before.length) : null, biggest: now.filter(t => t.kind === 'spend' && t.amount < 0).sort((a, b) => a.amount - b.amount).slice(0, 3) };
}

// For Today: counts only. No names or amounts, because Money has the passcode.
export const moneyDue = ({ bills, txs, reviews, snaps, hasMoney }, today) => ({ bills: billsDue(bills, txs, today).length, review: reviewDue(reviews, txs, today), month: hasMoney ? snapshotDue(snaps, today) : null });
