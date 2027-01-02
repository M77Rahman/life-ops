import { html, useState, useLive, useAction, useDraft, Page, Card, Button, Field, Choice, Sheet, ErrorNote } from '../ui/kit.js';
import { useDay } from '../ui/day.js';
import { db } from '../core/db.js';
import { mondayOf, addDays, formatDay } from '../core/dates.js';
import { lifeDay } from '../core/prayer.js';
import { UserError, uid } from '../core/util.js';
import { forDay, upcoming, someday, finished, unfinished, targetId, addToTarget } from '../logic/tasks.js';
import { TaskRow, TaskSheet, Unfinished, AreaPick, areasFrom } from './tasks-ui.js';

const EMPTY = { today: 'Nothing for today yet.', later: 'Nothing planned ahead.', someday: 'No someday tasks. Put ideas here so they’re out of your head.', done: 'Finished and dropped tasks show here.' };

export function Plan() {
  const day = useDay(), tasks = useLive(() => db.all('tasks'), ['tasks']), targets = useLive(() => db.all('weeklyTargets'), ['weeklyTargets']);
  const [view, setView] = useState('today'), [open, setOpen] = useState(undefined), [many, setMany] = useState(50);
  if (!tasks || !targets) return html`<${Page} title="Plan" />`;
  const list = { today: () => forDay(tasks, day), later: () => upcoming(tasks, day), someday: () => someday(tasks), done: () => finished(tasks) }[view]();
  return html`<${Page} title="Plan">
    <${Button} kind="main" icon="plus" onClick=${() => setOpen(null)}>Add task</${Button}>
    <${Unfinished} tasks=${unfinished(tasks, day)} today=${day} onOpen=${setOpen} />
    <${Card} title="Tasks"><${Choice} label="Which tasks" value=${view} onChange=${v => { setView(v); setMany(50); }} options=${[['today', 'Today'], ['later', 'Later'], ['someday', 'Someday'], ['done', 'Done']]} />
      ${list.length ? html`<div>${list.slice(0, many).map(t => html`<${TaskRow} key=${t.id} task=${t} today=${day} onOpen=${setOpen} showDate=${view !== 'today'} />`)}</div>` : html`<p class="muted">${EMPTY[view]}</p>`}
      ${list.length > many && html`<${Button} onClick=${() => setMany(many + 50)}>Show more</${Button}>`}</${Card}>
    <${Targets} targets=${targets} day=${day} areas=${areasFrom(tasks, targets)} />
    ${open !== undefined && html`<${TaskSheet} key=${open?.id ?? 'new'} task=${open} today=${day} areas=${areasFrom(tasks, targets)} startDate=${view === 'someday' ? null : view === 'later' ? addDays(day, 1) : day} onClose=${() => setOpen(undefined)} />`}
  </${Page}>`;
}

function Targets({ targets, day, areas }) {
  const monday = mondayOf(day), last = addDays(monday, -7);
  const counts = useLive(async () => Object.fromEntries((await db.between('ticks', last, monday)).map(t => [t.id, t])), ['ticks'], [monday]);
  const [edit, setEdit] = useState(undefined);
  // Every real tap counts here, however fast.
  const [error, setError] = useState(null);
  const tap = (t, n) => db.update('ticks', targetId(monday, t.id), old => addToTarget(old, t, monday, n)).then(() => setError(null), e => setError(e));
  const live = targets.filter(t => !t.archived).sort((a, b) => a.title.localeCompare(b.title));
  return html`<${Card} title="Weekly targets"><p class="muted">Week of ${formatDay(monday, { day: 'numeric', month: 'long' })}</p>
    ${!live.length && html`<p>No targets yet. Add something you want to do a set number of times a week.</p>`}
    <${ErrorNote} error=${error} />
    ${counts && live.length > 0 && html`<div>${live.map(t => {
      const now = counts[targetId(monday, t.id)]?.value ?? 0, before = counts[targetId(last, t.id)], full = now >= t.amount;
      return html`<div class="target" key=${t.id}><button type="button" class="tick-text" onClick=${() => setEdit(t)}><span>${t.title}</span>
          <small class=${full ? 'good-text' : ''}>${now} of ${t.amount} ${t.unit}${full ? ', done' : ''}${before ? ` · last week ${before.value} of ${before.goal}` : ''}</small></button>
        <button type="button" class="round" aria-label=${`One less: ${t.title}`} disabled=${!now} onClick=${() => tap(t, -1)}>−</button>
        <button type="button" class="round main" aria-label=${`One more: ${t.title}`} onClick=${() => tap(t, 1)}>+</button>
        <div class="bar"><div style=${{ width: `${Math.min(100, t.amount ? now / t.amount * 100 : 100)}%` }}></div></div></div>`;
    })}</div>`}
    <${Button} icon="plus" onClick=${() => setEdit(null)}>Add target</${Button}>
    ${edit !== undefined && html`<${TargetSheet} key=${`${edit?.id ?? 'new'}|${monday}`} target=${edit} areas=${areas} count=${edit && (counts?.[targetId(monday, edit.id)]?.value ?? 0)} monday=${monday} onClose=${() => setEdit(undefined)} />`}
  </${Card}>`;
}

