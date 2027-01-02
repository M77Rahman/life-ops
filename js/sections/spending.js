import { html, useState, useRef, useAction, useWrites, Card, Button, LinkRow, ErrorNote, Note, Icon, Area } from '../ui/kit.js';
import { ListEditor } from '../ui/text.js';
import { addDays, mondayOf, formatDay } from '../core/dates.js';
import { plural } from '../core/util.js';
import { monthOf, monthName, isMonth } from '../logic/mind.js';
import { FAMILY, isOwn, inMonth, between, spent, income, byCategory, budgetsFor, newest, toSort, possiblePairs, sameKey, shop, pounds, exact, signed, week, reviewId, reviewDue, unpaid, counted } from '../logic/money.js';
import { TxRow, TxSheet, MonthBar, Bar, Form, catName, shownCats, sortLike, answerPair, WORDS } from './money-ui.js';
import { saveNoted } from './decisions.js';

const short = d => formatDay(d, { day: 'numeric', month: 'short' });
// One category and its budget. Without a budget the bar shows nothing.
const CatRow = ({ name, out, plan, on, onPick }) => html`<button type="button" class="row" aria-pressed=${on ? 'true' : 'false'} onClick=${onPick}><span class="row-text"><b>${name}</b>${plan ? html`<small class=${out > plan ? 'bad-text' : ''}>${out > plan ? `${pounds(out - plan)} over ${pounds(plan)}` : `${pounds(plan - out)} left of ${pounds(plan)}`}</small><${Bar} part=${out} whole=${plan} />` : html`<small>No budget</small>`}</span><span class="value">${exact(out)}</span></button>`;

export function Spending({ d, today, id }) {
  const now = monthOf(today), [month, setMonth] = useState(isMonth(id) && id <= now ? id : now), [cat, setCat] = useState(null), [open, setOpen] = useState(undefined), [many, setMany] = useState(40);
  const txs = inMonth(d.txs, month), by = byCategory(txs, d.categories), plan = budgetsFor(d.budgets, month), sort = toSort(d.txs).length, cats = d.categories.filter(c => by.has(c.id) || plan.has(c.id)), list = txs.filter(t => !cat || (t.kind === 'spend' && (cat === 'none' ? !catName(d.categories, t.categoryId) : t.categoryId === cat))).sort(newest);
  return html`<${Card}><${MonthBar} month=${month} last=${now} onPick=${m => { setMonth(m); setCat(null); setMany(40); }} />
      <div class="week three sum3"><div><b>${pounds(spent(txs))}</b><small>Spent</small></div><div><b>${pounds(income(txs))}</b><small>Came in</small></div><div><b>${pounds(income(txs) - spent(txs))}</b><small>Difference</small></div></div><p class="muted small-text">Transfers between your own accounts are left out.</p></${Card}>
    ${sort > 0 && html`<${Card} class="rows"><${LinkRow} to="money/sort" title=${`${plural(sort, 'bank line')} to sort`} detail=${html`<span class="warn-text">Choose what each one was</span>`} /></${Card}>`}
    ${(cats.length > 0 || by.has(null)) && html`<${Card} class="rows">${cats.map(c => html`<${CatRow} key=${c.id} name=${c.name} out=${by.get(c.id) ?? 0} plan=${plan.get(c.id)} on=${cat === c.id} onPick=${() => setCat(cat === c.id ? null : c.id)} />`)}${by.has(null) && html`<${CatRow} name="Not sorted yet" out=${by.get(null)} on=${cat === 'none'} onPick=${() => setCat(cat === 'none' ? null : 'none')} />`}</${Card}>`}
    <${Button} icon="plus" onClick=${() => setOpen(null)}>Add money in or out</${Button}>
    ${list.length ? html`<${Card} class="rows"><div class="between row-title"><h2>${cat ? cat === 'none' ? 'Not sorted yet' : catName(d.categories, cat) : 'Everything'}</h2>${cat && html`<button type="button" class="link" onClick=${() => setCat(null)}>Show all</button>`}</div>${list.slice(0, many).map(t => html`<${TxRow} key=${t.id} t=${t} d=${d} today=${today} onOpen=${setOpen} />`)}</${Card}>` : html`<p class="muted">Nothing in ${monthName(month)} yet.</p>`}
    ${list.length > many && html`<${Button} onClick=${() => setMany(many + 100)}>Show more</${Button}>`}
    ${open !== undefined && html`<${TxSheet} key=${open?.id ?? 'new'} tx=${open} d=${d} today=${today} onClose=${() => setOpen(undefined)} />`}`;
}

