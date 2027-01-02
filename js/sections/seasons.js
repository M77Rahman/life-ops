import { html, useState, useEffect, useAction, useDraft, useWrites, useAutosave, SaveState, Card, Button, LinkRow, Field, Area, Chips, Sheet, Note, ErrorNote, Tick, Remove } from '../ui/kit.js';
import { Arabic, Sources, ListEditor, useList } from '../ui/text.js';
import { db } from '../core/db.js';
import { addDays, isDay, formatDay } from '../core/dates.js';
import { UserError, uid, plural } from '../core/util.js';
import { current, phase, fastDay, taraweehNight, khatmGoal, RITUALS, DUAS, RETURN_PLAN, RETURN_DAYS, returnProgress, fastsOwed } from '../logic/dhikr.js';
import { setFast, FastReason, tickItem } from './dhikr.js';

const dm = { day: 'numeric', month: 'short' }, short = { weekday: 'short', day: 'numeric', month: 'short' };
const NAMES = { ramadan: 'Ramadan', umrah: 'Umrah' };
const range = s => `${formatDay(s.start, dm)} to ${formatDay(s.end, { ...dm, year: 'numeric' })}${s.expected ? ', expected' : ''}`;
export function seasonDetail(s, day) {
  if (!s) return 'Add the dates';
  const p = phase(s, day);
  return p.at === 'before' ? `${plural(p.days, 'day')} to go${s.expected ? ', expected' : ''}` : p.at === 'during' ? `Day ${p.day} of ${p.length}` : p.at === 'return' ? `Return plan, day ${p.day} of ${RETURN_DAYS}` : `Ended ${formatDay(s.end, { ...dm, year: 'numeric' })}`;
}

// ---- one day of Ramadan: fast, taraweeh, sadaqah ----
export function RamadanDay({ s, d, day }) {
  const { go, error } = useWrites(), p = phase(s, day), night = taraweehNight(s, day), n = d?.extra.get('taraweeh') ?? 0, fast = d?.fast;
  const set = v => go(tickItem(day, 'taraweeh', v)), by = n => go(tickItem(day, 'taraweeh', was => Math.max(0, was + n))); // from what’s saved, so quick taps all count
  return html`<${Card}><div class="between"><h2>${p.at === 'during' ? `Ramadan, day ${p.day}` : 'Ramadan starts tomorrow'}</h2><small>${p.at === 'during' ? `of ${p.length}` : s.expected ? 'expected' : ''}</small></div>
    ${fastDay(s, day) && html`<${Chips} label="Fast" value=${fast?.status} options=${[['fasted', 'Fasted'], ['missed', 'Missed']]} onChange=${v => go(setFast(day, { status: v, kind: 'ramadan', for: null }))} />
      ${fast?.status === 'missed' && html`<${FastReason} fast=${fast} go=${go} /><p class="muted">It’s on your list to make up.</p>`}
      ${fast && html`<${Remove} key=${day} kind="small" sure="Tap again to clear it" run=${() => db.delete('fasts', day)}>Clear fast</${Remove}>`}`}
    ${night && html`<div class="target"><div class="tick-text"><span>Taraweeh</span><small class=${n ? 'good-text' : ''}>${n ? `${n} rak’ahs` : p.at === 'before' ? 'The first is tonight' : 'Not logged'}</small></div>
        <button type="button" class="round" aria-label="2 rak’ahs less" disabled=${!n} onClick=${() => by(-2)}>−</button><button type="button" class="round" aria-label="2 rak’ahs more" onClick=${() => by(2)}>+</button></div>
      <div class="chips" role="group" aria-label="Taraweeh">${[8, 20].map(x => html`<button type="button" key=${x} aria-pressed=${n === x ? 'true' : 'false'} onClick=${() => set(n === x ? 0 : x)}>${x} rak’ahs</button>`)}</div>`}
    <${Tick} label="Sadaqah" on=${d?.extra.has('sadaqah')} onChange=${on => go(tickItem(day, 'sadaqah', on ? 1 : 0))} /><${ErrorNote} error=${error} /></${Card}>`;
}

