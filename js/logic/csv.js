import { isDay, daysBetween } from '../core/dates.js';
import { UserError } from '../core/util.js';
import { MAX, sameKey, counted, dueDates, isOwn, aside, ownMove, canPair, PAIR_DAYS } from './money.js';

// ---- reading the file ----
// Copes with quotes, commas and line breaks inside quotes, and ; or tab between columns.
export function parseCsv(text) {
  const s = text.replace(/^\uFEFF/, ''), head = s.slice(0, 2000).replace(/"[^"]*"/g, ''), count = c => head.split(c).length, sep = [',', ';', '\t'].sort((a, b) => count(b) - count(a))[0];
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (c === sep) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (quoted) throw new UserError('This file is cut short or damaged: a quote mark is never closed. Download it from your bank again.');
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows;
}
// { headers, rows: [{ line, cells }], sign }. `sign` is how a bank's layout is recognised next time: its
// column names only, never anything from the rows.
export function readTable(text) {
  if (!text.trim()) throw new UserError('This file is empty.');
  if (text.includes('\0') || /^(PK|%PDF|\s*<)/.test(text)) throw new UserError('This isn’t a CSV file. In your bank’s app or website, choose CSV when you download the statement.');
  const all = parseCsv(text).map((cells, i) => ({ line: i + 1, cells })).filter(r => r.cells.some(Boolean)), width = Math.max(...all.slice(0, 50).map(r => r.cells.length));
  const odd = () => new UserError('This doesn’t look like a bank statement: it needs a date, a description and an amount. Choose CSV when you download it.');
  if (width < 3) throw odd();
  // Some banks put a few lines above the column names. A first full line with a date in it means there are none.
  const at = all.findIndex(r => r.cells.length >= width - 1 && r.cells.filter(Boolean).length >= 3); if (at < 0) throw odd();
  const named = !all[at].cells.some(ukDate), headers = Array.from({ length: width }, (_, i) => (named && all[at].cells[i]) || `Column ${i + 1}`), rows = all.slice(named ? at + 1 : at);
  if (!rows.length) throw new UserError('This file has column names but no transactions. Choose a longer date range at your bank.');
  return { headers, rows, sign: named ? headers.join('|').toLowerCase() : `${width} columns` };
}

