import { html, useState, useAction, useTyping, Card, Button, Field, Chips, Select, LinkRow, Note, ErrorNote, FilePick, Remove } from '../ui/kit.js';
import { db, req } from '../core/db.js';
import { UserError, uid, plural } from '../core/util.js';
import { formatDay, formatMoment } from '../core/dates.js';
import { lifeDay } from '../core/prayer.js';
import { exact, signed, pounds, typed, toSort, unpair, possiblePairs } from '../logic/money.js';
import { readTable, guess, mapProblem, readRows, closing, mainRows, planImport } from '../logic/csv.js';
import { Form, Money, amount, pastDay, WORDS } from './money-ui.js';

const BANKS = [['revolut', 'Revolut'], ['lloyds', 'Lloyds'], ['other', 'Another']], day = d => formatDay(d, { day: 'numeric', month: 'short', year: 'numeric' });
const bankKey = a => a.bank === 'other' ? a.bankName.trim().toLowerCase() : a.bank, bankName = a => BANKS.find(([k]) => k === a.bank && k !== 'other')?.[1] ?? a.bankName;

// A bank may save its file as UTF-8, UTF-16 or the older Windows letters.
async function readText(file) {
  if (file.size > 10e6) throw new UserError('This file is too big for a statement. Choose a shorter date range.');
  const b = new Uint8Array(await file.arrayBuffer());
  if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
}
// Worked out again from what's saved at the moment you tap Import, all in one go: a double tap, or a
// second copy of the app, can't add anything twice, and a failure half-way leaves nothing behind.
export const runImport = (accountId, bank, table, map, apart) => db.tx(['transactions', 'importBatches', 'settings', 'accounts', 'bills'], 'readwrite', async t => {
  const all = s => req(t.objectStore(s).getAll()), [txs, bills, words] = [await all('transactions'), await all('bills'), (await req(t.objectStore('settings').get(WORDS)))?.value ?? []], { rows } = readRows(table, map), batch = uid();
  const plan = planImport(rows, { txs, bills, words: words.map(w => w.text) }, accountId, apart), from = r => ({ date: r.date, amount: r.amount, text: r.text, batch, ...(r.product && { product: r.product }) }), end = closing(mainRows(rows, txs, accountId));
  for (const { line, pairLine, product, ...r } of plan.add) { const id = `${batch}|${line}`; await db.change(t, 'transactions', id, () => ({ ...r, pair: pairLine ? `${batch}|${pairLine}` : r.pair, from: from({ ...r, product }), note: '' })); if (r.pair) await db.change(t, 'transactions', r.pair, old => ({ ...old, kind: 'transfer', categoryId: null, auto: !old.sorted, pair: id })); }
  for (const { row, tx } of plan.match) await db.change(t, 'transactions', tx.id, old => ({ ...old, accountId, from: from(row), text: old.text || row.text }));
  for (const { id, product, ...p } of plan.mend) await db.change(t, 'transactions', id, old => ({ ...old, ...p, from: { ...old.from, ...(product && { product }) } }));
  const done = { added: plan.add.length, mended: plan.mend.length, matched: plan.match.length, already: plan.already, transfers: plan.add.filter(r => r.kind === 'transfer').length, sort: toSort(plan.add).length };
  // The balance before and after is kept with the import, so undoing it can put the old one back.
  const acc = await req(t.objectStore('accounts').get(accountId)), moved = !!end && !!acc && (!acc.balanceOn || acc.balanceOn <= end.date), balance = moved ? { was: acc.balance ?? null, wasOn: acc.balanceOn ?? null, now: end.balance, nowOn: end.date } : null;
  if (done.added + done.matched) await db.change(t, 'importBatches', batch, () => ({ date: lifeDay(), at: new Date().toISOString(), accountId, added: done.added, matched: done.matched, balance }));
  await db.change(t, 'settings', 'csvLayouts', old => ({ value: { ...old?.value, [bank]: { ...old?.value?.[bank], [table.sign]: map } } }));
  if (balance) await db.change(t, 'accounts', accountId, old => ({ ...old, balance: balance.now, balanceOn: balance.nowOn }));
  return { ...done, batch };
});
// Returns the account if its balance may have come from this import but can't be put back: one from before
// 0.11.0, which didn't keep the balance it replaced.
export const undoImport = batch => db.tx(['transactions', 'importBatches', 'settings', 'accounts'], 'readwrite', async t => {
  const b = await req(t.objectStore('importBatches').get(batch)), acc = b && await req(t.objectStore('accounts').get(b.accountId)), set = b?.balance;
  const words = ((await req(t.objectStore('settings').get(WORDS)))?.value ?? []).map(w => w.text), txs = await req(t.objectStore('transactions').getAll()), gone = new Set(txs.filter(x => x.from?.batch === batch && x.id.startsWith(`${batch}|`)).map(x => x.id));
  for (const x of txs) if (x.from?.batch === batch && x.kind === 'ignored') gone.add(x.id); // deleted by you: stays deleted
  for (const id of gone) await req(t.objectStore('transactions').delete(id));
  for (const x of txs) if (!gone.has(x.id) && (x.from?.batch === batch || gone.has(x.pair))) await db.change(t, 'transactions', x.id, old => ({ ...(gone.has(x.pair) ? unpair(old, words) : old), ...(x.from?.batch === batch && { from: null, accountId: null }) }));
  await req(t.objectStore('importBatches').delete(batch));
  // Only if it's still the balance this import set. A later import, or you, may have changed it since. Then
  // the later import has to go back to what there was before this one.
  if (set) {
    if (acc?.balance === set.now && acc.balanceOn === set.nowOn) await db.change(t, 'accounts', acc.id, old => ({ ...old, balance: set.was, balanceOn: set.wasOn }));
    else for (const x of await req(t.objectStore('importBatches').getAll())) if (x.accountId === b.accountId && x.at > b.at && x.balance?.was === set.now && x.balance.wasOn === set.nowOn) await db.change(t, 'importBatches', x.id, old => ({ ...old, balance: { ...old.balance, was: set.was, wasOn: set.wasOn } }));
  }
  return b && !('balance' in b) && acc?.balance != null ? acc : null;
});

