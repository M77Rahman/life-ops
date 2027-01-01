import { html, useState, useLive, useAction, useDraft, useRef, Page, Card, Button, LinkRow, Field, Area, Choice, Chips, Sheet, Note, ErrorNote, Tick, Icon } from '../ui/kit.js';
import { useDay, useNow } from '../ui/day.js';
import { db } from '../core/db.js';
import { backupDue, hasAnyData } from '../core/backup.js';
import { isInstalled } from '../core/storage.js';
import { addDays, isDay, isTime, formatDay } from '../core/dates.js';
import { UserError, uid } from '../core/util.js';
import { topThree, forDay, unfinished, fits, dayName } from '../logic/tasks.js';
import { timeline, nowNext, lasts, nextDates, countdown, PRAYERS, SALAH, EXTRA } from '../logic/day.js';
import { hasContent } from '../logic/journal.js';
import { TaskRow, TaskSheet, Unfinished, areasFrom } from './tasks-ui.js';

const back = day => ({ to: day ? `today/${day}` : 'today', label: day ? formatDay(day, { weekday: 'short', day: 'numeric', month: 'short' }) : 'Today' });

export function Today({ page, sub }) {
  const today = useDay();
  if (page === 'blocks') { const d = isDay(sub) ? sub : today; return html`<${Page} title="Time blocks" back=${back(d < today ? d : '')}><${Blocks} key=${d} day=${d} /></${Page}>`; }
  if (page === 'habits') return html`<${Page} title="Core habits" back=${back()}><${CoreHabits} /></${Page}>`;
  if (page === 'dates') return html`<${Page} title="Big dates" back=${back()}><${Dates} today=${today} /></${Page}>`;
  if (page === 'ideas') return html`<${Page} title="Extra time ideas" back=${back()}><${Ideas} /></${Page}>`;
  const past = isDay(page) && page < today;
  return html`<${Day} key=${past ? page : 'now'} day=${past ? page : today} today=${today} />`;
}

