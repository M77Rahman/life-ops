import { html, useState, useLive, useAction, useDraft, useTyping, Card, Button, Field, Area, Sheet, ErrorNote, Icon } from '../ui/kit.js';
import { useNow } from '../ui/day.js';
import { db, req } from '../core/db.js';
import { isDay, localTime } from '../core/dates.js';
import { lifeDay } from '../core/prayer.js';
import { UserError, uid } from '../core/util.js';
import { dayName } from '../logic/tasks.js';
import { clock, hm } from '../logic/habits.js';
import { LEARNING, DEEP, DEEP_WEEK, DEEP_MS, learning, startDeep, deepGone, deepLeft, deepMinutes, pauseDeep, runningDeep, deepWeek } from '../logic/mind.js';
import { useAwake } from './gym.js';

export const useSessions = () => useLive(() => db.all('focusSessions'), ['focusSessions']);
const newest = (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt), AIM = DEEP_WEEK.join(' to ');

// ---- deep work ----
export function DeepCard({ sessions, today }) {
  const run = runningDeep(sessions), w = deepWeek(sessions, today), now = useNow(run?.runFrom ? 1000 : 15000);
  return html`<${Card}><div class="between"><h2>Deep work</h2><small>${w.full} of ${AIM} this week</small></div><div class="bar"><div style=${{ width: `${Math.min(1, w.full / DEEP_WEEK[0]) * 100}%` }}></div></div>
    <a class="btn" href="#/mind/deep">${run ? runningText(run, now) : 'Start 90 minutes'}</a></${Card}>`;
}
export const runningText = (run, now) => { const left = deepLeft(run, now); return left ? `${run.runFrom ? 'Back to your session' : 'Paused'}, ${clock(left)} left` : 'Save your 90 minutes'; };

export function Deep({ today }) {
  const sessions = useSessions(), [edit, setEdit] = useState(undefined), [many, setMany] = useState(20);
  if (!sessions) return null;
  const run = runningDeep(sessions), w = deepWeek(sessions, today), list = sessions.filter(s => s.kind === 'deep' && s.minutes != null).sort(newest);
  return html`${run ? html`<${Running} key=${run.id} s=${run} />` : html`<${StartDeep} />`}
    <${Card}><div class="week three">${[['This week', w.full], ['Aim', AIM], ['Time', `${Math.floor(w.minutes / 60)}h ${w.minutes % 60}m`]].map(([t, n]) => html`<div key=${t}><b>${n}</b><small>${t}</small></div>`)}</div><p class="muted">A session counts at ${DEEP} minutes. Shorter ones add to your time.</p></${Card}>
    <${Button} onClick=${() => setEdit(null)}>Log one I did</${Button}>
    <${Rows} list=${list} many=${many} today=${today} onOpen=${setEdit} onMore=${() => setMany(many + 20)} />
    ${edit !== undefined && html`<${SessionSheet} key=${edit?.id ?? 'new'} kind="deep" s=${edit} start=${DEEP} today=${today} onClose=${() => setEdit(undefined)} />`}`;
}
function StartDeep() {
  const draft = useDraft('deep.what', { what: '' });
  const start = useAction(async () => {
    const now = new Date(), what = draft.form.what.trim(), id = uid();
    await db.tx('focusSessions', 'readwrite', async t => { if (!runningDeep(await req(t.objectStore('focusSessions').getAll()))) await db.change(t, 'focusSessions', id, () => startDeep({ id, what, date: lifeDay(now), now })); });
    await draft.clear();
  });
  if (!draft.form) return null;
  return html`<form onSubmit=${e => { e.preventDefault(); start.run(); }}><${Card}><${Field} label="What will you work on?" hint="One thing. Put the phone out of reach once it starts." maxlength="200" value=${draft.form.what} onInput=${e => draft.set({ what: e.target.value })} />
    <${ErrorNote} error=${start.error} /><${Button} type="submit" kind="main" busy=${start.busy}>Start 90 minutes</${Button}></${Card}></form>`;
}
// Saved from the moment it starts, and timed by the clock, so closing the app changes nothing.
function Running({ s }) {
  const now = useNow(250), left = deepLeft(s, now), over = !left, [minutes, setMinutes] = useState(String(DEEP)), [sure, setSure] = useState(false);
  useAwake(!!s.runFrom && !over); useTyping(over && minutes !== String(DEEP));
  const write = fn => db.update('focusSessions', s.id, x => x && x.minutes == null ? fn(x, new Date()) : null);
  const pause = useAction(() => write(pauseDeep));
  const finish = useAction(() => {
    const n = over ? Number(minutes) : deepMinutes(s, new Date());
    if (over && !(Number.isInteger(n) && n >= 1 && n <= 720)) throw new UserError('Minutes should be a whole number, up to 720.');
    if (n < 1) throw new UserError('That’s under a minute so far. Delete it, or keep going.');
    return write((x, at) => ({ ...x, minutes: n, gone: deepGone(x, at), runFrom: null }));
  });
  const drop = useAction(async () => { if (!sure) { setSure(true); return; } await db.delete('focusSessions', s.id); });
  const end = html`<${ErrorNote} error=${pause.error ?? finish.error ?? drop.error} /><${Button} kind="danger" busy=${drop.busy} onClick=${drop.run}>${sure ? 'Tap again to delete' : 'Delete this session'}</${Button}>`;
  if (over) return html`<form onSubmit=${e => { e.preventDefault(); finish.run(); }}><${Card}><h2>90 minutes done</h2>${s.what && html`<p>${s.what}</p>`}
      <${Field} label="Minutes" hint="Change it if you carried on, or stopped before the end." inputmode="numeric" value=${minutes} onInput=${e => setMinutes(e.target.value)} />
      <${Button} type="submit" kind="main" busy=${finish.busy}>Save it</${Button}>${end}</${Card}></form>`;
  return html`<section class="timer" role="timer" aria-label=${`${clock(left)} left${s.runFrom ? '' : ', paused'}`}><strong>${s.what || 'Deep work'}</strong><b>${clock(left)}</b><span>${s.runFrom ? `Started at ${localTime(new Date(s.startedAt))}` : 'Paused'}</span><div class="bar"><div style=${{ width: `${(1 - left / DEEP_MS) * 100}%` }}></div></div></section>
    <div class="pair"><${Button} kind="main" busy=${pause.busy} onClick=${pause.run}>${s.runFrom ? 'Pause' : 'Carry on'}</${Button}><${Button} busy=${finish.busy} onClick=${finish.run}>Finish early</${Button}></div>
    <p class="muted">Lock the phone or close the app if you like: the time keeps counting. It can’t make a sound, so set a 90-minute timer in the Clock app too if you want one.</p>${end}`;
}

