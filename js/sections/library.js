import { html, useState, useEffect, useLive, useAction, useAutosave, useDraft, SaveState, Page, Card, Button, Field, Area, Chips, Sheet, ErrorNote, Icon } from '../ui/kit.js';
import { db } from '../core/db.js';
import { isDay, formatDay } from '../core/dates.js';
import { UserError, uid } from '../core/util.js';
import { KINDS, SHELVES, quarter, booksIn, shelve } from '../logic/mind.js';

const day = d => formatDay(d, { day: 'numeric', month: 'short', year: 'numeric' });
export const useLibrary = () => useLive(() => db.all('library'), ['library']);

export function Library({ today }) {
  const all = useLibrary(), [add, setAdd] = useState(false), [many, setMany] = useState(30);
  if (!all) return null;
  const q = quarter(today), n = booksIn(all, q).length, on = s => all.filter(b => b.status === s).sort((a, b) => s === 'finished' ? b.finishedOn.localeCompare(a.finishedOn) : b.createdAt.localeCompare(a.createdAt));
  return html`<${Card}><div class="between"><h2>One book a quarter</h2><small class=${n ? 'good-text' : ''}>${n} of 1</small></div><div class="bar"><div style=${{ width: n ? '100%' : '0%' }}></div></div><p class="muted">${n ? `Done for ${q.name}.` : `Finish one book, ${q.name}.`}</p>
      <${Button} kind="main" icon="plus" onClick=${() => setAdd(true)}>Add to the library</${Button}></${Card}>
    ${!all.length && html`<p class="muted">Nothing here yet. Add what you’re reading, or what you want to read next.</p>`}
    ${SHELVES.map(([s, name]) => { const list = on(s), some = s === 'finished' ? list.slice(0, many) : list; return list.length > 0 && html`<${Card} class="rows" key=${s}><h2 class="row-title">${name}</h2>${some.map(b => html`<a class="row" key=${b.id} href=${`#/mind/book/${b.id}`}><span class="row-text"><b>${b.title}</b><small>${[b.author, b.kind !== 'book' && KINDS.find(([k]) => k === b.kind)[1], b.finishedOn && day(b.finishedOn), b.status === 'finished' && !b.applied?.trim() && 'What did you apply?'].filter(Boolean).join(', ') || 'Tap to add notes'}</small></span><${Icon} name="chevron" /></a>`)}</${Card}>`; })}
    ${on('finished').length > many && html`<${Button} onClick=${() => setMany(many + 30)}>Show more</${Button}>`}
    ${add && html`<${BookSheet} today=${today} onSave=${b => db.put('library', b)} onClose=${() => setAdd(false)} />`}`;
}

function BookSheet({ book, today, onSave, onDelete, onClose }) {
  const draft = useDraft(book ? `book.${book.id}` : 'book.new', book ? { title: book.title, author: book.author, kind: book.kind, startedOn: book.startedOn ?? '', finishedOn: book.finishedOn ?? '' } : { id: uid(), title: '', author: '', kind: 'book', status: 'reading' });
  const f = draft.form, close = async () => { await draft.clear(); onClose(); }, [sure, setSure] = useState(false), on = k => e => draft.set({ [k]: e.target.value });
  const save = useAction(async () => {
    const r = { title: f.title.trim(), author: f.author.trim(), kind: f.kind };
    if (!r.title) throw new UserError('Write the title.');
    if (book) {
      for (const k of ['startedOn', 'finishedOn']) if (f[k] && (!isDay(f[k]) || f[k] > today)) throw new UserError('Choose today or an earlier day.');
      if (book.status === 'finished' && !f.finishedOn) throw new UserError('Choose the day you finished it.');
      if (f.startedOn && f.finishedOn && f.startedOn > f.finishedOn) throw new UserError('The day you finished is before the day you started.');
      await onSave({ ...r, startedOn: f.startedOn || null, finishedOn: f.finishedOn || null });
    } else await onSave(shelve({ id: f.id, ...r, status: 'new', startedOn: null, finishedOn: null, notes: '', applied: '' }, f.status, today));
    await close();
  });
  const del = useAction(async () => { if (!sure) { setSure(true); return; } await draft.clear(); await onDelete(); });
  if (!f) return null;
  return html`<${Sheet} title=${book ? 'Edit details' : 'Add to the library'} draft=${draft} onClose=${onClose}><form class="stack" novalidate onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="Title" maxlength="300" value=${f.title} onInput=${on('title')} /><${Field} label="Author (optional)" maxlength="200" value=${f.author} onInput=${on('author')} />
    <${Chips} label="Kind" value=${f.kind} options=${KINDS} onChange=${v => draft.set({ kind: v })} />
    ${!book && html`<${Chips} label="Where is it?" value=${f.status} options=${SHELVES} onChange=${v => draft.set({ status: v })} />`}
    ${book && book.status !== 'want' && html`<${Field} label="Started" type="date" max=${today} value=${f.startedOn} onInput=${on('startedOn')} />`}
    ${book?.status === 'finished' && html`<${Field} label="Finished" type="date" max=${today} value=${f.finishedOn} onInput=${on('finishedOn')} />`}
    <${ErrorNote} error=${save.error ?? del.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>
    ${book && html`<${Button} kind="danger" busy=${del.busy} onClick=${del.run}>${sure ? 'Tap again to delete it and its notes' : 'Delete'}</${Button}>`}</form></${Sheet}>`;
}

// Notes save as you type. Everything about one book goes through the same copy on this
// screen, so a tap on a shelf can't undo words still being saved.
export function Book({ id, today }) {
  const [b, setB] = useState(), [edit, setEdit] = useState(false), auto = useAutosave(v => db.putNow('library', v)), back = { to: 'mind/library', label: 'Library' };
  useEffect(() => { let live = true; db.get('library', id).then(x => live && setB(x ?? null)); return () => { live = false; }; }, [id]);
  if (b === undefined) return html`<${Page} title="Library" back=${back} />`;
  if (!b) return html`<${Page} title="Library" back=${back}><p class="muted">That isn’t in your library any more.</p></${Page}>`;
  const set = fn => setB(x => { const n = fn(x); auto.change(n); return n; });
  const remove = async () => { auto.flush(); await db.delete('library', id); location.hash = '#/mind/library'; };
  const dates = [b.startedOn && `Started ${day(b.startedOn)}`, b.finishedOn && `Finished ${day(b.finishedOn)}`].filter(Boolean).join('. ');
  return html`<${Page} title=${b.title} back=${back}><div class="between"><p class="muted">${[b.author, dates].filter(Boolean).join('. ') || 'No details yet'}</p><${SaveState} state=${auto.state} /></div>
    <${Card}><${Chips} label="Where is it?" value=${b.status} options=${SHELVES} onChange=${v => set(x => shelve(x, v, today))} /></${Card}>
    <${Card}><${Area} label="Notes" rows=${4} value=${b.notes} onValue=${v => set(x => ({ ...x, notes: v }))} /><${Area} label="What I applied" hint="What you did differently because of it." rows=${3} value=${b.applied} onValue=${v => set(x => ({ ...x, applied: v }))} /></${Card}>
    <${Button} onClick=${() => setEdit(true)}>Edit details</${Button}>
    ${edit && html`<${BookSheet} book=${b} today=${today} onSave=${async p => { set(x => ({ ...x, ...p })); auto.flush(); }} onDelete=${remove} onClose=${() => setEdit(false)} />`}</${Page}>`;
}