function Day({ day, today }) {
  const now = day === today;
  const tasks = useLive(() => db.all('tasks'), ['tasks']), targets = useLive(() => db.all('weeklyTargets'), ['weeklyTargets']);
  const plan = useLive(async () => await db.get('dayPlans', day) ?? null, ['dayPlans'], [day]);
  const due = useLive(async () => backupDue((await db.get('meta', 'lastBackup'))?.at, await hasAnyData()), null, [day]);
  const [open, setOpen] = useState(undefined);
  const areas = areasFrom(tasks ?? [], targets ?? []);
  return html`<${Page} title=${now ? 'Today' : formatDay(day)} back=${!now && back()}>
    <div class="between day-bar"><a class="btn small" aria-label="The day before" href=${`#/today/${addDays(day, -1)}`}><${Icon} name="back" /></a><span>${formatDay(day)}</span>
      ${now ? html`<span class="gap"></span>` : html`<a class="btn small" aria-label="The day after" href=${addDays(day, 1) === today ? '#/today' : `#/today/${addDays(day, 1)}`}><${Icon} name="chevron" /></a>`}</div>
    ${now && !isInstalled() && html`<${Note} title="Add this to your Home Screen first">In Safari, tap Share, then Add to Home Screen, and open Life Ops from there. The Home Screen app keeps its own data, separate from Safari.</${Note}>`}
    ${now && due && html`<${Note} tone="warn" title="Time to back up" actions=${html`<a class="btn small main" href="#/settings/backup">Back up</a>`}>Your data lives only on this phone. A weekly backup to Files keeps it safe.</${Note}>`}
    ${now && html`<${Vision} /><${NowNext} plan=${plan} day=${day} />`}
    ${now && tasks && html`<${Unfinished} tasks=${unfinished(tasks, day)} today=${day} onOpen=${setOpen} />`}
    <${Salah} day=${day} />
    <${Habits} day=${day} />
    ${tasks && html`<${TopThree} tasks=${tasks} day=${day} now=${now} onOpen=${setOpen} />`}
    <${Career} day=${day} />
    <${BlockList} plan=${plan} day=${day} now=${now} />
    ${now && html`<${Countdown} day=${day} /><${Extra} tasks=${tasks ?? []} day=${day} onOpen=${setOpen} />`}
    <${JournalLink} day=${day} now=${now} />
    ${open !== undefined && html`<${TaskSheet} key=${open?.id ?? 'new'} task=${open} today=${day} areas=${areas} onClose=${() => setOpen(undefined)} />`}
  </${Page}>`;
}

function Vision() {
  const text = useLive(async () => (await db.get('settings', 'vision'))?.value ?? '', ['settings']), [edit, setEdit] = useState(false);
  if (text === undefined) return null;
  return html`<button type="button" class=${`vision ${text ? '' : 'muted'}`} onClick=${() => setEdit(true)}>${text || 'Write your vision: who you’re becoming and why.'}</button>
    ${edit && html`<${VisionSheet} text=${text} onClose=${() => setEdit(false)} />`}`;
}
function VisionSheet({ text, onClose }) {
  const draft = useDraft('vision', { text }), close = async () => { await draft.clear(); onClose(); };
  const save = useAction(async () => { const v = draft.form.text.trim(); if (v) await db.put('settings', { id: 'vision', value: v }); else await db.delete('settings', 'vision'); await close(); });
  if (!draft.form) return null;
  return html`<${Sheet} title="Your vision" onClose=${close}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Area} label="Vision" rows=${5} maxlength="5000" value=${draft.form.text} onValue=${v => draft.set({ text: v })} />
    <${ErrorNote} error=${save.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}></form></${Sheet}>`;
}

function NowNext({ plan, day }) {
  const t = useNow();
  if (!plan?.blocks.length) return null;
  const { now, next } = nowNext(plan.blocks, day, t);
  return html`<section class="now"><div><small>Now</small><b>${now?.title ?? 'Free time'}</b>${now && html`<small>${lasts(now.to - t)} left</small>`}</div>
    ${next && html`<div><small>Next, ${next.start}</small><b>${next.title}</b><small>in ${lasts(next.from - t)}</small></div>`}</section>`;
}

function Salah({ day }) {
  const logs = useLive(async () => Object.fromEntries((await db.between('salah', day, day)).map(s => [s.prayer, s])), ['salah'], [day]);
  const [pick, setPick] = useState(null);
  const save = useAction(async status => {
    const p = pick;
    if (status) await db.update('salah', `${day}|${p}`, old => ({ ...old, date: day, prayer: p, status })); else await db.delete('salah', `${day}|${p}`);
    setPick(null);
  });
  if (!logs) return null;
  const name = PRAYERS.find(([id]) => id === pick)?.[1], n = PRAYERS.filter(([id]) => logs[id] && logs[id].status !== 'missed').length;
  return html`<${Card}><div class="between"><h2>Salah</h2><small>${n} of 5</small></div>
    <div class="salah">${PRAYERS.map(([id, label]) => { const s = logs[id]?.status; return html`
      <button type="button" class=${s ?? ''} aria-expanded=${pick === id ? 'true' : 'false'} onClick=${() => setPick(pick === id ? null : id)}><span class="dot"><${Icon} name=${s === 'missed' ? 'cross' : s ? 'tick' : ''} /></span>${label}
        <small>${SALAH.find(([v]) => v === s)?.[1] ?? '–'}</small></button>`; })}</div>
    ${pick && html`<${Chips} label=${name} value=${logs[pick]?.status} options=${SALAH} onChange=${save.run} />
      ${logs[pick] && html`<${Button} kind="small" onClick=${() => save.run(null)}>Clear ${name}</${Button}>`}`}
    <${ErrorNote} error=${save.error} /></${Card}>`;
}

const coreHabits = async () => (await db.all('habits')).filter(h => h.kind === 'core' && !h.archived).sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.id.localeCompare(b.id));

function Habits({ day }) {
  const habits = useLive(coreHabits, ['habits']);
  const ticks = useLive(async () => new Set((await db.between('ticks', day, day)).filter(t => t.value).map(t => t.item)), ['ticks'], [day]);
  if (!habits || !ticks) return null;
  return html`<${Card}><div class="between"><h2>Core habits</h2><a class="link" href="#/today/habits">${habits.length ? 'Edit habits' : 'Add habits'}</a></div>
    ${habits.length ? html`<div>${habits.map(h => html`<${Tick} key=${h.id} label=${h.name} on=${ticks.has(`habit|${h.id}`)}
      onChange=${on => db.update('ticks', `${day}|habit|${h.id}`, old => ({ ...old, date: day, item: `habit|${h.id}`, value: on ? 1 : 0 }))} />`)}</div>` : html`<p class="muted">Add the few habits you want to tick every day.</p>`}</${Card}>`;
}

function TopThree({ tasks, day, now, onOpen }) {
  const top = topThree(tasks, day), more = forDay(tasks, day).length - top.length;
  return html`<${Card}><div class="between"><h2>Top 3 tasks</h2>${now && html`<button type="button" class="link" onClick=${() => onOpen(null)}>Add task</button>`}</div>
    ${top.length ? html`<div>${top.map(t => html`<${TaskRow} key=${t.id} task=${t} today=${day} onOpen=${onOpen} />`)}</div>` : html`<p class="muted">${now ? 'Nothing for today yet. What would make today a good day?' : 'No tasks on this day.'}</p>`}
    ${more > 0 && html`<a class="link" href="#/plan">${more} more in Plan</a>`}</${Card}>`;
}

function Career({ day }) {
  const d = useLive(async () => await db.get('days', day) ?? null, ['days'], [day]);
  if (d === undefined) return null;
  return html`<${Card}><${Tick} label="Career work done" on=${!!d?.careerDone} onChange=${on => db.update('days', day, old => ({ ...old, date: day, careerDone: on }))} /></${Card}>`;
}

function BlockList({ plan, day, now }) {
  const t = useNow();
  if (plan === undefined) return null;
  const line = timeline(plan?.blocks ?? [], day), current = now && nowNext(plan?.blocks ?? [], day, t).now;
  return html`<${Card}><div class="between"><h2>Time blocks</h2><a class="link" href=${`#/today/blocks/${day}`}>${line.length ? 'Edit blocks' : 'Set up'}</a></div>
    ${plan?.templateName && html`<small>${plan.templateName}</small>`}
    ${line.length ? html`<ol class="blocks">${line.map(b => html`<li class=${current?.id === b.id ? 'current' : now && b.to <= t ? 'over' : ''}><span class="time">${b.start}</span><span>${b.title}<small>until ${b.end}</small></span></li>`)}</ol>`
      : html`<p class="muted">Lay out the day in blocks and Now and Next appear at the top.</p>`}</${Card}>`;
}

function Countdown({ day }) {
  const dates = useLive(() => db.all('lifeDates'), ['lifeDates']);
  if (!dates) return null;
  const two = nextDates(dates, day);
  return html`<${Card}><div class="between"><h2>Coming up</h2><a class="link" href="#/today/dates">${two.length ? 'All dates' : 'Add date'}</a></div>
    ${two.length ? html`<div class="pair counts">${two.map(d => html`<div key=${d.id}><b>${countdown(d, day)}</b><span>${d.title}</span><small>${formatDay(d.date, { weekday: 'short', day: 'numeric', month: 'short' })}${d.expected ? ', expected' : ''}</small></div>`)}</div>`
      : html`<p class="muted">Add a big date to count down to.</p>`}</${Card}>`;
}

const ideas = async () => (await db.get('settings', 'extraTime'))?.value ?? EXTRA;
function Extra({ tasks, day, onOpen }) {
  const list = useLive(ideas, ['settings']), [min, setMin] = useState(0), [turn, setTurn] = useState(0);
  const mine = list?.filter(i => i.minutes === min) ?? [], todo = min ? fits(tasks, min, day).slice(0, 2) : [];
  const shown = mine.length ? Array.from({ length: Math.min(2, mine.length) }, (_, i) => mine[(turn * 2 + i) % mine.length]) : [];
  return html`<${Card}><div class="between"><h2>Got extra time?</h2><a class="link" href="#/today/ideas">Edit ideas</a></div>
    <${Choice} label="Got extra time?" value=${min} options=${[[5, '5 min'], [15, '15 min'], [30, '30+ min']]} onChange=${v => { setMin(v === min ? 0 : v); setTurn(0); }} />
    ${todo.map(t => html`<${TaskRow} key=${t.id} task=${t} today=${day} onOpen=${onOpen} showDate />`)}
    ${shown.map(i => html`<p class="idea">${i.text}</p>`)}
    ${min > 0 && !todo.length && !shown.length && html`<p class="muted">No ideas for this yet. Add some, or give your tasks a length.</p>`}
    ${mine.length > 2 && html`<${Button} onClick=${() => setTurn(turn + 1)}>Other ideas</${Button}>`}</${Card}>`;
}

function JournalLink({ day, now }) {
  const done = useLive(async () => hasContent(await db.get('journal', day)), ['journal'], [day]);
  return html`<${Card} class="rows"><${LinkRow} to=${now ? 'journal' : `journal/${day}`} icon="journal" title="Journal" detail=${done === undefined ? ' ' : done ? 'Written' : 'Not written yet'} /></${Card}>`;
}

// ---- editors ----
function CoreHabits() {
  const habits = useLive(coreHabits, ['habits']), draft = useDraft('coreHabit', { id: uid(), name: '' }), [edit, setEdit] = useState(null), next = useRef();
  const add = useAction(async () => {
    const name = draft.form.name.trim();
    if (!name) throw new UserError('Give the habit a name.');
    if (habits.some(h => h.name.toLowerCase() === name.toLowerCase())) throw new UserError('You already have that one.');
    await db.update('habits', draft.form.id, () => ({ name, kind: 'core' }));
    draft.set({ id: uid(), name: '' });
  });
  if (!habits || !draft.form) return null;
  return html`<form onSubmit=${e => { e.preventDefault(); add.run(); }}><${Card}>
      <${Field} label="New core habit" maxlength="200" value=${draft.form.name} onInput=${e => draft.set({ name: e.target.value })} />
      <${ErrorNote} error=${add.error} /><${Button} type="submit" kind="main" busy=${add.busy}>Add habit</${Button}></${Card}></form>
    ${habits.length > 0 && html`<${Card} class="rows">${habits.map(h => html`<button type="button" class="row" key=${h.id} onClick=${() => setEdit(h)}><span class="row-text">${h.name}</span><${Icon} name="chevron" /></button>`)}</${Card}>`}
    <p class="muted">Cues, rewards, streaks and habits you’re building or breaking arrive with the Habits section.</p>
    ${edit && html`<${HabitSheet} habit=${edit} onClose=${() => setEdit(null)} />`}`;
}
function HabitSheet({ habit, onClose }) {
  const draft = useDraft(`habit.${habit.id}`, { name: habit.name }), close = async () => { await draft.clear(); onClose(); };
  const save = useAction(async () => { const name = draft.form.name.trim(); if (!name) throw new UserError('Give the habit a name.'); await db.update('habits', habit.id, h => h && { ...h, name }); await close(); });
  const stop = useAction(async () => { await db.update('habits', habit.id, h => h && { ...h, archived: true }); await close(); });
  if (!draft.form) return null;
  return html`<${Sheet} title="Edit habit" onClose=${close}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="Habit" maxlength="200" value=${draft.form.name} onInput=${e => draft.set({ name: e.target.value })} /><${ErrorNote} error=${save.error ?? stop.error} />
    <${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}><${Button} kind="danger" busy=${stop.busy} onClick=${stop.run}>Stop this habit</${Button}><p class="muted">Days you’ve ticked are kept.</p></form></${Sheet}>`;
}

function Dates({ today }) {
  const dates = useLive(() => db.all('lifeDates'), ['lifeDates']), [edit, setEdit] = useState(undefined);
  if (!dates) return null;
  const ahead = nextDates(dates, today, Infinity), gone = dates.filter(d => !ahead.includes(d)).sort((a, b) => b.date.localeCompare(a.date));
  const row = d => html`<button type="button" class="row" key=${d.id} onClick=${() => setEdit(d)}><span class="row-text"><b>${d.title}</b><small>${formatDay(d.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}${d.expected ? ', expected' : ''}</small></span>${ahead.includes(d) && html`<span class="value">${countdown(d, today)}</span>`}</button>`;
  return html`<${Button} kind="main" icon="plus" onClick=${() => setEdit(null)}>Add date</${Button}>
    ${ahead.length ? html`<${Card} class="rows">${ahead.map(row)}</${Card}>` : html`<p class="muted">No dates ahead.</p>`}
    ${gone.length > 0 && html`<h2>Past</h2><${Card} class="rows">${gone.map(row)}</${Card}>`}
    ${edit !== undefined && html`<${DateSheet} key=${edit?.id ?? 'new'} date=${edit} onClose=${() => setEdit(undefined)} />`}`;
}
function DateSheet({ date, onClose }) {
  const draft = useDraft(date ? `date.${date.id}` : 'date.new', date ? { ...date } : { id: uid(), title: '', date: '', expected: false }), [sure, setSure] = useState(false);
  const f = draft.form, close = async () => { await draft.clear(); onClose(); };
  const save = useAction(async () => {
    if (!f.title.trim()) throw new UserError('Give the date a name.');
    if (!isDay(f.date)) throw new UserError('Choose a date.');
    if (f.endDate && f.endDate < f.date) throw new UserError('The last day is before the first day.');
    await db.update('lifeDates', f.id, old => ({ kind: 'event', ...old, title: f.title.trim(), date: f.date, endDate: f.endDate || null, expected: !!f.expected })); await close();
  });
  const del = useAction(async () => { if (!sure) { setSure(true); return; } await db.delete('lifeDates', date.id); await close(); });
  if (!f) return null;
  return html`<${Sheet} title=${date ? 'Edit date' : 'New date'} onClose=${close}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    ${draft.restored && html`<${Note}>Picked up where you left off.</${Note}>`}
    <${Field} label="Name" maxlength="200" value=${f.title} onInput=${e => draft.set({ title: e.target.value })} />
    <${Field} label="Date" type="date" value=${f.date} onInput=${e => draft.set({ date: e.target.value })} />
    <${Field} label="Last day, if it’s more than one" type="date" value=${f.endDate ?? ''} onInput=${e => draft.set({ endDate: e.target.value || null })} />
    <${Chips} label="Is the date certain?" value=${!!f.expected} options=${[[false, 'Certain'], [true, 'Expected']]} onChange=${v => draft.set({ expected: v })} />
    <${ErrorNote} error=${save.error ?? del.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>
    ${date && html`<${Button} kind="danger" busy=${del.busy} onClick=${del.run}>${sure ? 'Tap again to delete' : 'Delete'}</${Button}>`}</form></${Sheet}>`;
}

function Ideas() {
  const list = useLive(ideas, ['settings']), draft = useDraft('idea', { id: uid(), minutes: 5, text: '' });
  const write = value => db.put('settings', { id: 'extraTime', value });
  const add = useAction(async () => {
    const text = draft.form.text.trim(), { id, minutes } = draft.form;
    if (!text) throw new UserError('Write the idea first.');
    await write([...list.filter(i => i.id !== id), { id, minutes, text }]); draft.set({ id: uid(), text: '' });
  });
  const remove = useAction(id => write(list.filter(i => i.id !== id)));
  if (!list || !draft.form) return null;
  return html`<form onSubmit=${e => { e.preventDefault(); add.run(); }}><${Card}>
      <${Field} label="New idea" maxlength="200" value=${draft.form.text} onInput=${e => draft.set({ text: e.target.value })} />
      <${Chips} label="Needs" value=${draft.form.minutes} options=${[[5, '5 min'], [15, '15 min'], [30, '30+ min']]} onChange=${v => draft.set({ minutes: v })} />
      <${ErrorNote} error=${add.error ?? remove.error} /><${Button} type="submit" kind="main" busy=${add.busy}>Add idea</${Button}></${Card}></form>
    ${[5, 15, 30].map(m => { const l = list.filter(i => i.minutes === m); return l.length > 0 && html`<${Card} title=${m === 30 ? '30+ minutes' : `${m} minutes`}><div>${l.map(i => html`<div class="row" key=${i.id}><span class="row-text">${i.text}</span>
      <button type="button" class="btn small" aria-label=${`Remove ${i.text}`} onClick=${() => remove.run(i.id)}>Remove</button></div>`)}</div></${Card}>`; })}`;
}

// One day's blocks: start from a template, change them, save them as a template.
function Blocks({ day }) {
  const today = useDay(), templates = useLive(() => db.all('templates'), ['templates']);
  const saved = useLive(async () => await db.get('dayPlans', day) ?? null, ['dayPlans']);
  if (!templates || saved === undefined) return null;
  return html`<${BlockEditor} key=${saved?.updatedAt ?? 'none'} day=${day} today=${today} saved=${saved} templates=${templates} />`;
}
function BlockEditor({ day, today, saved, templates }) {
  const draft = useDraft(`blocks.${day}`, { blocks: saved?.blocks ?? [], templateId: saved?.templateId ?? null, templateName: saved?.templateName ?? '' });
  const [swap, setSwap] = useState(null), [naming, setNaming] = useState(false), f = draft.form;
  const check = () => {
    const blocks = f.blocks.map(b => ({ ...b, title: b.title.trim() }));
    for (const b of blocks) {
      if (!b.title) throw new UserError(`The block at ${b.start || '?'} needs a name.`);
      if (!isTime(b.start) || !isTime(b.end)) throw new UserError(`“${b.title}” needs a start and an end time.`);
      if (b.start === b.end) throw new UserError(`“${b.title}” starts and ends at the same time.`);
    }
    return timeline(blocks, day).map(({ from, to, ...b }) => b);
  };
  const save = useAction(async () => { const blocks = check(); await draft.clear(); await db.update('dayPlans', day, old => ({ ...old, date: day, templateId: f.templateId, templateName: f.templateName, blocks })); location.hash = day === today ? '#/today' : `#/today/${day}`; });
  if (!f) return null;
  const use = t => { draft.set({ templateId: t.id, templateName: t.name, blocks: t.blocks.map(b => ({ ...b, id: uid() })) }); setSwap(null); };
  const change = (id, patch) => draft.set({ blocks: f.blocks.map(b => b.id === id ? { ...b, ...patch } : b) });
  const last = f.blocks.at(-1)?.end;
  return html`<p class="muted">${dayName(day, today)}${f.templateName ? `, from ${f.templateName}` : ''}</p>
    ${draft.restored && html`<${Note}>Picked up where you left off. These changes aren’t saved yet.</${Note}>`}
    ${templates.length > 0 && html`<${Card} title="Start from a template"><div class="chips">${templates.map(t => html`<button type="button" key=${t.id} aria-pressed=${t.id === f.templateId ? 'true' : 'false'} onClick=${() => f.blocks.length ? setSwap(t) : use(t)}>${t.name}</button>`)}</div>
      ${swap && html`<${Note} tone="warn" title=${`Use ${swap.name}?`} actions=${html`<${Button} kind="small main" onClick=${() => use(swap)}>Replace blocks</${Button}><${Button} kind="small" onClick=${() => setSwap(null)}>Keep these</${Button}>`}>This replaces the ${f.blocks.length} below.</${Note}>`}</${Card}>`}
    <form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
      ${f.blocks.map(b => html`<div class="card block-edit" key=${b.id}><${Field} label="Block" maxlength="200" value=${b.title} onInput=${e => change(b.id, { title: e.target.value })} />
        <div class="pair"><${Field} label="Start" type="time" value=${b.start} onInput=${e => change(b.id, { start: e.target.value })} /><${Field} label="End" type="time" value=${b.end} onInput=${e => change(b.id, { end: e.target.value })} /></div>
        <${Button} kind="small" onClick=${() => draft.set({ blocks: f.blocks.filter(x => x.id !== b.id) })}>Remove</${Button}></div>`)}
      <${Button} icon="plus" onClick=${() => draft.set({ blocks: [...f.blocks, { id: uid(), title: '', start: last ?? '09:00', end: last ? plusHour(last) : '10:00' }] })}>Add block</${Button}>
      <${ErrorNote} error=${save.error} />
      <${Button} type="submit" kind="main" busy=${save.busy}>Save blocks</${Button}>
      ${f.blocks.length > 0 && html`<${Button} onClick=${() => setNaming(true)}>Save as a template too</${Button}>`}</form>
    ${naming && html`<${TemplateSheet} check=${check} templates=${templates} suggest=${f.templateName} onClose=${() => setNaming(false)} onSaved=${t => { draft.set({ templateId: t.id, templateName: t.name }); setNaming(false); }} />`}`;
}
const plusHour = t => `${String((Number(t.slice(0, 2)) + 1) % 24).padStart(2, '0')}${t.slice(2)}`;

function TemplateSheet({ check, templates, suggest, onClose, onSaved }) {
  const [name, setName] = useState(suggest), [kind, setKind] = useState('work'), id = useRef(uid()).current;
  const same = templates.find(t => t.name.trim().toLowerCase() === name.trim().toLowerCase());
  const save = useAction(async () => {
    if (!name.trim()) throw new UserError('Give the template a name.');
    const blocks = check().map(({ id, ...b }) => b);
    onSaved(await db.update('templates', same?.id ?? id, old => ({ kind, ...old, name: name.trim(), blocks })));
  });
  return html`<${Sheet} title="Save as a template" onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="Template name" maxlength="200" value=${name} onInput=${e => setName(e.target.value)} />
    ${same ? html`<p class="muted">You already have “${same.name}”. Saving replaces its blocks. Days already planned stay as they are.</p>`
      : html`<${Chips} label="Kind of day" value=${kind} options=${[['work', 'Work'], ['off', 'Day off'], ['other', 'Other']]} onChange=${setKind} />`}
    <${ErrorNote} error=${save.error} /><${Button} type="submit" kind="main" busy=${save.busy}>${same ? 'Replace template' : 'Save template'}</${Button}></form></${Sheet}>`;
}
