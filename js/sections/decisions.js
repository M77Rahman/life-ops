import { html, useState, useLive, useAction, useDraft, Page, Card, Button, Field, Area, Chips, Sheet, Note, ErrorNote, Icon, Remove } from '../ui/kit.js';
import { Locked } from '../ui/locked.js';
import { db, req } from '../core/db.js';
import { isDay, formatDay } from '../core/dates.js';
import { UserError, uid, plural } from '../core/util.js';
import { dayName } from '../logic/tasks.js';
import { FOLLOW_UP, OUTCOMES, ENOUGH, followUpOn, toFollowUp, judged } from '../logic/mind.js';

const plain = { day: 'numeric', month: 'short', year: 'numeric' }, day = d => formatDay(d, { weekday: 'short', ...plain }), lines = l => l.filter(Boolean).join('\n');
// Saves a record together with its note in the journal. No text means no note. `keep` leaves a note you
// already have on the day it was written.
export const saveNoted = (store, id, fn, note) => db.tx([store, 'notes'], 'readwrite', async t => {
  await db.change(t, store, id, fn);
  if (note.text) await db.change(t, 'notes', note.id, old => ({ ...old, date: note.keep && old?.date || note.date, section: note.section, text: note.text })); else await req(t.objectStore('notes').delete(note.id));
});
export const deleteNoted = (store, id, notes) => db.tx([store, 'notes'], 'readwrite', async t => { await req(t.objectStore(store).delete(id)); for (const n of notes) await req(t.objectStore('notes').delete(n)); });

const useDecisions = () => useLive(() => db.all('decisions'), ['decisions']);
const tone = { right: 'strong', partly: 'okay', wrong: 'weak' }, short = { right: 'As expected', partly: 'Partly', wrong: 'Not as expected' };

export function Decisions({ today }) {
  const all = useDecisions(), [add, setAdd] = useState(false), [many, setMany] = useState(30);
  if (!all) return null;
  const due = toFollowUp(all, today), wait = all.filter(d => !d.result && !due.includes(d)).sort((a, b) => a.date.localeCompare(b.date)), done = all.filter(d => d.result).sort((a, b) => b.result.date.localeCompare(a.result.date) || b.date.localeCompare(a.date)), j = judged(all);
  const rows = (title, list, detail) => list.length > 0 && html`<${Card} class="rows"><h2 class="row-title">${title}</h2>${list.map(d => html`<a class="row" key=${d.id} href=${`#/mind/decision/${d.id}`}><span class="row-text"><b>${d.title}</b><small>${detail(d)}</small></span>${d.result ? html`<span class=${`badge ${tone[d.result.outcome]}`}>${short[d.result.outcome]}</span>` : html`<span class="value">${d.confidence}%</span>`}<${Icon} name="chevron" /></a>`)}</${Card}>`;
  return html`<${Button} kind="main" icon="plus" onClick=${() => setAdd(true)}>Add a decision</${Button}>
    ${!all.length && html`<p class="muted">Write down a choice, what you expect and how sure you are. ${FOLLOW_UP} days later the app asks how it went.</p>`}
    ${rows('Time to follow up', due, d => html`<span class="warn-text">Decided ${day(d.date)}</span>`)}${rows('Waiting', wait, d => `Follow up on ${day(followUpOn(d))}`)}${rows('Followed up', done.slice(0, many), d => `${d.confidence}% sure, ${formatDay(d.date, plain)}`)}
    ${done.length > many && html`<${Button} onClick=${() => setMany(many + 30)}>Show more</${Button}>`}
    ${j.n > 0 && html`<${Card}><h2>How good is your judgement?</h2>${j.n < ENOUGH ? html`<p class="muted">Follow up ${plural(ENOUGH - j.n, 'more decision', 'more decisions')} to see how sure you were against how it went.</p>` : html`<p>You were ${j.sure}% sure on average. ${j.right} of ${j.n} went as you expected${j.partly ? `, and ${j.partly} partly did` : ''}.</p><p class="muted">If you’re often sure and often wrong, slow down on the next one.</p>`}</${Card}>`}
    ${add && html`<${DecisionSheet} today=${today} onClose=${() => setAdd(false)} />`}`;
}

