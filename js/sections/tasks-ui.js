import { html, useAction, useDraft, Sheet, Button, Field, Chips, Switch, ErrorNote, Tick } from '../ui/kit.js';
import { db } from '../core/db.js';
import { addDays, isDay } from '../core/dates.js';
import { UserError, uid } from '../core/util.js';
import { PRIORITIES, dayName, setDone, move, drop } from '../logic/tasks.js';

const AREAS = ['Deen', 'Career', 'Body', 'Home', 'Money', 'People', 'Learning'];
export const areasFrom = (...lists) => [...new Set([...AREAS, ...lists.flat().map(x => x.area).filter(Boolean)])];

export function AreaPick({ value, areas, onChange }) {
  return html`<${Chips} label="Area" value=${value} options=${areas.map(a => [a, a])} onChange=${v => onChange(v === value ? '' : v)} />
    <${Field} label="Or type an area" value=${areas.includes(value) ? '' : value} maxlength="40" onInput=${e => onChange(e.target.value)} />`;
}

export function TaskRow({ task, today, onOpen, showDate }) {
  const detail = [task.priority === 1 && task.status === 'open' && 'High priority', showDate && task.date && dayName(task.date, today), task.area, task.minutes && (task.minutes === 30 ? '30+ min' : `${task.minutes} min`),
    task.status === 'dropped' && 'Dropped', task.status === 'open' && task.moves > 1 && `Moved ${task.moves} times`].filter(Boolean).join(' · ');
  return html`<${Tick} on=${task.status === 'done'} label=${task.title} detail=${detail} onOpen=${() => onOpen(task)}
    onChange=${on => db.update('tasks', task.id, t => t && setDone(t, on, today))} />`;
}

// task = null for a new one.
export function TaskSheet({ task, today, areas, onClose, startDate = today }) {
  const draft = useDraft(task ? `task.${task.id}` : 'task.new', task ? { ...task, pinned: task.pinnedOn === today }
    : { id: uid(), title: '', area: '', priority: 2, date: startDate, minutes: null, pinned: false },
    // A new task left half-typed on an earlier day is for now, not for the day you started typing.
    v => !task && v.date && v.date < today ? { ...v, date: startDate } : v);
  const f = draft.form;
  const close = async () => { await draft.clear(); onClose(); };
  const save = useAction(async () => {
    const title = f.title.trim();
    if (!title) throw new UserError('Give the task a name.');
    if (f.date && !isDay(f.date)) throw new UserError('Choose a real date.');
    const { pinned, ...rest } = f;
    await db.update('tasks', f.id, old => {
      const now = { status: 'open', moves: 0, ...old, title, area: rest.area.trim(), priority: rest.priority, minutes: rest.minutes };
      const moved = !old ? { ...now, date: rest.date || null } : move(now, rest.date || null);
      return { ...moved, pinnedOn: pinned && moved.date === today ? today : null };
    });
    await close();
  });
  const away = useAction(async () => { await db.update('tasks', task.id, t => t && drop(t)); await close(); });
  if (!f) return null;
  const day = [[today, 'Today'], [addDays(today, 1), 'Tomorrow'], [null, 'Someday']];
  return html`<${Sheet} title=${task ? 'Edit task' : 'New task'} draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="Task" value=${f.title} maxlength="200" enterkeyhint="done" onInput=${e => draft.set({ title: e.target.value })} />
    <${Chips} label="When" value=${f.date} options=${day} onChange=${v => draft.set({ date: v })} />
    <${Field} label="Or pick a date" type="date" value=${f.date ?? ''} onInput=${e => draft.set({ date: e.target.value || null })} />
    <${Chips} label="Priority" value=${f.priority} options=${PRIORITIES} onChange=${v => draft.set({ priority: v })} />
    <${AreaPick} value=${f.area} areas=${areas} onChange=${v => draft.set({ area: v })} />
    <${Chips} label="How long it takes" value=${f.minutes} options=${[[5, '5 min'], [15, '15 min'], [30, '30+ min']]} onChange=${v => draft.set({ minutes: v === f.minutes ? null : v })} />
    ${f.date === today && html`<${Switch} label="Keep in today’s top 3" on=${f.pinned} onChange=${v => draft.set({ pinned: v })} />`}
    <${ErrorNote} error=${save.error ?? away.error} />
    <${Button} type="submit" kind="main" busy=${save.busy}>${task ? 'Save' : 'Add task'}</${Button}>
    ${task?.status === 'open' && html`<${Button} kind="danger" busy=${away.busy} onClick=${away.run}>Drop this task</${Button}>`}
  </form></${Sheet}>`;
}

// Unfinished tasks from earlier days: move each one or drop it.
export function Unfinished({ tasks, today, onOpen }) {
  const act = useAction((id, fn) => db.update('tasks', id, t => t?.status === 'open' && t.date < today ? fn(t) : null));
  if (!tasks.length) return null;
  const tomorrow = addDays(today, 1);
  return html`<section class="card warn-card"><h2>${tasks.length === 1 ? '1 unfinished task' : `${tasks.length} unfinished tasks`}</h2>
    <p class="muted">Move each one or drop it.</p><${ErrorNote} error=${act.error} />
    <div>${tasks.slice(0, 5).map(t => html`<div class="choose" key=${t.id}><b>${t.title}</b><br /><small>From ${dayName(t.date, today).replace('Yesterday', 'yesterday')}${t.moves ? ` · moved ${t.moves === 1 ? 'once' : `${t.moves} times`} already` : ''}</small>
      <div class="chips"><button type="button" onClick=${() => act.run(t.id, x => move(x, today))}>Today</button>
        <button type="button" onClick=${() => act.run(t.id, x => move(x, tomorrow))}>Tomorrow</button>
        <button type="button" onClick=${() => onOpen(t)}>Pick day</button>
        <button type="button" class="bad-text" onClick=${() => act.run(t.id, x => drop(x))}>Drop</button></div></div>`)}</div>
    ${tasks.length > 5 && html`<p class="muted">${tasks.length - 5} more after these.</p>`}</section>`;
}