// ---- learning: 30 minutes a day ----
export function LearnCard({ sessions, today }) {
  const x = learning(sessions, today), [open, setOpen] = useState(false);
  return html`<${Card}><div class="between"><h2>Learning</h2><a class="link" href="#/mind/learning">See all</a></div><${LearnBar} x=${x} /><${Button} icon="plus" onClick=${() => setOpen(true)}>Log learning</${Button}>
    ${open && html`<${SessionSheet} kind="learning" start=${toGo(x)} today=${today} onClose=${() => setOpen(false)} />`}</${Card}>`;
}
const toGo = x => x.today && x.today < LEARNING ? LEARNING - x.today : LEARNING;
const LearnBar = ({ x }) => html`<p class=${x.today >= LEARNING ? 'good-text' : ''}>${x.today >= LEARNING ? `${x.today} min today. Done.` : `${x.today} of ${LEARNING} min today`}</p><div class="bar"><div style=${{ width: `${Math.min(1, x.today / LEARNING) * 100}%` }}></div></div>`;
export function Learning({ today }) {
  const sessions = useSessions(), [edit, setEdit] = useState(undefined), [many, setMany] = useState(20);
  if (!sessions) return null;
  const x = learning(sessions, today), list = sessions.filter(s => s.kind === 'learning').sort(newest);
  return html`<${Card}><${LearnBar} x=${x} /><div class="week two"><div><b>${x.days} of 7</b><small>Days at ${LEARNING} min this week</small></div><div><b>${x.minutes ? hm(x.minutes) : '0 min'}</b><small>This week</small></div></div>
      <${Button} kind="main" icon="plus" onClick=${() => setEdit(null)}>Log learning</${Button}></${Card}>
    <${Rows} list=${list} many=${many} today=${today} onOpen=${setEdit} onMore=${() => setMany(many + 20)} />
    ${edit !== undefined && html`<${SessionSheet} key=${edit?.id ?? 'new'} kind="learning" s=${edit} start=${toGo(x)} today=${today} onClose=${() => setEdit(undefined)} />`}`;
}