const noteOf = (id, d) => ({ id: `decision|${id}`, date: d.date, section: 'Decision', text: lines([d.title, d.why && `Why: ${d.why}`, `Expect: ${d.expect}`, `${d.confidence}% sure`]) });
function DecisionSheet({ decision: d, today, onClose }) {
  const draft = useDraft(d ? `decision.${d.id}` : 'decision.new', d ? { id: d.id, date: d.date, title: d.title, why: d.why, expect: d.expect, confidence: String(d.confidence) } : { id: uid(), date: today, title: '', why: '', expect: '', confidence: '' });
  const f = draft.form, close = async () => { await draft.clear(); onClose(); }, [sure, setSure] = useState(false);
  const save = useAction(async () => {
    const r = { date: f.date, title: f.title.trim(), why: f.why.trim(), expect: f.expect.trim(), confidence: f.confidence.trim() === '' ? NaN : Number(f.confidence) };
    if (!r.title) throw new UserError('Write what you decided.');
    if (!r.expect) throw new UserError('Write what you expect to happen. It’s what you check in 30 days.');
    if (!(Number.isInteger(r.confidence) && r.confidence >= 0 && r.confidence <= 100)) throw new UserError('How sure are you? Use a whole number from 0 to 100.');
    if (!isDay(r.date) || r.date > today) throw new UserError('Choose today or an earlier day.');
    await saveNoted('decisions', f.id, old => ({ result: null, ...old, ...r }), noteOf(f.id, r)); await close();
  });
  const del = useAction(async () => { if (!sure) { setSure(true); return; } await deleteNoted('decisions', d.id, [`decision|${d.id}`, `followup|${d.id}`]); await draft.clear(); location.hash = '#/mind/decisions'; });
  if (!f) return null;
  return html`<${Sheet} title=${d ? 'Edit decision' : 'New decision'} draft=${draft} onClose=${onClose}><form class="stack" novalidate onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="What did you decide?" maxlength="300" value=${f.title} onInput=${e => draft.set({ title: e.target.value })} />
    <${Area} label="Why (optional)" hint="What you know now, and what else you could have done." value=${f.why} onValue=${v => draft.set({ why: v })} />
    <${Area} label="What do you expect to happen?" value=${f.expect} onValue=${v => draft.set({ expect: v })} />
    <div class="stack"><${Field} label="How sure are you? (%)" inputmode="numeric" value=${f.confidence} onInput=${e => draft.set({ confidence: e.target.value })} /><div class="chips" role="group" aria-label="Quick picks">${[50, 60, 70, 80, 90].map(n => html`<button type="button" key=${n} aria-pressed=${f.confidence === String(n) ? 'true' : 'false'} onClick=${() => draft.set({ confidence: String(n) })}>${n}%</button>`)}</div></div>
    <${Field} label="Day" type="date" max=${today} value=${f.date} onInput=${e => draft.set({ date: e.target.value })} />
    <${ErrorNote} error=${save.error ?? del.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>
    ${d && html`<${Button} kind="danger" busy=${del.busy} onClick=${del.run}>${sure ? 'Tap again to delete' : 'Delete'}</${Button}>`}</form></${Sheet}>`;
}

export function Decision({ id, today }) {
  const all = useDecisions(), [open, setOpen] = useState(null), d = all?.find(x => x.id === id), due = d && !d.result && followUpOn(d) <= today;
  // The title is private too, so the heading only shows it once it's unlocked.
  return html`<${Page} title="Decision" back=${{ to: 'mind/decisions', label: 'Decisions' }}><${Locked} what="your decisions">${all && (!d ? html`<p class="muted">That decision isn’t here any more.</p>` : html`
    <${Card}><h2>${d.title}</h2><p class="muted">${day(d.date)}</p><dl class="laws">${[['Why', d.why], ['What I expected', d.expect], ['How sure I was', `${d.confidence}%`]].filter(([, v]) => v).map(([t, v]) => html`<div key=${t}><dt>${t}</dt><dd class="pre">${v}</dd></div>`)}</dl></${Card}>
    ${d.result ? html`<${Card}><div class="between"><h2>How it went</h2><span class=${`badge ${tone[d.result.outcome]}`}>${short[d.result.outcome]}</span></div><p class="muted">${dayName(d.result.date, today)}</p><dl class="laws">${[['What happened', d.result.happened], ['What I learnt', d.result.learnt]].filter(([, v]) => v).map(([t, v]) => html`<div key=${t}><dt>${t}</dt><dd class="pre">${v}</dd></div>`)}</dl><${Button} onClick=${() => setOpen('follow')}>Change this</${Button}></${Card}>`
      : due ? html`<${Note} tone="warn" title="Time to follow up" actions=${html`<${Button} kind="small main" onClick=${() => setOpen('follow')}>How did it go?</${Button}>`}>It’s been ${FOLLOW_UP} days or more.</${Note}>` : html`<${Card}><p>Follow up on ${day(followUpOn(d))}.</p><${Button} onClick=${() => setOpen('follow')}>Follow up early</${Button}></${Card}>`}
    <${Button} onClick=${() => setOpen('edit')}>Edit the decision</${Button}>
    ${open === 'edit' && html`<${DecisionSheet} decision=${d} today=${today} onClose=${() => setOpen(null)} />`}${open === 'follow' && html`<${FollowSheet} d=${d} today=${today} onClose=${() => setOpen(null)} />`}`)}</${Locked}></${Page}>`;
}
function FollowSheet({ d, today, onClose }) {
  const draft = useDraft(`followup.${d.id}`, { outcome: d.result?.outcome ?? null, happened: d.result?.happened ?? '', learnt: d.result?.learnt ?? '' }), f = draft.form, close = async () => { await draft.clear(); onClose(); };
  const save = useAction(async () => {
    if (!f.outcome) throw new UserError('Choose how it went.');
    const result = { date: d.result?.date ?? today, outcome: f.outcome, happened: f.happened.trim(), learnt: f.learnt.trim() };
    await saveNoted('decisions', d.id, old => old && { ...old, result }, { id: `followup|${d.id}`, date: result.date, section: 'Decision follow-up', text: lines([d.title, OUTCOMES.find(([k]) => k === f.outcome)[1], result.happened, result.learnt && `Learnt: ${result.learnt}`]) }); await close();
  });
  const undo = async () => { await saveNoted('decisions', d.id, old => old && { ...old, result: null }, { id: `followup|${d.id}`, text: '' }); await close(); };
  if (!f) return null;
  return html`<${Sheet} title="How did it go?" draft=${draft} onClose=${onClose}><form class="stack" novalidate onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <div class="tip"><small>On ${day(d.date)} you were ${d.confidence}% sure of this</small><p class="pre">${d.expect}</p></div>
    <${Chips} label="Was that right?" value=${f.outcome} options=${OUTCOMES} onChange=${v => draft.set({ outcome: v })} />
    <${Area} label="What happened (optional)" value=${f.happened} onValue=${v => draft.set({ happened: v })} /><${Area} label="What I learnt (optional)" value=${f.learnt} onValue=${v => draft.set({ learnt: v })} />
    <${ErrorNote} error=${save.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>
    ${d.result && !draft.dirty && html`<${Remove} sure="Tap again. What you wrote is deleted" run=${undo}>Undo the follow-up</${Remove}>`}</form></${Sheet}>`;
}