export function Import({ d, today }) {
  const [edit, setEdit] = useState(undefined), [job, setJob] = useState(null), [done, setDone] = useState(null), [check, setCheck] = useState(null);
  const read = useAction(async (account, file) => {
    setDone(null); setCheck(null); const table = readTable(await readText(file)), known = (await db.get('settings', 'csvLayouts'))?.value?.[bankKey(account)]?.[table.sign]; // read now: the screen can be a moment behind a big import
    setJob({ account, table, map: known ? { product: guess(table.headers).product, ...known } : guess(table.headers), known: !!known, step: known ? 'check' : 'match' }); window.scrollTo(0, 0);
  });
  useTyping(!!job);
  if (job) return html`<${Job} key=${job.step} job=${job} d=${d} set=${patch => { setJob({ ...job, ...patch }); window.scrollTo(0, 0); }} onStop=${() => setJob(null)} onDone=${r => { setJob(null); setDone(r); window.scrollTo(0, 0); }} />`;
  const batches = [...d.importBatches].sort((a, b) => b.at.localeCompare(a.at));
  return html`${check && html`<${Note} tone="warn" title="Check the balance">That import was from before the app kept the balance it replaced. Check what ${check.name} says below, and edit it if it’s wrong.</${Note}>`}${done && html`<${Note} tone="good" title=${done.added + done.matched ? `${plural(done.added, 'line')} added` : 'Nothing new in that file'} actions=${done.sort > 0 && html`<a class="btn small main" href="#/money/sort">Sort ${done.sort}</a>`}>${[done.matched && `${done.matched} matched to spends you’d already added`, done.mended && `${plural(done.mended, 'line')} changed to transfers`, done.transfers && plural(done.transfers, 'transfer'), done.already && `${done.already} already here`].filter(Boolean).join(', ') || 'Done'}.</${Note}>`}
    <${ErrorNote} error=${read.error} />
    ${!d.accounts.length && html`<p class="muted">Add each account you want to import, like Revolut and Lloyds. Then download a CSV statement in your bank’s app or website, save it to Files, and choose it here. It’s read on this phone and never sent anywhere.</p>`}
    ${d.accounts.map(a => html`<${Card} key=${a.id}><div class="between"><div><h2>${a.name}</h2><small>${[bankName(a), a.balance != null && `${exact(a.balance)} on ${day(a.balanceOn)}`].filter(Boolean).join('. ')}</small></div><button type="button" class="link" onClick=${() => setEdit(a)} aria-label=${`Edit ${a.name}`}>Edit</button></div><${FilePick} busy=${read.busy} onFile=${f => read.run(a, f)}>Choose CSV file</${FilePick}></${Card}>`)}
    <${Button} kind=${d.accounts.length ? '' : 'main'} icon="plus" onClick=${() => setEdit(null)}>Add an account</${Button}>
    <${Card} class="rows"><${LinkRow} to="money/words" title="Transfer words" detail=${d.words.length ? plural(d.words.length, 'word') : 'Names that mean it’s your own money'} /></${Card}>
    ${batches.length > 0 && html`<${Card}><h2>Imports</h2>${batches.slice(0, 12).map(b => html`<details key=${b.id}><summary>${d.accounts.find(a => a.id === b.accountId)?.name ?? 'Removed account'}, ${formatMoment(b.at)}</summary><p class="muted">${plural(b.added, 'line')} added${b.matched ? `, ${b.matched} matched` : ''}. Undoing takes these lines out, with any sorting you did on them. Spends you added by hand stay.</p><${Remove} run=${async () => { setCheck(null); setCheck(await undoImport(b.id)); }} sure="Tap again to undo it">Undo this import</${Remove}></details>`)}</${Card}>`}
    ${edit !== undefined && html`<${AccountSheet} key=${edit?.id ?? 'new'} a=${edit} d=${d} today=${today} onClose=${() => setEdit(undefined)} />`}`;
}