const Missing = ({ kind, onAdd }) => html`<${Card}><p class="muted">${kind === 'ramadan' ? 'Add this year’s dates. They can move by a day with the moon, and you can edit them any time.' : 'Add your travel dates for a countdown, your du’a list, and light revision while you’re away.'}</p><${Button} kind="main" icon="plus" onClick=${onAdd}>Add dates</${Button}></${Card}>`;

export function Ramadan({ all, today, sub }) {
  const s = current(all.seasons, 'ramadan', today), [edit, setEdit] = useState(undefined), day = isDay(sub) && sub < today ? sub : today;
  if (!s) return html`<${Missing} kind="ramadan" onAdd=${() => setEdit(null)} />${edit === null && html`<${SeasonSheet} kind="ramadan" seasons=${all.seasons} onClose=${() => setEdit(undefined)} />`}`;
  const p = phase(s, today), at = all.days, goal = khatmGoal(s, d => at.get(d)?.pages ?? 0, today), owed = fastsOwed(all.fasts).length;
  const days = Array.from({ length: p.length }, (_, i) => addDays(s.start, i)), count = f => days.filter(d => f(at.get(d))).length;
  const nights = Array.from({ length: p.length }, (_, i) => addDays(s.start, i - 1)), prayed = nights.filter(d => at.get(d)?.extra.get('taraweeh')).length;
  return html`<section class="now"><div><small>${p.at === 'before' ? 'Ramadan begins in' : p.at === 'during' ? 'Ramadan' : 'Ramadan ended'}</small><b>${p.at === 'before' ? plural(p.days, 'day') : p.at === 'during' ? `Day ${p.day} of ${p.length}` : formatDay(s.end, dm)}</b></div><div><small>Dates</small><b class="plain">${range(s)}</b></div></section>
    ${day !== today && html`<p class="muted">${formatDay(day)}</p>`}
    ${(fastDay(s, day) || taraweehNight(s, day)) && html`<${RamadanDay} key=${day} s=${s} d=${at.get(day)} day=${day} />`}
    ${p.at !== 'before' && html`<${Card}><h2>So far</h2><p>${count(d => d?.fast?.status === 'fasted')} fasted, ${count(d => d?.fast?.status === 'missed')} missed. ${plural(prayed, 'night')} of taraweeh. Sadaqah on ${plural(count(d => d?.extra.has('sadaqah')), 'day')}.</p>
      <div class="pages">${days.map((d, i) => { const f = at.get(d)?.fast?.status, text = f === 'fasted' ? 'fasted' : f === 'missed' ? 'missed' : d <= today ? 'not logged' : 'to come'; return d <= today ? html`<a key=${d} href=${d === today ? '#/deen/ramadan' : `#/deen/ramadan/${d}`} class=${f === 'fasted' ? 'strong' : f === 'missed' ? 'weak' : 'new'} aria-label=${`${formatDay(d, short)}, ${text}`}>${i + 1}</a>` : html`<span key=${d} class="later">${i + 1}</span>`; })}</div>
      ${owed > 0 && html`<a class="link" href="#/deen/fasting">${plural(owed, 'fast')} to make up</a>`}</${Card}>`}
    <${Card}><h2>Khatm goal</h2>${goal ? html`<p>${plural(s.khatms, 'khatm')}: ${goal.read.toLocaleString('en-GB')} of ${goal.total.toLocaleString('en-GB')} pages</p><div class="bar"><div style=${{ width: `${Math.min(100, goal.read / goal.total * 100)}%` }}></div></div>
        <p class="muted">${!goal.left ? 'Done.' : p.at === 'after' ? `${plural(goal.left, 'page')} short.` : `${plural(goal.perDay, 'page')} a day to finish. Pages you log under Quran count.`}</p>` : html`<p class="muted">Set how many khatms you’re aiming for and the app works out pages a day.</p>`}
      <${Button} onClick=${() => setEdit(s)}>Edit dates and goal</${Button}></${Card}>
    ${p.at === 'after' && html`<${Button} icon="plus" onClick=${() => setEdit(null)}>Add the next Ramadan</${Button}>`}
    ${edit !== undefined && html`<${SeasonSheet} key=${edit?.id ?? 'new'} kind="ramadan" season=${edit} seasons=${all.seasons} pages=${all.khatms.at(-1)?.totalPages} onClose=${() => setEdit(undefined)} />`}`;
}

function SeasonSheet({ kind, season, seasons, pages, onClose }) {
  const draft = useDraft(season ? `season.${season.id}` : `season.new.${kind}`, { id: season?.id ?? uid(), start: season?.start ?? '', end: season?.end ?? '', expected: season?.expected ?? kind === 'ramadan', khatms: season?.khatms ? String(season.khatms) : '', pages: String(season?.mushafPages ?? pages ?? '') });
  const f = draft.form, close = async () => { await draft.clear(); onClose(); }, [sure, setSure] = useState(false);
  const number = (v, max, what) => { if (!v.trim()) return null; const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > max) throw new UserError(`Type ${what} as a whole number.`); return n; };
  const save = useAction(async () => {
    if (!isDay(f.start) || !isDay(f.end)) throw new UserError('Choose the first and last day.');
    if (f.end < f.start) throw new UserError('The last day is before the first day.');
    if (addDays(f.start, kind === 'ramadan' ? 29 : 365) < f.end) throw new UserError(kind === 'ramadan' ? 'Ramadan is 29 or 30 days. Check the dates.' : 'That’s more than a year. Check the dates.');
    if (seasons.some(s => s.kind === kind && s.id !== f.id && s.start <= f.end && s.end >= f.start)) throw new UserError('You already have one on those dates. Edit that one.');
    const khatms = number(f.khatms, 60, 'your khatm goal'), mushafPages = number(f.pages, 2000, 'the pages in your mushaf');
    if (khatms && !mushafPages) throw new UserError('Type how many pages your mushaf has, to work out pages a day.');
    await db.update('seasons', f.id, old => ({ ...old, kind, start: f.start, end: f.end, expected: !!f.expected, ...(kind === 'ramadan' && { khatms, mushafPages }) })); await close();
  });
  const del = useAction(async () => { if (!sure) { setSure(true); return; } await db.delete('seasons', season.id); await close(); });
  if (!f) return null;
  const on = k => e => draft.set({ [k]: e.target.value });
  return html`<${Sheet} title=${season ? `Edit ${NAMES[kind]}` : `Add ${NAMES[kind]}`} draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label=${kind === 'ramadan' ? 'First fast' : 'Leave'} type="date" value=${f.start} onInput=${on('start')} /><${Field} label=${kind === 'ramadan' ? 'Last fast' : 'Return'} type="date" value=${f.end} onInput=${on('end')} />
    <${Chips} label="Are the dates certain?" value=${!!f.expected} options=${[[false, 'Certain'], [true, 'Expected']]} onChange=${v => draft.set({ expected: v })} />
    ${kind === 'ramadan' && html`<${Field} label="Khatm goal (optional)" hint="How many times through the Quran this Ramadan" inputmode="numeric" value=${f.khatms} onInput=${on('khatms')} /><${Field} label="Pages in your mushaf" hint="The number on its last page" inputmode="numeric" value=${f.pages} onInput=${on('pages')} />`}
    <${ErrorNote} error=${save.error ?? del.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>
    ${season && html`<${Button} kind="danger" busy=${del.busy} onClick=${del.run}>${sure ? 'Tap again to delete' : 'Delete'}</${Button}><p class="muted">Fasts and prayers you’ve logged are kept.</p>`}</form></${Sheet}>`;
}

// ---- Umrah ----
export const UMRAH = { duas: 'Du’a list', rituals: 'Rituals', return: '40-day return plan' };
export function Umrah({ all, today, sub }) {
  const s = current(all.seasons, 'umrah', today), [edit, setEdit] = useState(undefined);
  if (!s) return html`<${Missing} kind="umrah" onAdd=${() => setEdit(null)} />${edit === null && html`<${SeasonSheet} kind="umrah" seasons=${all.seasons} onClose=${() => setEdit(undefined)} />`}`;
  if (sub === 'duas') return html`<${Duas} s=${s} />`;
  if (sub === 'rituals') return html`<${Rituals} s=${s} />`;
  if (sub === 'return') return html`<${Return} s=${s} days=${all.days} today=${today} />`;
  const p = phase(s, today), n = Object.values(s.asked ?? {}).filter(Boolean).length, done = RITUALS.filter(r => (s.rituals?.[r.id] ?? 0) >= (r.n ?? 1)).length;
  return html`<section class="now"><div><small>${{ before: 'Umrah in', during: 'Umrah', return: 'Back home', after: 'Umrah ended' }[p.at]}</small><b>${p.at === 'before' ? plural(p.days, 'day') : p.at === 'after' ? formatDay(s.end, dm) : `Day ${p.day} of ${p.at === 'during' ? p.length : RETURN_DAYS}`}</b></div><div><small>Dates</small><b class="plain">${range(s)}</b></div></section>
    ${p.at === 'return' && html`<${ReturnToday} day=${today} d=${all.days.get(today)} />`}
    <${Card} class="rows"><${LinkRow} to="deen/umrah/duas" title=${UMRAH.duas} detail=${`With sources, plus your own${n ? `. ${n} ticked` : ''}`} /><${LinkRow} to="deen/umrah/rituals" title=${UMRAH.rituals} detail=${`${done} of ${RITUALS.length} done`} />
      <${LinkRow} to="deen/hifz" title="Light revision" detail=${p.at === 'during' ? 'On now: up to 5 pages, no new page' : 'Starts by itself on your travel dates'} /><${LinkRow} to="deen/umrah/return" title=${UMRAH.return} detail=${p.at === 'return' ? `Day ${p.day} of ${RETURN_DAYS}` : p.at === 'after' ? 'Finished' : 'Starts the day after you return'} /></${Card}>
    <p class="muted">Prayer times in the app stay London’s while you’re away. Follow the adhan there, and log each salah as usual.</p>
    <${NoteToMe} s=${s} />
    <${Button} onClick=${() => setEdit(s)}>Edit dates</${Button}>${p.at === 'after' && html`<${Button} icon="plus" onClick=${() => setEdit(null)}>Plan another Umrah</${Button}>`}
    ${edit !== undefined && html`<${SeasonSheet} key=${edit?.id ?? 'new'} kind="umrah" season=${edit} seasons=${all.seasons} onClose=${() => setEdit(undefined)} />`}`;
}

// Saved as you type, on its own record so ticks can't overwrite it.
function NoteToMe({ s }) {
  const id = `umrahNote|${s.id}`, [note, setNote] = useState(), auto = useAutosave(r => db.putNow('settings', r));
  useEffect(() => { let live = true; db.get('settings', id).then(r => live && setNote(r ?? { id, value: '' })); return () => { live = false; }; }, [id]);
  if (!note) return null;
  return html`<${Card}><div class="between"><h2>Note to myself</h2><${SaveState} state=${auto.state} /></div>
    <${Area} label="What I want to remember, before, during and after" rows=${4} value=${note.value} onValue=${v => { const n = { ...note, value: v }; setNote(n); auto.change(n); }} /></${Card}>`;
}

const mark = (s, key, id, v) => db.update('seasons', s.id, old => old && { ...old, [key]: { ...old[key], [id]: v } });
function Duas({ s }) {
  const mine = useList('duas', []), { go, error } = useWrites(), asked = id => !!s.asked?.[id];
  if (!mine) return null;
  return html`<${ErrorNote} error=${error} />${DUAS.map(d => html`<${Card} key=${d.id}><h2>${d.when}</h2><${Arabic} id=${d.text} also=${d.from} label="Practice" /></${Card}>`)}
    <h2>My du’as</h2>${mine.length > 0 && html`<${Card}><div>${mine.map(d => html`<${Tick} key=${d.id} label=${d.text} on=${asked(d.id)} onChange=${on => go(mark(s, 'asked', d.id, on))} />`)}</div></${Card}>`}
    <details class="card"><summary>Add or edit my du’as</summary><div class="stack"><${ListEditor} id="duas" start=${[]} label="New du’a" hint="In your own words, or names to pray for" empty="None yet." /></div></details>`;
}

function Rituals({ s }) {
  const { go, error } = useWrites(), [sure, setSure] = useState(false), v = id => s.rituals?.[id] ?? 0;
  // Counted inside the save, so two quick taps make two.
  const add = (r, by) => go(db.update('seasons', s.id, old => old && { ...old, rituals: { ...old.rituals, [r.id]: Math.min(r.n, Math.max(0, (old.rituals?.[r.id] ?? 0) + by)) } }));
  return html`<${ErrorNote} error=${error} /><${Card}><div>${RITUALS.map(r => html`<div class="ritual" key=${r.id}>${r.n ? html`<div class="target"><div class="tick-text"><span class=${v(r.id) >= r.n ? 'done' : ''}>${r.text}</span><small class=${v(r.id) >= r.n ? 'good-text' : ''}>${v(r.id)} of ${r.n} ${r.unit}</small></div>
        <button type="button" class="round" aria-label=${`${r.text}: one less`} disabled=${!v(r.id)} onClick=${() => add(r, -1)}>−</button><button type="button" class="round main" aria-label=${`${r.text}: one more`} disabled=${v(r.id) >= r.n} onClick=${() => add(r, 1)}>+</button></div>`
      : html`<${Tick} label=${r.text} on=${v(r.id) > 0} onChange=${on => go(mark(s, 'rituals', r.id, on ? 1 : 0))} />`}<${Sources} refs=${r.from} /></div>`)}</div></${Card}>
    <p class="muted">A reminder of the order only. Ask a scholar about rulings for your madhhab.</p>
    <${Button} onClick=${() => { if (!sure) { setSure(true); return; } setSure(false); go(db.update('seasons', s.id, old => old && { ...old, rituals: {} })); }}>${sure ? 'Tap again to clear the list' : 'Start another Umrah'}</${Button}>`;
}

export function ReturnToday({ day, d }) {
  const items = useList('returnPlan', RETURN_PLAN), { go, error } = useWrites();
  if (!items) return null;
  return html`<${Card}><div class="between"><h2>Return plan</h2><a class="link" href="#/deen/umrah/return">Edit</a></div><div>${items.map(i => html`<${Tick} key=${i.id} label=${i.text} on=${d?.back.has(i.id)} onChange=${on => go(tickItem(day, `return|${i.id}`, on ? 1 : 0))} />`)}</div><${ErrorNote} error=${error} /></${Card}>`;
}
function Return({ s, days, today }) {
  const items = useList('returnPlan', RETURN_PLAN), p = phase(s, today);
  if (!items) return null;
  const full = returnProgress(s, items, days, today), first = addDays(s.end, 1);
  return html`${p.at === 'return' || p.at === 'after' ? html`<${Card}><div class="between"><h2>${p.at === 'return' ? `Day ${p.day} of ${RETURN_DAYS}` : 'Finished'}</h2><small>${plural(full, 'full day')}</small></div><div class="bar"><div style=${{ width: `${full / RETURN_DAYS * 100}%` }}></div></div>
      <div class="pages">${Array.from({ length: RETURN_DAYS }, (_, i) => { const d = addDays(first, i), ok = items.length > 0 && items.every(x => days.get(d)?.back.has(x.id)), some = days.get(d)?.back.size > 0; return html`<span key=${d} class=${ok ? 'strong' : some ? 'known' : 'new'} aria-label=${`Day ${i + 1}, ${ok ? 'full' : some ? 'part done' : 'nothing ticked'}`}>${i + 1}</span>`; })}</div></${Card}>`
      : html`<p class="muted">Choose what you want to keep up for ${RETURN_DAYS} days after you’re home. It starts on ${formatDay(first, { ...dm, year: 'numeric' })}.</p>`}
    ${p.at === 'return' && html`<${ReturnToday} day=${today} d=${days.get(today)} />`}
    <h2>What to keep up</h2><${ListEditor} id="returnPlan" start=${RETURN_PLAN} label="Add something to keep up" empty="Nothing yet. Add the habits you want to bring home." />`;
}