// ---- one value at a time ----
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// UK dates: the day always comes first. 05/04 is 5 April, and 04/25 isn't a date at all, rather than
// being quietly read the American way. A time after the date is left off. null if it isn't a date.
export function ukDate(text) {
  const s = String(text ?? '').trim().toLowerCase().replace(/[t\s,]+\d{1,2}:\d{2}.*$/, '');
  let y, m, d, x;
  if ((x = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s))) [, y, m, d] = x;
  else if ((x = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/.exec(s))) [, d, m, y] = x;
  else if ((x = /^(?:[a-z]{3,9},? )?(\d{1,2})(?:st|nd|rd|th)?[-/ ]([a-z]{3,9})\.?,?[-/ ](\d{4}|\d{2})$/.exec(s))) { [, d, m, y] = x; m = MONTHS.indexOf(m.slice(0, 3)) + 1; }
  else return null;
  const day = `${String(y).length === 2 ? `20${y}` : y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return isDay(day) ? day : null;
}
// An amount as the bank writes it, in pence with its sign: "-4.50", "(4.50)", "4.50-", "4.50 DR", "1,234.5".
// DR with a minus or brackets is still one minus, and CR never turns a minus into money in.
// More than 2 decimal places go to the nearest penny, halves away from zero. Read as text, never as a
// decimal number, so 1.005 is 101 pence. null if it isn't an amount.
export function bankPence(text) {
  let s = String(text ?? '').trim().replace(/[\u2212\u2013]/g, '-').replace(/[£\s]|gbp/gi, ''), side = '', minus = false;
  const end = () => { const m = !side && /^(.*)(cr|dr)$/i.exec(s); if (m) [s, side] = [m[1], m[2].toLowerCase()]; };
  end(); for (const re of [/^\((.*)\)$/, /^-(.*)$/, /^(.*)-$/]) { const m = re.exec(s); if (m) { s = m[1]; minus = true; break; } }
  end(); minus ||= side === 'dr';
  s = s.replace(/^\+/, '').replace(/^([^.,]*),(\d{1,2})$/, '$1.$2');
  const m = /^(\d{1,3}(?:,\d{3})+|\d*)(?:\.(\d*))?$/.exec(s);
  if (!m || !/\d/.test(s)) return null;
  const dec = (m[2] ?? '').padEnd(3, '0'), n = Number(m[1].replaceAll(',', '') || 0) * 100 + Number(dec.slice(0, 2)) + (dec[2] >= '5' ? 1 : 0);
  return n > MAX ? null : minus && n ? -n : n;
}

// ---- matching columns. map: { date, text, style: 'one' | 'two', amount, flip, out, in, balance, fee, state, currency, product } ----
// Each is a column number, or null. Guesses come from the column names and are always shown to you first.
const WORDS = {
  date: [/(transaction|started|posting|booking).*date/, /date/], text: [/description|details|narrative|merchant|payee/, /reference|name|memo/],
  out: [/debit|paid out|money out|withdraw|payments? out/], in: [/credit|paid in|money in|deposit|receipts?/], amount: [/^amount/, /amount|^value/],
  balance: [/balance/], fee: [/^fees?\b/], state: [/^(state|status)$/], currency: [/^currency/], product: [/^product$/],
};
export function guess(headers) {
  const names = headers.map(h => h.toLowerCase()), used = new Set(), map = {};
  for (const [k, res] of Object.entries(WORDS)) {
    let at = -1; for (const re of res) { at = names.findIndex((n, i) => !used.has(i) && re.test(n)); if (at >= 0) break; }
    map[k] = at >= 0 ? at : null; if (at >= 0) used.add(at);
  }
  const two = map.out !== null && map.in !== null;
  return { ...map, style: two ? 'two' : 'one', flip: false };
}
export function mapProblem(map) {
  const need = map.style === 'two' ? ['date', 'text', 'out', 'in'] : ['date', 'text', 'amount'], cols = need.map(k => map[k]);
  if (cols.some(c => c == null)) return map.style === 'two' ? 'Choose the columns for the date, the description, money out and money in.' : 'Choose the columns for the date, the description and the amount.';
  return new Set(cols).size < cols.length ? 'Two of these use the same column. Choose a different one for each.' : null;
}

// One file can hold more than one of your accounts: Revolut puts savings and pockets in with the main one,
// named in a column called Product. Any other bank's "product" is only the name of its card.
const SIDE = /saving|pocket|vault|deposit|invest/i;
// Each line as { line, date, amount, text, balance }, and what was left out and why. A line that isn't from
// the main account also has its `product`, and then every line has its `time`, which shows which two lines
// are the same move. A layout remembered before `product` was read still gets it from the column's name.
export function readRows(table, map) {
  const rows = [], left = { pending: 0, failed: 0, currency: 0, zero: 0 }, problems = [], col = map.product === undefined ? guess(table.headers).product : map.product;
  const name = cells => col === null ? '' : (cells[col] ?? '').trim(), main = s => /^current/i.test(s), mixed = table.rows.some(r => main(name(r.cells))), side = s => s && !main(s) && (mixed || SIDE.test(s)) ? s : null, any = table.rows.some(r => side(name(r.cells)));
  for (const { line, cells } of table.rows) {
    const at = k => map[k] == null ? '' : cells[map[k]] ?? '', state = at('state'), money = at('currency');
    if (/pending|authori[sz]ed/i.test(state)) { left.pending++; continue; }
    if (/revert|declin|fail|cancel|reject/i.test(state)) { left.failed++; continue; }
    if (money && !/^(gbp|£)$/i.test(money)) { left.currency++; continue; }
    const date = ukDate(at('date')); let amount;
    if (map.style === 'two') { const o = at('out'), i = at('in'), a = o ? bankPence(o) : 0, b = i ? bankPence(i) : 0; amount = (!o && !i) || a === null || b === null ? null : Math.abs(b) - Math.abs(a); }
    else { amount = bankPence(at('amount')); if (amount && map.flip) amount = -amount; }
    const fee = at('fee') ? bankPence(at('fee')) : 0;
    if (!date) { problems.push({ line, why: at('date') ? `“${at('date').slice(0, 30)}” isn’t a UK date` : 'no date' }); continue; }
    if (amount === null || fee === null) { problems.push({ line, why: 'the amount can’t be read' }); continue; }
    amount -= Math.abs(fee);
    if (!amount) { left.zero++; continue; }
    rows.push({ line, date, amount, text: at('text').replace(/\s+/g, ' ').slice(0, 200) || 'No description', balance: bankPence(at('balance')), ...(side(name(cells)) && { product: side(name(cells)) }), ...(any && { time: seconds(at('date')) }) });
  }
  return { rows, left, problems };
}
const seconds = text => { const m = /(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(text); return m ? m[1] * 3600 + m[2] * 60 + Number(m[3] ?? 0) : null; };
// The lines whose balance is the account's own. In a file with savings in it, that's the main account's. A
// file of nothing but savings only counts when the account holds nothing else.
export const mainRows = (rows, txs, accountId) => rows.some(r => !r.product) ? rows.filter(r => !r.product) : txs.some(t => t.accountId === accountId && t.from && !t.from.product) ? [] : rows;
// The balance after the newest line. Banks list newest or oldest first, so it checks which way the
// balances add up. null if neither does, rather than a guess.
export function closing(rows) {
  const r = rows.filter(r => r.balance !== null);
  if (!r.length || r.length < rows.length) return null;
  const fits = list => list.every((x, i) => !i || list[i - 1].balance + x.amount === x.balance), back = [...r].reverse(), asc = fits(r), desc = fits(back);
  if (asc === desc && r.length > 1) return null;
  const x = (asc ? r : back).at(-1);
  return { balance: x.balance, date: x.date };
}

// ---- what an import would do ----
// Works it out from what's saved at that moment, so importing twice, or a file that overlaps the last
// one, adds nothing twice. Two identical lines on one day are both real: lines are counted, not just
// looked up, so if the file has two and one is saved, one more is added.
const plain = s => s.toLowerCase().replace(/\s+/g, ' ').trim(), key = r => `${r.date}|${r.amount}|${plain(r.text)}`;
export const MATCH_BEFORE = 5, MATCH_AFTER = 1;
const near = (d, list) => list.sort((a, b) => Math.abs(daysBetween(a.date, d)) - Math.abs(daysBetween(b.date, d)))[0] ?? null;
// Money moved between the accounts inside one file: the same amount out of one and into another, at the same
// moment, or on the same night if only one line could be the other side. Returns line -> its other side. If it
// isn't clear which line it is, there's none, and Sort asks.
const oneName = l => new Set(l.map(sameKey)).size === 1, across = (a, b) => a.amount === -b.amount && (a.product ?? '') !== (b.product ?? ''), night = (a, b) => Math.abs(daysBetween(a.date, b.date)) <= 1;
function moves(rows) {
  const mates = new Map(), free = r => !mates.has(r.line), join = (a, b) => { mates.set(a.line, b); mates.set(b.line, a); }, sides = rows.filter(aside);
  const gap = (a, b) => a.time == null || b.time == null ? Infinity : Math.abs(daysBetween(a.date, b.date) * 86400 + b.time - a.time);
  for (const limit of [2, 120]) for (const r of sides) if (free(r)) { const fits = rows.filter(q => free(q) && across(r, q) && gap(r, q) <= limit).sort((a, b) => gap(r, a) - gap(r, b)); if (fits.length && oneName(fits)) join(r, fits[0]); }
  for (const r of sides) if (free(r)) { const fits = rows.filter(q => free(q) && across(r, q) && night(r, q)); if (fits.length && oneName(fits)) join(r, near(r.date, fits)); }
  return mates;
}
export function planImport(rows, { txs, bills, words }, accountId, apart = new Set()) {
  const have = new Map(), elsewhere = new Set(), learnt = new Map(), used = new Set(), add = [], match = [], mend = [], mates = moves(rows), got = new Map(); let already = 0, other = 0;
  for (const t of txs) if (t.from) { if (t.accountId === accountId) have.set(key(t.from), [...(have.get(key(t.from)) ?? []), t]); else elsewhere.add(key(t.from)); }
  // The newest thing you chose for each shop, in each direction.
  for (const t of txs) if (t.sorted && counted(t) && t.kind !== 'car' && !t.pairOnly) { const k = sameKey(t), o = learnt.get(k); if (!o || o.date < t.date || (o.date === t.date && (o.updatedAt ?? '') < (t.updatedAt ?? ''))) learnt.set(k, t); }
  const paid = new Set(txs.filter(t => t.billId && counted(t)).map(t => `${t.billId}|${t.billDue}`));
  // The other side of a transfer, only if one of the two lines has a transfer word. If two different
  // names fit, it isn't clear which it is, so neither is paired and Sort asks.
  const close = (a, b) => Math.abs(daysBetween(a.date, b.date)) <= PAIR_DAYS;
  const otherSide = (r, own) => {
    const fits = txs.filter(x => x.amount === -r.amount && canPair(x) && x.accountId !== accountId && !used.has(x.id) && close(x, r)), named = fits.filter(x => isOwn(x.from.text, words)), list = named.length ? named : own ? fits : [], x = oneName(list) ? near(r.date, list) : null;
    return x && (own || oneName(rows.filter(q => q.amount === r.amount && close(q, x) && (learnt.get(sameKey(q))?.kind ?? 'transfer') === 'transfer'))) ? x : null;
  };
  // The other side that an earlier file from this same bank brought in.
  const earlier = r => { const fits = txs.filter(x => x.accountId === accountId && canPair(x) && !used.has(x.id) && across(r, { amount: x.amount, product: x.from.product }) && aside(r.product ? r : x.from) && night(r, x)); return fits.length && oneName(fits) ? near(r.date, fits) : null; };
  for (const r of rows) { const same = have.get(key(r)); if (same?.length) { got.set(r.line, same.shift()); used.add(got.get(r.line).id); } }
  for (const r of rows) {
    if (got.has(r.line)) { already++; continue; }
    const k = key(r);
    if (elsewhere.has(k)) other++;
    // A spend you already added by hand: the bank shows it up to 5 days later.
    const mine = apart.has(r.line) ? null : near(r.date, txs.filter(t => !t.from && counted(t) && !used.has(t.id) && t.amount === r.amount && (!t.accountId || t.accountId === accountId) && daysBetween(t.date, r.date) <= MATCH_BEFORE && daysBetween(r.date, t.date) <= MATCH_AFTER));
    if (mine) { used.add(mine.id); match.push({ row: r, tx: mine }); continue; }
    const t = { line: r.line, date: r.date, amount: r.amount, text: r.text, accountId, kind: r.amount < 0 ? 'spend' : 'income', categoryId: null, sorted: false, auto: false, pair: null, ...(r.product && { product: r.product }) }, old = learnt.get(sameKey(r));
    const own = isOwn(r.text, words), known = old && old.kind !== 'transfer' && !own;
    const pair = known || mates.has(r.line) ? null : earlier(r) ?? otherSide(r, own);
    if (pair) { used.add(pair.id); Object.assign(t, { kind: 'transfer', auto: true, pair: pair.id }); }
    else if (!known && mates.has(r.line)) t.mate = true;
    else if (!known && ownMove(r)) Object.assign(t, { kind: 'transfer', auto: true });
    else if (own) Object.assign(t, { kind: 'transfer', auto: true });
    else if (old) {
      Object.assign(t, { kind: old.kind, categoryId: old.categoryId ?? null, auto: true, ...(old.person && { person: old.person }) });
      const bill = old.billId && bills.find(b => b.id === old.billId), due = bill && near(r.date, dueDates(bill, '9999').filter(d => Math.abs(daysBetween(d, r.date)) <= 7 && !paid.has(`${bill.id}|${d}`)).map(date => ({ date })));
      if (due) { paid.add(`${bill.id}|${due.date}`); Object.assign(t, { billId: bill.id, billDue: due.date }); }
    }
    add.push(t);
  }
  // Then each move inside the file. A side is free if it's new, or saved and never sorted by you: both free
  // sides become one transfer, which also puts right what an older version saved as a spend and an income.
  // If you've said what one side is, that stays, and a savings line opposite it is a transfer on its own.
  const isNew = new Map(add.map(t => [t.line, t])), free = r => { const t = isNew.get(r.line), x = got.get(r.line); return t?.mate ? { t } : x && canPair(x) ? { x } : null; };
  const become = ({ t, x }, r, pair) => t ? Object.assign(t, { kind: 'transfer', auto: true }, pair) : (pair || x.kind !== 'transfer') && mend.push({ id: x.id, kind: 'transfer', categoryId: null, auto: !x.sorted, ...pair, ...(r.product && { product: r.product }) });
  for (const r of rows) {
    const side = free(r), q = mates.get(r.line), other = q && free(q); if (!side) continue;
    if (other) { if (side.t) become(side, r, other.t ? { pairLine: q.line } : { pair: other.x.id }); else if (other.x) become(side, r, { pair: other.x.id }); } // saved with new: the import joins the saved one
    else if (ownMove(r) || side.t && learnt.get(sameKey(r))?.kind === 'transfer' || side.t && isOwn(r.text, words)) become(side, r);
  }
  for (const t of add) delete t.mate;
  return { add, match, mend, already, other };
}
