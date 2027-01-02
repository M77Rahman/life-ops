import { html, useState, useLive, useAction, useDraft, Page, Card, Button, LinkRow, Area, Choice, Sheet, Note, ErrorNote, Tick } from '../ui/kit.js';
import { useDay, useNow } from '../ui/day.js';
import { db } from '../core/db.js';
import { backupDue, hasAnyData } from '../core/backup.js';
import { isInstalled } from '../core/storage.js';
import { isDay, formatDay } from '../core/dates.js';
import { topThree, forDay, unfinished, fits } from '../logic/tasks.js';
import { nowNext, lasts, EXTRA } from '../logic/day.js';
import { hasContent } from '../logic/journal.js';
import { DayBar, Salah } from './salah-ui.js';
import { Blocks, BlockList } from './blocks.js';
import { IdeaList, useIdeas } from './ideas.js';
import { Habits, HabitsCard } from './habits.js';
import { UrgeButton } from './urge.js';
import { RoutineNow } from './routine.js';
import { MorningStretch } from './stretch.js';
import { MindNow } from './mind.js';
import { MoneyNow } from './money.js';
import { ReviewNow } from './review.js';
import { LifeNow, ComingUp, BigDates } from './life.js';
import { TaskRow, TaskSheet, Unfinished, areasFrom } from './tasks-ui.js';

const back = day => ({ to: day ? `today/${day}` : 'today', label: day ? formatDay(day, { weekday: 'short', day: 'numeric', month: 'short' }) : 'Today' });

export function Today({ page, sub }) {
  const today = useDay();
  if (page === 'blocks') { const d = isDay(sub) ? sub : today; return html`<${Page} title="Time blocks" back=${d > today ? { to: 'routine', label: 'Routine' } : back(d < today ? d : '')}><${Blocks} key=${d} day=${d} /></${Page}>`; }
  if (page === 'habits') return html`<${Habits} from=${back()} />`;
  if (page === 'dates') return html`<${Page} title="Big dates" back=${back()}><${BigDates} today=${today} /></${Page}>`;
  if (page === 'ideas') return html`<${Page} title="Extra time ideas" back=${back()}><${IdeaList} id="extraTime" start=${EXTRA} lengths=${[[5, '5 min', '5 minutes'], [15, '15 min', '15 minutes'], [30, '30+ min', '30+ minutes']]} /></${Page}>`;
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
    <${DayBar} day=${day} today=${today} base="today" />
    ${now && !isInstalled() && html`<${Note} title="Add this to your Home Screen first">In Safari, tap Share, then Add to Home Screen, and open Life Ops from there. The Home Screen app keeps its own data, separate from Safari.</${Note}>`}
    ${now && due && html`<${Note} tone="warn" title="Time to back up" actions=${html`<a class="btn small main" href="#/settings/backup">Back up</a>`}>Your data lives only on this phone. A weekly backup to Files keeps it safe.</${Note}>`}
    ${now && html`<${Vision} /><${NowNext} plan=${plan} day=${day} /><${RoutineNow} today=${today} plan=${plan} /><${MorningStretch} today=${today} /><${MindNow} today=${today} /><${UrgeButton} /><${ReviewNow} today=${today} /><${MoneyNow} today=${today} /><${LifeNow} today=${today} />`}
    ${now && tasks && html`<${Unfinished} tasks=${unfinished(tasks, day)} today=${day} onOpen=${setOpen} />`}
    <${Salah} day=${day} today=${today} more=${now && html`<a class="link" href="#/deen">Deen</a>`} />
    <${HabitsCard} day=${day} today=${today} />
    ${tasks && html`<${TopThree} tasks=${tasks} day=${day} now=${now} onOpen=${setOpen} />`}
    <${Career} day=${day} />
    <${BlockList} plan=${plan} day=${day} now=${now} />
    ${now && html`<${ComingUp} day=${day} /><${Extra} tasks=${tasks ?? []} day=${day} onOpen=${setOpen} />`}
    <${JournalLink} day=${day} now=${now} />
    ${open !== undefined && html`<${TaskSheet} key=${open?.id ?? 'new'} task=${open} today=${today} areas=${areas} onClose=${() => setOpen(undefined)} />`}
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
  return html`<${Sheet} title="Your vision" draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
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

function Extra({ tasks, day, onOpen }) {
  const list = useIdeas('extraTime', EXTRA), [min, setMin] = useState(0), [turn, setTurn] = useState(0);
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
  return html`<${Card} class="rows"><${LinkRow} to=${now ? 'journal' : `journal/${day}`} icon="journal" title="Journal" detail=${done === undefined ? ' ' : done ? 'Written' : 'Not written yet'} />${now && html`<${LinkRow} to="mind/struggling" icon="heart" title="I’m struggling" detail="Write it down, or call someone" />`}</${Card}>`;
}