// Bank lines nobody has explained yet, one card for each shop. One tap sorts them all, and the app
// does the same with new ones from that shop.
export function Sort({ d, today }) {
  const { go, error } = useWrites(), [open, setOpen] = useState(null), [did, setDid] = useState(null), last = useRef(0), groups = new Map(), pairs = possiblePairs(d.txs), asked = new Set(pairs.flatMap(p => [p.out.id, p.in.id]));
  for (const t of toSort(d.txs).filter(t => !asked.has(t.id)).sort(newest)) { const k = sameKey(t); groups.set(k, [...(groups.get(k) ?? []), t]); }
  // The second half of a double tap could land on the next card, which has just moved up.
  const once = f => { if (Date.now() - last.current < 400) return; last.current = Date.now(); f(); };
  const answer = (p, yes) => once(() => go(answerPair(p, yes).then(() => setDid(yes ? 'Saved as a transfer. Neither one counts.' : 'Both still count.'))));
  const list = [...groups.values()], set = (g, patch, as) => once(() => go(sortLike(d.txs, g.map(t => t.id), { categoryId: null, ...patch }).then(n => setDid(`${plural(n, 'line')} saved as ${as}.`))));
  return html`${did && html`<p class="good-text" role="status">${did}</p>`}<${ErrorNote} error=${error} />
    ${list.length + pairs.length ? html`<p class="muted">Until you choose, money out counts as spending and money in as income.</p>` : html`<${Note} tone="good" title="All sorted">New lines from shops you’ve sorted are done for you.</${Note}>`}
    ${pairs.slice(0, 20).map(p => html`<${Card} key=${`${p.out.id}>${p.in.id}`} class="rows"><h2 class="row-title">Possible transfer</h2>${[p.out, p.in].map(t => html`<div class="row" key=${t.id}><span class="row-text"><b>${t.text}</b><small>${short(t.date)}, ${d.accounts.find(a => a.id === t.accountId)?.name ?? 'removed account'}</small></span><span class="value">${signed(t.amount)}</span></div>`)}
      <p class="muted">Is this your own money moving between accounts?</p><div class="pair answers"><${Button} onClick=${() => answer(p, true)}>Yes, a transfer</${Button}><${Button} onClick=${() => answer(p, false)}>No, count both</${Button}></div></${Card}>`)}
    ${list.slice(0, 20).map(g => { const t = g[0], out = t.amount < 0, total = g.reduce((n, x) => n + x.amount, 0); return html`<${Card} key=${sameKey(t)}><div class="between"><h2>${t.text}</h2><b>${signed(total)}</b></div><p class="muted">${g.length > 1 ? `${g.length} lines, the latest on ${short(t.date)}` : short(t.date)}</p>
      <div class="chips" role="group" aria-label=${`What was ${shop(t.text)}?`}>${out ? shownCats(d.categories).map(c => html`<button type="button" key=${c.id} onClick=${() => set(g, { kind: 'spend', categoryId: c.id }, c.name)}>${c.name}</button>`) : html`<button type="button" onClick=${() => set(g, { kind: 'income' }, 'income')}>Income</button>`}<button type="button" onClick=${() => set(g, { kind: 'transfer' }, 'a transfer')}>My own transfer</button><button type="button" onClick=${() => setOpen(t)}>${out ? 'More' : 'Refund or more'}</button></div></${Card}>`; })}
    ${list.length > 20 && html`<p class="muted">${plural(list.length - 20, 'more')} after these.</p>`}
    ${open && html`<${TxSheet} key=${open.id} tx=${open} d=${d} today=${today} onClose=${() => setOpen(null)} />`}`;
}