function TargetSheet({ target, areas, count, monday, onClose }) {
  const draft = useDraft(target ? `target.${target.id}` : 'target.new', target ? { ...target, amount: String(target.amount), count: String(count), week: monday } : { id: uid(), title: '', area: '', amount: '', unit: 'times' },
    // "Done this week" typed in an earlier week isn't this week's. A draft from before 0.11.0 has no `week`, only when it was saved.
    (v, at) => !target || (v.week ?? mondayOf(lifeDay(new Date(at)))) === monday ? v : { ...v, week: monday, count: String(count) });
  const f = draft.form, close = async () => { await draft.clear(); onClose(); };
  const number = (v, what) => { const n = Number(String(v).replace(',', '.')); if (String(v).trim() === '' || !(n >= 0 && n <= 1e6)) throw new UserError(`${what} should be a number.`); return n; };
  const save = useAction(async () => {
    if (!f.title.trim()) throw new UserError('Give the target a name.');
    const amount = number(f.amount, 'How many a week');
    if (!amount) throw new UserError('How many a week should be more than 0.');
    const value = target && f.count !== String(count) ? number(f.count, 'Done this week') : null;
    const next = { title: f.title.trim(), area: f.area.trim(), amount, unit: f.unit.trim() || 'times' };
    await db.update('weeklyTargets', f.id, old => ({ ...old, ...next }));
    if (value !== null) await db.update('ticks', targetId(monday, f.id), old => addToTarget(old, { id: f.id, amount }, monday, value - (old?.value ?? 0)));
    await close();
  });
  const stop = useAction(async () => { await db.update('weeklyTargets', target.id, t => t && { ...t, archived: true }); await close(); });
  if (!f) return null;
  return html`<${Sheet} title=${target ? 'Edit target' : 'New target'} draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="Target" value=${f.title} maxlength="200" onInput=${e => draft.set({ title: e.target.value })} />
    <${Field} label="How many a week" inputmode="decimal" value=${f.amount} onInput=${e => draft.set({ amount: e.target.value })} />
    <${Field} label="Counted in" hint="For example times, minutes or pages" maxlength="40" value=${f.unit} onInput=${e => draft.set({ unit: e.target.value })} />
    ${target && html`<${Field} label="Done this week" inputmode="decimal" value=${f.count} onInput=${e => draft.set({ count: e.target.value })} />`}
    <${AreaPick} value=${f.area} areas=${areas} onChange=${v => draft.set({ area: v })} />
    <${ErrorNote} error=${save.error ?? stop.error} />
    <${Button} type="submit" kind="main" busy=${save.busy}>${target ? 'Save' : 'Add target'}</${Button}>
    ${target && html`<${Button} kind="danger" busy=${stop.busy} onClick=${stop.run}>Stop tracking this</${Button}><p class="muted">Past weeks are kept.</p>`}
  </form></${Sheet}>`;
}
