import { html, useState, Card, Button, Field, Icon } from '../ui/kit.js';
import { db } from '../core/db.js';
import { UserError, uid } from '../core/util.js';
import { monthOf } from '../logic/mind.js';
import { FAMILY, budgetsFor, inMonth, byCategory, pounds, typed } from '../logic/money.js';
import { Form, Money, amount, shownCats } from './money-ui.js';

// A budget lasts until you change it. Changing it now never rewrites the months before.
export function Budgets({ d, today }) {
  const month = monthOf(today), plan = budgetsFor(d.budgets, month), by = byCategory(inMonth(d.txs, month), d.categories), [edit, setEdit] = useState(undefined), total = [...plan.values()].reduce((a, b) => a + b, 0), shown = shownCats(d.categories), gone = d.categories.filter(c => c.gone);
  const row = c => html`<button type="button" class="row" key=${c.id} onClick=${() => setEdit(c)}><span class="row-text"><b>${c.name}</b><small>${pounds(by.get(c.id) ?? 0)} spent this month</small></span><span class="value">${plan.has(c.id) ? pounds(plan.get(c.id)) : 'No budget'}</span><${Icon} name="chevron" /></button>`;
  return html`<${Card}><p class="big">${pounds(total)}</p><p class="muted">a month in total. Left to spend is this, less what you’ve spent, less bills still to pay. So include your bills here.</p></${Card}>
    <${Card} class="rows">${shown.map(row)}</${Card}><${Button} icon="plus" onClick=${() => setEdit(null)}>Add a category</${Button}>
    ${gone.length > 0 && html`<${Card} class="rows"><h2 class="row-title">Hidden</h2>${gone.map(row)}</${Card}>`}
    ${edit !== undefined && html`<${Category} key=${edit?.id ?? 'new'} c=${edit} d=${d} plan=${plan} month=${month} onClose=${() => setEdit(undefined)} />`}`;
}
function Category({ c, d, plan, month, onClose }) {
  const shown = shownCats(d.categories), at = shown.findIndex(x => x.id === c?.id);
  const save = async f => {
    const name = f.name.trim(), p = f.budget.trim() ? amount(f.budget, 'the budget') : 0;
    if (!name) throw new UserError('Write a name.');
    if (d.categories.some(x => x.id !== f.id && !x.gone && x.name.toLowerCase() === name.toLowerCase())) throw new UserError('You already have a category with that name.');
    await db.tx(['categories', 'budgets'], 'readwrite', async t => {
      await db.change(t, 'categories', f.id, old => ({ order: d.categories.length + 1, ...c, ...old, name }));
      if (p !== (plan.get(f.id) ?? 0)) await db.change(t, 'budgets', `${month}|${f.id}`, () => ({ month, categoryId: f.id, amount: p }));
    });
  };
  const up = async () => { const list = [...shown]; [list[at - 1], list[at]] = [list[at], list[at - 1]]; await db.tx('categories', 'readwrite', async t => { for (const [order, x] of list.entries()) await db.change(t, 'categories', x.id, old => ({ ...x, ...old, order })); }); onClose(); };
  const hide = { text: c?.gone ? 'Show it again' : 'Hide it', sure: c?.gone ? 'Tap again to show it' : 'Tap again to hide it. Past spending keeps it', run: () => db.tx(['categories', 'budgets'], 'readwrite', async t => { await db.change(t, 'categories', c.id, old => ({ ...c, ...old, gone: !c.gone })); if (!c.gone && plan.has(c.id)) await db.change(t, 'budgets', `${month}|${c.id}`, () => ({ month, categoryId: c.id, amount: 0 })); }) };
  return html`<${Form} title=${c ? c.name : 'New category'} name=${`category.${c?.id ?? 'new'}`} start=${{ id: c?.id ?? uid(), name: c?.name ?? '', budget: typed(plan.get(c?.id) ?? null) }} save=${save} onClose=${onClose} remove=${c && c.id !== FAMILY && hide}>${(f, set) => html`
    <${Field} label="Name" maxlength="40" value=${f.name} onInput=${e => set({ name: e.target.value })} /><${Money} label="Budget a month (optional)" value=${f.budget} onValue=${v => set({ budget: v })} />
    ${at > 0 && html`<${Button} onClick=${up}>Move up</${Button}>`}`}</${Form}>`;
}