export function Words({ d }) {
  const hit = toSort(d.txs).filter(t => isOwn(t.text, d.words)), mark = useAction(() => sortLike(d.txs, hit.map(t => t.id), { kind: 'transfer', categoryId: null }));
  return html`<p class="muted">Words on a bank line that mean it’s you: your own name as the bank writes it, or your investment account. New lines with one of these become transfers, never spending or income.</p>
    ${hit.length > 0 && html`<${Note} title=${`${plural(hit.length, 'bank line')} already here with these words`} actions=${html`<${Button} kind="small main" busy=${mark.busy} onClick=${mark.run}>Mark as transfers</${Button}>`}>They haven’t been sorted yet.</${Note}>`}<${ErrorNote} error=${mark.error} />
    <${ListEditor} id=${WORDS} start=${[]} label="Word or name" hint="At least 3 letters. Small and capital letters are the same." empty="None yet. Without one, a transfer between two banks still counts until you confirm it in Sort." />`;
}

// ---- the Sunday review: the week's spending, and one thing to change ----
export function Review({ d, today }) {
  const due = reviewDue(d.reviews, d.txs, today), this_ = mondayOf(today), [monday, setMonday] = useState(due ?? this_), [edit, setEdit] = useState(false), w = week(d.txs, monday), by = [...byCategory(w.txs, d.categories)].sort((a, b) => b[1] - a[1]), done = d.reviews.find(r => r.id === reviewId(monday)), before = d.reviews.find(r => r.id === reviewId(addDays(monday, -7)));
  const plan = budgetsFor(d.budgets, monthOf(today)), month = byCategory(inMonth(d.txs, monthOf(today)), d.categories), tight = [...plan].filter(([id, p]) => (month.get(id) ?? 0) > p * .8), ahead = unpaid(d.bills, d.txs, addDays(today, 7)), sort = toSort(w.txs).length, [open, setOpen] = useState(null), compare = (n, t) => n === w.spent ? `The same as ${t}` : `${pounds(Math.abs(w.spent - n))} ${w.spent > n ? 'more' : 'less'} than ${t}`;
  return html`<${Card}><div class="between day-bar"><button type="button" class="btn small" aria-label="The week before" onClick=${() => setMonday(addDays(monday, -7))}><${Icon} name="back" /></button><b>${short(monday)} to ${short(addDays(monday, 6))}</b>${monday < this_ ? html`<button type="button" class="btn small" aria-label="The week after" onClick=${() => setMonday(addDays(monday, 7))}><${Icon} name="chevron" /></button>` : html`<span class="gap"></span>`}</div>
      <p class="big">${exact(w.spent)}</p><p class="muted">${[w.last !== null && compare(w.last, 'the week before'), w.usual !== null && compare(w.usual, 'your usual week')].filter(Boolean).join('. ') || 'Your first week here.'}</p></${Card}>
    ${before?.note && html`<div class="tip"><small>Last week you said</small><p class="pre">${before.note}</p></div>`}
    ${sort > 0 && html`<${Card} class="rows"><${LinkRow} to="money/sort" title=${`${plural(sort, 'line')} this week to sort`} detail="Sort them first, so the numbers are right" /></${Card}>`}
    ${by.length > 0 && html`<${Card} class="rows"><h2 class="row-title">Where it went</h2>${by.map(([id, n]) => html`<div class="row" key=${id}><span class="row-text">${catName(d.categories, id) ?? 'Not sorted yet'}</span><span class="value">${exact(n)}</span></div>`)}</${Card}>`}
    ${w.biggest.length > 0 && html`<${Card} class="rows"><h2 class="row-title">Biggest</h2>${w.biggest.map(t => html`<${TxRow} key=${t.id} t=${t} d=${d} today=${today} onOpen=${setOpen} />`)}</${Card}>`}
    ${monday === this_ || due === monday ? html`${tight.length > 0 && html`<${Card} class="rows"><h2 class="row-title">Budgets nearly used</h2>${tight.map(([id, p]) => html`<div class="row" key=${id}><span class="row-text">${catName(d.categories, id) ?? 'Removed'}</span><span class="value warn">${pounds(month.get(id))} of ${pounds(p)}</span></div>`)}</${Card}>`}${ahead.length > 0 && html`<${Card} class="rows"><h2 class="row-title">Bills in the next 7 days</h2>${ahead.map(u => html`<div class="row" key=${u.bill.id + u.due}><span class="row-text"><b>${u.bill.name}</b><small>${short(u.due)}</small></span><span class="value">${exact(u.bill.amount)}</span></div>`)}</${Card}>`}` : null}
    ${done ? html`<${Card}><div class="between"><h2>Reviewed</h2><button type="button" class="link" onClick=${() => setEdit(true)}>Edit</button></div><p class="pre">${done.note || 'Nothing to change.'}</p></${Card}>` : html`<${Button} kind="main" onClick=${() => setEdit(true)}>Finish this review</${Button}>`}
    ${edit && html`<${Form} title="Finish the review" name=${`review.${monday}`} start=${{ note: done?.note ?? '' }} onClose=${() => setEdit(false)} save=${f => saveNoted('weeklyReviews', reviewId(monday), old => ({ ...old, date: monday, kind: 'money', note: f.note.trim() }), { id: reviewId(monday), date: done ? addDays(monday, 6) : today, section: 'Spending review', text: f.note.trim() })}>${(f, set) => html`<${Area} label="What will you change next week? (optional)" hint="One thing is enough. You’ll see it next Sunday." value=${f.note} onValue=${v => set({ note: v })} />`}</${Form}>`}
    ${open && html`<${TxSheet} key=${open.id} tx=${open} d=${d} today=${today} onClose=${() => setOpen(null)} />`}`;
}