// ---- setbacks ----
export function Setbacks({ today }) {
  const all = useLive(() => db.all('setbacks'), ['setbacks']), [edit, setEdit] = useState(undefined), [many, setMany] = useState(30);
  if (!all) return null;
  const list = [...all].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  return html`<${Button} kind="main" icon="plus" onClick=${() => setEdit(null)}>Log a setback</${Button}>
    ${list.length ? html`<${Card} class="rows">${list.slice(0, many).map(s => html`<button type="button" class="row" key=${s.id} onClick=${() => setEdit(s)}><span class="row-text"><b>${s.what}</b><small>${dayName(s.date, today)}${s.next ? `. Next time: ${s.next}` : ''}</small></span><${Icon} name="chevron" /></button>`)}</${Card}>` : html`<p class="muted">Something didn’t go to plan? Log what happened and what you’ll do next time.</p>`}
    ${list.length > many && html`<${Button} onClick=${() => setMany(many + 30)}>Show more</${Button}>`}
    ${edit !== undefined && html`<${SetbackSheet} key=${edit?.id ?? 'new'} s=${edit} today=${today} onClose=${() => setEdit(undefined)} />`}`;
}
function SetbackSheet({ s, today, onClose }) {
  const draft = useDraft(s ? `setback.${s.id}` : 'setback.new', s ? { id: s.id, date: s.date, what: s.what, learnt: s.learnt, next: s.next } : { id: uid(), date: today, what: '', learnt: '', next: '' });
  const f = draft.form, close = async () => { await draft.clear(); onClose(); }, [sure, setSure] = useState(false);
  const save = useAction(async () => {
    const r = { date: f.date, what: f.what.trim(), learnt: f.learnt.trim(), next: f.next.trim() };
    if (!r.what) throw new UserError('Write what happened.');
    if (!isDay(r.date) || r.date > today) throw new UserError('Choose today or an earlier day.');
    await saveNoted('setbacks', f.id, old => ({ ...old, ...r }), { id: `setback|${f.id}`, date: r.date, section: 'Setback', text: lines([r.what, r.learnt && `Learnt: ${r.learnt}`, r.next && `Next time: ${r.next}`]) }); await close();
  });
  const del = useAction(async () => { if (!sure) { setSure(true); return; } await deleteNoted('setbacks', s.id, [`setback|${s.id}`]); await close(); });
  if (!f) return null;
  return html`<${Sheet} title=${s ? 'Edit setback' : 'Log a setback'} draft=${draft} onClose=${onClose}><form class="stack" novalidate onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Area} label="What happened?" value=${f.what} onValue=${v => draft.set({ what: v })} /><${Area} label="What did it teach you? (optional)" value=${f.learnt} onValue=${v => draft.set({ learnt: v })} /><${Area} label="What will you do next time? (optional)" value=${f.next} onValue=${v => draft.set({ next: v })} />
    <${Field} label="Day" type="date" max=${today} value=${f.date} onInput=${e => draft.set({ date: e.target.value })} />
    <${ErrorNote} error=${save.error ?? del.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>
    ${s && html`<${Button} kind="danger" busy=${del.busy} onClick=${del.run}>${sure ? 'Tap again to delete' : 'Delete'}</${Button}>`}<p class="muted">It also shows in your journal on that day.</p></form></${Sheet}>`;
}