// ---- both ----
const Rows = ({ list, many, today, onOpen, onMore }) => html`${list.length > 0 && html`<${Card} class="rows">${list.slice(0, many).map(s => html`<button type="button" class="row" key=${s.id} onClick=${() => onOpen(s)}><span class="row-text"><b>${s.what || 'Deep work'}</b><small>${dayName(s.date, today)}${s.learnt ? `. ${s.learnt}` : ''}</small></span><span class=${`value ${s.kind === 'deep' && s.minutes >= DEEP ? 'good' : ''}`}>${hm(s.minutes)}</span><${Icon} name="chevron" /></button>`)}</${Card}>`}
  ${list.length > many && html`<${Button} onClick=${onMore}>Show more</${Button}>`}`;

function SessionSheet({ kind, s, start, today, onClose }) {
  const learn = kind === 'learning', books = useLive(async () => learn ? (await db.all('library')).filter(b => b.status === 'reading') : [], ['library']) ?? [];
  const draft = useDraft(s ? `session.${s.id}` : `${kind}.new`, s ? { id: s.id, date: s.date, what: s.what, minutes: String(s.minutes), learnt: s.learnt ?? '' } : { id: uid(), date: today, what: '', minutes: String(start), learnt: '' });
  const f = draft.form, close = async () => { await draft.clear(); onClose(); }, [sure, setSure] = useState(false), on = k => e => draft.set({ [k]: e.target.value });
  const save = useAction(async () => {
    const what = f.what.trim(), minutes = Number(f.minutes), learnt = f.learnt.trim();
    if (learn && !what) throw new UserError('Write what you learnt from: a book, a course, a talk.');
    if (!(Number.isInteger(minutes) && minutes >= 1 && minutes <= 720)) throw new UserError('Minutes should be a whole number, up to 720.');
    if (!isDay(f.date) || f.date > today) throw new UserError('Choose today or an earlier day.');
    await db.tx(['focusSessions', 'notes'], 'readwrite', async t => {
      await db.change(t, 'focusSessions', f.id, old => ({ ...old, kind, date: f.date, what, minutes, ...(learn && { learnt }) }));
      if (learnt) await db.change(t, 'notes', `learning|${f.id}`, old => ({ ...old, date: f.date, section: 'Learning', text: `${what}\nLearnt: ${learnt}` })); else await req(t.objectStore('notes').delete(`learning|${f.id}`));
    });
    await close();
  });
  const del = useAction(async () => { if (!sure) { setSure(true); return; } await db.tx(['focusSessions', 'notes'], 'readwrite', async t => { await req(t.objectStore('focusSessions').delete(s.id)); await req(t.objectStore('notes').delete(`learning|${s.id}`)); }); await close(); });
  if (!f) return null;
  return html`<${Sheet} title=${s ? learn ? 'Edit learning' : 'Edit deep work' : learn ? 'Log learning' : 'Log deep work'} draft=${draft} onClose=${onClose}><form class="stack" novalidate onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label=${learn ? 'What from?' : 'What did you work on?'} hint=${learn ? 'A book, course, talk or article' : undefined} maxlength="200" value=${f.what} onInput=${on('what')} />
    ${books.length > 0 && html`<div class="chips" role="group" aria-label="What you’re reading">${books.map(b => html`<button type="button" key=${b.id} aria-pressed=${f.what === b.title ? 'true' : 'false'} onClick=${() => draft.set({ what: f.what === b.title ? '' : b.title })}>${b.title}</button>`)}</div>`}
    <${Field} label="Minutes" inputmode="numeric" value=${f.minutes} onInput=${on('minutes')} />
    ${learn && html`<${Area} label="One thing I learnt (optional)" hint="Also shows in your journal." value=${f.learnt} onValue=${v => draft.set({ learnt: v })} />`}
    <${Field} label="Day" type="date" max=${today} value=${f.date} onInput=${on('date')} />
    <${ErrorNote} error=${save.error ?? del.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>
    ${s && html`<${Button} kind="danger" busy=${del.busy} onClick=${del.run}>${sure ? 'Tap again to delete' : 'Delete'}</${Button}>`}</form></${Sheet}>`;
}