// ---- family giving: spending in its own category, with who it was for ----
export function Family({ d, today }) {
  const [open, setOpen] = useState(undefined), [many, setMany] = useState(40), all = d.txs.filter(t => counted(t) && t.kind === 'spend' && t.categoryId === FAMILY).sort(newest), year = today.slice(0, 4), mine = all.filter(t => t.date.startsWith(year)), people = new Map();
  for (const t of mine) people.set(t.person ?? null, (people.get(t.person ?? null) ?? 0) - t.amount);
  return html`<${Button} kind="main" icon="plus" onClick=${() => setOpen(null)}>Add giving</${Button}>
    ${all.length > 0 && html`<${Card}><div class="week two"><div><b>${pounds(spent(inMonth(all, monthOf(today))))}</b><small>${monthName(monthOf(today), false)}</small></div><div><b>${pounds(spent(mine))}</b><small>${year}</small></div></div></${Card}>`}
    ${people.size > 0 && html`<${Card} class="rows"><h2 class="row-title">${year}, by person</h2>${[...people].sort((a, b) => b[1] - a[1]).map(([p, n]) => html`<div class="row" key=${p}><span class="row-text">${p ?? 'No name'}</span><span class="value">${exact(n)}</span></div>`)}</${Card}>`}
    ${all.length ? html`<${Card} class="rows">${all.slice(0, many).map(t => html`<${TxRow} key=${t.id} t=${t} d=${d} today=${today} onOpen=${setOpen} />`)}</${Card}>` : html`<p class="muted">Money you give to family. It counts as spending, in its own category, and bank lines you sort as “${catName(d.categories, FAMILY)}” show here too.</p>`}
    ${all.length > many && html`<${Button} onClick=${() => setMany(many + 100)}>Show more</${Button}>`}
    ${open !== undefined && html`<${TxSheet} key=${open?.id ?? 'new'} title=${open ? undefined : 'Add giving'} preset=${{ categoryId: FAMILY }} tx=${open} d=${d} today=${today} onClose=${() => setOpen(undefined)} />`}`;
}