export function AccountSheet({ a, d, today, onClose }) {
  const lines = a ? d.txs.filter(t => t.accountId === a.id).length : 0;
  const save = async f => {
    const name = f.name.trim(), other = f.bankName.trim(), minus = /^\s*[-−]/.test(f.balance), p = f.balance.trim() ? amount(f.balance.replace(/^\s*[-−]/, ''), 'the balance') * (minus ? -1 : 1) : null;
    if (!name) throw new UserError('Name the account.'); if (f.bank === 'other' && !other) throw new UserError('Write the bank’s name.');
    const on = p === null ? null : p === (a?.balance ?? null) && f.balanceOn === a?.balanceOn ? a.balanceOn : pastDay(f.balanceOn, today);
    await db.update('accounts', f.id, old => ({ ...old, name, bank: f.bank, bankName: f.bank === 'other' ? other : '', balance: p, balanceOn: on }));
  };
  return html`<${Form} title=${a ? 'Edit account' : 'New account'} name=${`account.${a?.id ?? 'new'}`} start=${{ id: a?.id ?? uid(), name: a?.name ?? '', bank: a?.bank ?? 'revolut', bankName: a?.bankName ?? '', balance: a?.balance == null ? '' : `${a.balance < 0 ? '-' : ''}${typed(Math.abs(a.balance))}`, balanceOn: a?.balanceOn ?? today }} save=${save} onClose=${onClose}
    remove=${a && { run: async () => { if (lines) throw new UserError(`This account has ${plural(lines, 'bank line')}. Undo its imports first.`); await db.delete('accounts', a.id); } }}>${(f, set) => html`
    <${Field} label="Name" maxlength="60" value=${f.name} onInput=${e => set({ name: e.target.value })} /><${Chips} label="Bank" value=${f.bank} options=${BANKS} onChange=${v => set({ bank: v })} />${f.bank === 'other' && html`<${Field} label="Which bank?" maxlength="60" value=${f.bankName} onInput=${e => set({ bankName: e.target.value })} />`}
    <${Field} label="Balance now (optional)" inputmode="text" hint="An import updates this when the file has balances." value=${f.balance} onInput=${e => set({ balance: e.target.value })} /><${Field} label="Balance on" type="date" max=${today} value=${f.balanceOn} onInput=${e => set({ balanceOn: e.target.value })} />`}</${Form}>`;
}

// Two steps: match the columns (the first time, or when the bank changes its file), then check.
function Job({ job, d, set, onStop, onDone }) {
  const { account, table, map, step } = job, bank = bankKey(account), [apart, setApart] = useState(new Set()), [many, setMany] = useState(15);
  const put = patch => set({ map: { ...map, ...patch } }), bad = mapProblem(map), got = bad ? null : readRows(table, map), { rows, left, problems } = got ?? { rows: [], left: {}, problems: [] };
  const plan = rows.length ? planImport(rows, { txs: d.txs, bills: d.bills, words: d.words }, account.id, apart) : { add: [], match: [], mend: [], already: 0, other: 0 };
  const maybe = new Set(possiblePairs([...d.txs, ...plan.add.map(r => ({ ...r, id: `new|${r.line}`, from: r, pair: r.pairLine ? `new|${r.pairLine}` : r.pair }))]).flatMap(p => [p.out.id, p.in.id]));
  const go = useAction(async () => onDone(await runImport(account.id, bank, table, map, apart)));
  const stop = html`<${Button} onClick=${onStop}>Stop, import nothing</${Button}>`, side = l => l.reduce((n, r) => n + r.amount, 0), out = plan.add.filter(r => r.amount < 0 && r.kind !== 'transfer'), came = plan.add.filter(r => r.amount > 0 && r.kind !== 'transfer'), moved = plan.add.filter(r => r.kind === 'transfer');
  if (step === 'match') {
    const product = guess(table.headers).product !== null, first = table.rows[0].cells, options = [['', 'Not in this file'], ...table.headers.map((h, i) => [String(i), `${h}${first[i] ? `: ${first[i].slice(0, 24)}` : ''}`])], col = (k, label, hint) => html`<${Select} key=${k} label=${label} hint=${hint} value=${map[k] == null ? '' : String(map[k])} options=${options} onChange=${v => put({ [k]: v === '' ? null : Number(v) })} />`;
    return html`<p class="muted">${Object.keys(d.layouts[bank] ?? {}).length ? `This ${bankName(account)} file has different columns from last time.` : `The first ${bankName(account)} file.`} Check what each column is. It’s remembered for next time. The example is from the first line.</p>
      ${d.txs.some(t => t.accountId === account.id) && html`<${Note} tone="warn">This account already has bank lines. If the date or description here comes from a different column than before, old lines could come in twice.</${Note}>`}
      <${Card}>${col('date', 'Date')}${col('text', 'Description')}<${Chips} label="Amounts are in" value=${map.style} options=${[['one', 'One column'], ['two', 'Two: out and in']]} onChange=${v => put({ style: v })} />
        ${map.style === 'two' ? html`${col('out', 'Money out')}${col('in', 'Money in')}` : html`${col('amount', 'Amount')}<${Chips} label="Money out is written" value=${map.flip} options=${[[false, 'With a minus'], [true, 'Without a minus']]} onChange=${v => put({ flip: v })} />`}</${Card}>
      <${Card}><h2>If the file has them</h2>${col('balance', 'Balance')}${col('fee', 'Fee', 'Taken off as well as the amount.')}${col('state', 'Status', 'Pending and failed lines are left out.')}${col('currency', 'Currency', 'Only pounds are brought in.')}${product && col('product', 'Savings or pocket', 'Revolut puts these in the same file, in the column called Product. Moving money to them is a transfer, not a spend.')}</${Card}>
      <${Card} class="rows"><h2 class="row-title">How it reads</h2>${bad ? html`<p class="warn-text row">${bad}</p>` : rows.length ? rows.slice(0, 4).map(r => html`<div class="row" key=${r.line}><span class="row-text"><b>${r.text}</b><small>${formatDay(r.date, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}</small></span><span class="value">${r.amount < 0 ? 'Out' : 'In'} ${exact(Math.abs(r.amount))}</span></div>`) : html`<p class="bad-text row">No line can be read this way. ${problems[0] ? `Line ${problems[0].line}: ${problems[0].why}.` : ''}</p>`}</${Card}>
      <${Button} kind="main" disabled=${!rows.length} onClick=${() => set({ step: 'check' })}>These are right</${Button}>${stop}`;
  }
  const row = (r, note) => html`<div class="row" key=${r.line}><span class="row-text"><b>${r.text}</b><small>${day(r.date)}${note ? `. ${note}` : ''}</small></span><span class="value">${signed(r.amount)}</span></div>`, skipped = [left.pending && `${left.pending} pending (they’ll come in next time)`, left.failed && `${left.failed} failed or reverted`, left.currency && `${left.currency} not in pounds`, left.zero && `${left.zero} with no amount`].filter(Boolean);
  return html`<p class="muted">${account.name}. ${plural(rows.length, 'line')}${rows.length ? `, ${day(rows.map(r => r.date).sort()[0])} to ${day(rows.map(r => r.date).sort().at(-1))}` : ''}.</p>
    <${Card}><div class="week two"><div><b>${exact(-side(out))}</b><small>Out, ${plural(out.length, 'new line')}</small></div><div><b>${exact(side(came))}</b><small>In, ${plural(came.length, 'new line')}</small></div></div>${plan.already > 0 && html`<p class="muted">${plural(plan.already, 'line')} already here, so left out.</p>`}${skipped.length > 0 && html`<p class="muted">Also left out: ${skipped.join(', ')}.</p>`}</${Card}>
    ${plan.mend.length > 0 && html`<${Note} title=${`${plural(plan.mend.length, 'line')} already here will be changed to transfers`}>${plan.mend.length === 1 ? 'It’s' : 'They’re'} your own money moving to or from savings, and the last version counted ${plan.mend.length === 1 ? 'it' : 'them'} as spending or income.</${Note}>`}
    ${plan.other >= 3 && plan.other * 2 >= rows.length && html`<${Note} tone="bad" title="Is this the right account?">${plural(plan.other, 'line')} here ${plan.other === 1 ? 'is' : 'are'} already in another of your accounts.</${Note}>`}
    ${problems.length > 0 && html`<${Note} tone="bad" title=${`${plural(problems.length, 'line')} can’t be read and won’t be added`}><ul>${problems.slice(0, 5).map(p => html`<li>Line ${p.line}: ${p.why}.</li>`)}</ul></${Note}>`}
    ${plan.match.length > 0 && html`<${Card} class="rows"><h2 class="row-title">Same as spends you added</h2><p class="muted">These are joined together, not counted twice.</p>${plan.match.map(({ row: r, tx }) => html`<div class="row" key=${r.line}><span class="row-text"><b>${r.text}</b><small>${exact(Math.abs(r.amount))}, yours on ${day(tx.date)}</small></span><button type="button" class="btn small" onClick=${() => setApart(new Set([...apart, r.line]))}>Not the same</button></div>`)}</${Card}>`}
    ${moved.length > 0 && html`<${Card} class="rows"><h2 class="row-title">Transfers between your accounts</h2><p class="muted">Not spending or income. If one is wrong, change it after in Spending.</p>${moved.slice(0, many).map(r => row(r))}</${Card}>`}
    ${out.length + came.length > 0 && html`<${Card} class="rows"><h2 class="row-title">New</h2>${[...out, ...came].sort((a, b) => b.date.localeCompare(a.date)).slice(0, many).map(r => row(r, maybe.has(`new|${r.line}`) ? 'Possible transfer. Sort will ask' : r.auto ? r.kind === 'income' ? 'Income' : d.categories.find(c => c.id === r.categoryId)?.name : ''))}</${Card}>`}
    ${Math.max(out.length + came.length, moved.length) > many && html`<${Button} onClick=${() => setMany(many + 100)}>Show more</${Button}>`}
    <${ErrorNote} error=${go.error} /><${Button} kind="main" busy=${go.busy} disabled=${!rows.length} onClick=${go.run}>${plan.add.length + plan.match.length ? `Import ${plural(plan.add.length + plan.match.length, 'line')}` : plan.mend.length ? `Change ${plural(plan.mend.length, 'line')} to transfers` : 'Nothing new to add. Finish'}</${Button}><${Button} onClick=${() => set({ step: 'match' })}>Change the columns</${Button}>${stop}`;
}
