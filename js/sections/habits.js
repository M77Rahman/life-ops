import { html, useState, useEffect, useStore, useLive, useAction, useDraft, useWrites, Page, Card, Button, LinkRow, Field, Area, Chips, Sheet, ErrorNote, Tick, Icon, Remove } from '../ui/kit.js';
import { useDay } from '../ui/day.js';
import { Locked, LockedPart } from '../ui/locked.js';
import { db, req } from '../core/db.js';
import { lock } from '../core/lock.js';
import { addDays, isDay, mondayOf, formatDay } from '../core/dates.js';
import { lifeDay } from '../core/prayer.js';
import { UserError, uid, plural } from '../core/util.js';
import { KIND, HOLD, BORED, isDaily, lawsFor, tickItem, doneDays, spans, wasOn, going, waiting, turnOn, turnOff, run, slots, justHeld, promises, clean, cleanFrom, daysOff, stopBad, startBad } from '../logic/habits.js';
import { UrgeButton, Urge, Urges, UrgeRow, UrgeSheet } from './urge.js';
import { ScreenTime } from './screen-time.js';
import { IdeaList } from './ideas.js';
import { Help } from './habit-help.js';

const PAGES = { urge: 'Urge', urges: 'Urges', swaps: 'Replacement pairs', scorecard: 'Scorecard', 'screen-time': 'Screen Time', bored: 'Boredom menu', help: 'Alert when apps open' };
const LENGTHS = [[5, '5 min', '5 minutes'], [30, '30 min', '30 minutes'], [60, '1 hour+', '1 hour or more']];
const short = { weekday: 'short', day: 'numeric', month: 'short' };
const byStart = (a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.id.localeCompare(b.id);

export function useHabits() {
  const data = useLive(async () => {
    const [habits, ticks, urges] = await Promise.all([db.all('habits'), db.all('ticks'), db.all('urges')]);
    return { habits: habits.sort(byStart), done: doneDays(ticks), urges };
  }, ['habits', 'ticks', 'urges']);
  // The day a habit first holds is noted, so the place it opened never closes.
  useEffect(() => { const day = lifeDay(); if (data) for (const h of justHeld(data.habits, data.done, day)) db.update('habits', h.id, x => x && !x.heldOn ? { ...x, heldOn: day } : null).catch(console.error); }, [data]);
  return data;
}
const tickHabit = (day, id, on) => db.update('ticks', `${day}|${tickItem(id)}`, old => ({ ...old, date: day, item: tickItem(id), value: on ? 1 : 0 }));
const holdText = r => r.days ? `${r.recent} of ${r.days < HOLD ? plural(r.days, 'day') : `the last ${HOLD} days`}, ${r.left} to go` : `${plural(r.left, 'day')} to go`;
const missedText = (r, h) => `${r.missed === 1 ? 'Missed yesterday. Don’t miss twice' : `Missed ${r.missed} days running. Start again today`}${h.easy ? `: ${h.easy}` : '.'}`;

// Habits you're breaking and everything you've logged about them need the passcode, names included.
// The urge button never does.
const BREAKING = 'the habits you’re breaking';
export function Habits({ page, sub, from }) {
  useStore(lock);
  const today = useDay(), data = useHabits(), back = { to: 'habits', label: 'Habits' };
  if (page === 'habit') { const h = data?.habits.find(h => h.id === sub), one = h && html`<${One} key=${h.id} h=${h} data=${data} today=${today} />`; return html`<${Page} title=${h && !(lock.locked && !isDaily(h)) ? h.name : 'Habit'} back=${back}>${h ? isDaily(h) ? one : html`<${Locked} what="this habit" suggest=${false}>${one}</${Locked}>` : data && html`<p class="muted">That habit isn’t here any more.</p>`}</${Page}>`; }
  if (PAGES[page]) return html`<${Page} title=${PAGES[page]} back=${back}>${data && (
    page === 'urge' ? html`<${Urge} data=${data} today=${today} />` : page === 'urges' ? html`<${Locked} what="your urge history"><${Urges} data=${data} today=${today} /></${Locked}>` : page === 'swaps' ? html`<${Locked} what="your replacement pairs" suggest=${false}><${Swaps} habits=${data.habits} /></${Locked}>`
    : page === 'scorecard' ? html`<${Scorecard} />` : page === 'screen-time' ? html`<${ScreenTime} today=${today} />` : page === 'bored' ? html`<${IdeaList} id="boredomMenu" start=${BORED} lengths=${LENGTHS} top />` : html`<${Help} />`)}</${Page}>`;
  return html`<${Page} title="Habits" back=${from ?? { to: 'more', label: 'More' }}>${data && html`<${Main} data=${data} today=${today} />`}</${Page}>`;
}

function Main({ data, today }) {
  const { habits, done, urges } = data, [edit, setEdit] = useState(undefined), { go, error } = useWrites();
  const live = habits.filter(h => !h.archived), core = live.filter(h => h.kind === 'core'), fresh = live.filter(h => h.kind === 'good' && going(h)), later = live.filter(waiting), bad = live.filter(h => !isDaily(h)), off = habits.filter(h => h.archived && (isDaily(h) || !lock.locked));
  const room = slots(habits, done, today), p = promises(habits, done, today), start = useAction(id => startHabit(id, done, today));
  const row = h => { const r = run(h, done.get(h.id), today), on = !!done.get(h.id)?.has(today); return html`<${Tick} key=${h.id} label=${h.name} on=${on} onChange=${v => go(tickHabit(today, h.id, v))} onOpen=${() => { location.hash = `#/habits/habit/${h.id}`; }}
    detail=${!on && r.missed ? html`<span class="warn-text">${missedText(r, h)}</span>` : h.kind === 'good' && !r.held ? holdText(r) : `Run of ${plural(r.run, 'day')}${r.best > r.run ? `, best ${r.best}` : ''}`} />`; };
  return html`<${UrgeButton} />
    ${p.due > 0 && html`<${Card}><div class="between"><h2>Promises kept</h2><span class="score">${p.percent}%</span></div><p class="muted">${p.kept} of ${p.due} over the last 7 finished days</p></${Card}>`}
    <${ErrorNote} error=${error ?? start.error} />
    ${core.length > 0 && html`<${Card} title="Core habits"><div>${core.map(row)}</div></${Card}>`}
    <${Card}><div class="between"><h2>New habits</h2><small>${room.on} of ${room.total} places used</small></div>
      <p class="muted">${room.on && !room.closest ? 'Every habit here has held for 2 weeks.' : `${room.on ? '' : 'Start with up to 3. '}A new place opens when one holds for 2 weeks: 12 of the last 14 days done, never two misses in a row.${room.closest ? ` ${room.closest.name} has ${plural(room.closest.left, 'day')} to go.` : ''}`}</p>
      ${fresh.length > 0 && html`<div>${fresh.map(row)}</div>`}
      ${later.length > 0 && html`<div><p class="label">Waiting</p>${later.map(h => html`<div class="row" key=${h.id}><a class="row-text link-text" href=${`#/habits/habit/${h.id}`}>${h.name}</a><${Button} kind=${`small ${room.free ? 'main' : ''}`} disabled=${!room.free} onClick=${() => start.run(h.id)}>Start</${Button}></div>`)}</div>`}</${Card}>
    ${bad.length > 0 && html`<${LockedPart} text="Unlock to see the habits you’re breaking" what=${BREAKING}><${Card} class="rows"><h2 class="row-title">Breaking</h2>${bad.map(h => html`<a class="row" key=${h.id} href=${`#/habits/habit/${h.id}`}><span class="row-text"><b>${h.name}</b><small>${h.replacement ? `Instead: ${h.replacement}` : 'No swap yet'}</small></span><span class="value good">${cleanText(clean(h, urges, today))}</span><${Icon} name="chevron" /></a>`)}</${Card}></${LockedPart}>`}
    <${Button} icon="plus" kind=${live.length ? '' : 'main'} onClick=${() => setEdit(null)}>Add habit</${Button}>
    <${Card} class="rows"><${LinkRow} to="habits/swaps" title="Replacement pairs" detail="What you’ll do instead" /><${LinkRow} to="habits/scorecard" title="Scorecard" detail="What you do each day, good or bad" />
      <${LinkRow} to="habits/urges" title="Urges" detail="Everything you’ve logged" /><${LinkRow} to="habits/screen-time" title="Screen Time" detail="A little less every 2 weeks" /><${LinkRow} to="habits/bored" title="Boredom menu" detail="5 minutes, 30 minutes, an hour or more" />
      <${LinkRow} to="habits/help" title="Alert when apps open" detail="Set it up in iPhone Shortcuts" /></${Card}>
    ${off.length > 0 && html`<details><summary>Stopped habits</summary><${Card} class="rows">${off.map(h => html`<${LinkRow} key=${h.id} to=${`habits/habit/${h.id}`} title=${h.name} detail=${KIND[h.kind]} />`)}</${Card}></details>`}
    ${edit !== undefined && html`<${HabitSheet} habit=${edit} data=${data} today=${today} onClose=${() => setEdit(undefined)} />`}`;
}
const cleanText = c => c.before ? c.before === 1 ? 'Tomorrow' : `In ${c.before} days` : c.slipToday ? 'Slipped today' : c.current ? `${plural(c.current, 'day')} clean` : 'Day 1';

// Room is checked again as it's saved, so two quick taps can't start one too many.
const write = (id, done, today, fn) => db.tx('habits', 'readwrite', async t => {
  const all = await req(t.objectStore('habits').getAll()), next = fn(all.find(h => h.id === id) ?? null, all);
  if (!next) return;
  const was = all.find(h => h.id === id);
  if (next.kind === 'good' && going(next) && !(was?.kind === 'good' && going(was)) && !slots(all, done, today).free) throw new UserError('Every place for a new habit is taken. One opens when a habit holds for 2 weeks, or you can stop one.');
  await db.change(t, 'habits', id, () => next);
});
export const startHabit = (id, done, today) => write(id, done, today, h => h && turnOn(h, done.get(id), today));

// The habits to tick, on Today and on earlier days.
export function HabitsCard({ day, today }) {
  const data = useHabits(), { go, error } = useWrites(), now = day === today;
  if (!data) return null;
  const { habits, done } = data, ticked = h => !!done.get(h.id)?.has(day);
  const core = habits.filter(h => h.kind === 'core' && (!h.archived || ticked(h))), fresh = habits.filter(h => h.kind === 'good' && (now ? going(h) : wasOn(h, done.get(h.id), day) || ticked(h)));
  const late = now ? [...core, ...fresh].filter(h => going(h) && !ticked(h)).map(h => [h, run(h, done.get(h.id), today)]).filter(([, r]) => r.missed) : [], why = new Map(late.map(([h, r]) => [h.id, r]));
  const row = h => html`<${Tick} key=${h.id} label=${h.name} on=${ticked(h)} onChange=${on => go(tickHabit(day, h.id, on))} detail=${why.has(h.id) ? html`<span class="warn-text">${missedText(why.get(h.id), h)}</span>` : h.obvious} />`;
  return html`<${Card}><div class="between"><h2>Core habits</h2><a class="link" href="#/habits">${habits.length ? 'All habits' : 'Add habits'}</a></div>
    ${late.length > 0 && html`<p class="warn-text">${late.some(([, r]) => r.missed === 1) ? 'Never miss twice.' : 'Back on it today.'} <a class="link inline" href=${`#/today/${addDays(today, -1)}`}>Did it but didn’t tick it?</a></p>`}
    ${core.length ? html`<div>${core.map(row)}</div>` : html`<p class="muted">Add the few habits you want to tick every day.</p>`}
    ${fresh.length > 0 && html`<h2>New habits</h2><div>${fresh.map(row)}</div>`}<${ErrorNote} error=${error} /></${Card}>`;
}

// ---- one habit ----
function One({ h, data, today }) {
  const [edit, setEdit] = useState(false), done = data.done.get(h.id), daily = isDaily(h), on = going(h), room = slots(data.habits, data.done, today);
  const start = useAction(() => startHabit(h.id, data.done, today)), stop = useAction(() => write(h.id, data.done, today, x => x && (daily ? turnOff(x, done, today) : stopBad(x, today))));
  const back = useAction(() => daily ? startHabit(h.id, data.done, today) : write(h.id, data.done, today, x => x && startBad(x, today)));
  const laws = lawsFor(h).filter(([k]) => h[k]);
  return html`<p class="muted">${h.kind === 'quit' ? 'Quit' : KIND[h.kind]} habit${h.archived ? ', stopped' : waiting(h) ? ', waiting to start' : ''}</p>
    ${daily ? !waiting(h) && html`<${Record} h=${h} done=${done} today=${today} />` : html`<${Clean} h=${h} data=${data} today=${today} />`}
    ${!daily && html`<${Card} title="Instead"><p>${h.replacement || html`<span class="muted">No swap yet. Edit this habit to add one.</span>`}</p></${Card}>`}
    <${Card} title="The four laws">${laws.length ? html`<dl class="laws">${laws.map(([k, title]) => html`<div key=${k}><dt>${title}</dt><dd class="pre">${h[k]}</dd></div>`)}</dl>` : html`<p class="muted">Nothing written yet. ${daily ? 'A clear cue and a 2-minute version make it far easier to start.' : 'Hiding what sets it off and making it awkward work best.'}</p>`}</${Card}>
    <${ErrorNote} error=${start.error ?? stop.error ?? back.error} />
    ${waiting(h) && html`<${Button} kind="main" disabled=${!room.free} busy=${start.busy} onClick=${start.run}>Start today</${Button}>${!room.free && html`<p class="muted">Every place is taken. One opens when a habit holds for 2 weeks.</p>`}`}
    <${Button} onClick=${() => setEdit(true)}>Edit habit</${Button}>
    ${h.archived ? html`<${Button} busy=${back.busy} onClick=${back.run}>Start again</${Button}>` : waiting(h) ? html`<${Remove} run=${async () => { await db.delete('habits', h.id); location.hash = '#/habits'; }} />` : html`<${Button} kind="danger" busy=${stop.busy} onClick=${stop.run}>Stop this habit</${Button}><p class="muted">Everything you’ve logged is kept.</p>`}
    ${edit && html`<${HabitSheet} habit=${h} data=${data} today=${today} onClose=${() => setEdit(false)} />`}`;
}

// The last 4 weeks. Tap a day to fix it.
function Record({ h, done = new Set(), today }) {
  const r = run(h, done, today), from = addDays(mondayOf(today), -21), { go, error } = useWrites();
  return html`<${Card}><div class="week three">${[['Run', r.run], ['Best', r.best], ['Total', r.total]].map(([t, n]) => html`<div key=${t}><b>${n}</b><small>${t}</small></div>`)}</div>
      <p class="muted">${h.kind === 'good' ? r.held ? 'This has held for 2 weeks, so the place it opened stays open. ' : `${holdText(r)} until it holds for 2 weeks: 12 of the last 14 days, never two misses in a row. ` : ''}A run counts days done and ends if you miss two in a row.</p></${Card}>
    <${Card} title="Last 4 weeks"><div class="pages days">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => html`<small key=${i} aria-hidden="true">${d}</small>`)}${Array.from({ length: 28 }, (_, i) => addDays(from, i)).map(d => {
      const yes = done.has(d), on = wasOn(h, done, d), state = yes ? 'strong' : d > today ? 'later' : on && d < today ? 'weak' : d === today ? 'known' : 'later';
      return html`<button type="button" key=${d} class=${state} disabled=${d > today} aria-pressed=${yes ? 'true' : 'false'} aria-label=${`${formatDay(d, short)}, ${yes ? 'done' : on && d < today ? 'missed' : 'not done'}`} onClick=${() => go(tickHabit(d, h.id, !yes))}>${Number(d.slice(8))}</button>`; })}</div>
      <div class="key"><span><i class="strong"></i>Done</span><span><i class="weak"></i>Missed</span><span><i class="known"></i>Today</span></div><p class="muted">Tap a day to correct it.</p><${ErrorNote} error=${error} /></${Card}>`;
}

function Clean({ h, data, today }) {
  const c = clean(h, data.urges, today), [log, setLog] = useState(undefined), mine = data.urges.filter(u => u.habitId === h.id).sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 5);
  return html`${c.before ? html`<${Card}><small>${formatDay(c.from)}</small><p class="big">${c.before === 1 ? 'Tomorrow' : `${c.before} days to go`}</p><p class="muted">Use the time to set up the four laws below. From that day it counts days clean by itself.</p></${Card}>`
      : html`<${Card}><div class="week three">${[['Current', c.current], ['Best', c.best], ['Total', c.total]].map(([t, n]) => html`<div key=${t}><b>${n}</b><small>${t}</small></div>`)}</div>
        <p class="muted">${c.slipToday ? 'You slipped today. Your best and total stay, and tomorrow starts a new count.' : 'Clean days. Nothing to log: each day counts once it’s over.'} Since ${formatDay(c.from, { day: 'numeric', month: 'short', year: 'numeric' })}${c.lastSlip ? `. Last slip ${formatDay(c.lastSlip, { day: 'numeric', month: 'short' })}` : ''}.</p></${Card}>`}
    ${!h.archived && html`<${UrgeButton} habit=${h.id} />${!c.before && html`<${Button} onClick=${() => setLog(null)}>I slipped</${Button}>`}`}
    ${mine.length > 0 && html`<${Card} class="rows"><h2 class="row-title">Latest</h2>${mine.map(u => html`<${UrgeRow} key=${u.id} u=${u} today=${today} onOpen=${() => setLog(u)} />`)}</${Card}>`}
    ${log !== undefined && html`<${UrgeSheet} urge=${log} slip=${h.id} data=${data} today=${today} onClose=${() => setLog(undefined)} />`}`;
}

// ---- adding and editing ----
export function HabitSheet({ habit, data, today, onClose }) {
  useStore(lock);
  const draft = useDraft(habit ? `habit.${habit.id}` : 'habit.new', habit ? { ...habit, cleanFrom: habit.kind === 'bad' ? cleanFrom(habit) : today } : { id: uid(), name: '', kind: 'good', cleanFrom: today, quitDate: '' });
  const f = draft.form, close = async () => { await draft.clear(); onClose(); };
  const save = useAction(async () => {
    const name = f.name.trim(), day = lifeDay();
    if (!name) throw new UserError('Give the habit a name.');
    if (data.habits.some(h => h.id !== f.id && !h.archived && h.name.trim().toLowerCase() === name.toLowerCase())) throw new UserError('You already have that one.');
    if (f.kind === 'quit' && !isDay(f.quitDate)) throw new UserError('Choose the date you’re quitting.');
    if (f.kind === 'bad' && (!isDay(f.cleanFrom) || f.cleanFrom > day)) throw new UserError('Choose today or an earlier day to count from.');
    const text = Object.fromEntries([...lawsFor(f).map(([k]) => k), ...(isDaily(f) ? [] : ['replacement'])].map(k => [k, f[k]?.trim() || undefined]));
    const dates = { quitDate: f.kind === 'quit' ? f.quitDate : undefined, cleanFrom: f.kind === 'bad' ? f.cleanFrom : undefined };
    await write(f.id, data.done, day, (old, all) => {
      const next = { ...old, name, kind: f.kind, ...text, ...dates };
      if (old) return isDaily(next) && old.kind === 'core' ? { ...next, periods: spans(old, data.done.get(f.id)) } : old.archived && !isDaily(next) ? { ...next, off: daysOff(old) } : next;
      return f.kind === 'core' || f.kind === 'good' && slots(all, data.done, day).free ? turnOn(next, undefined, day) : next;
    });
    await close();
  });
  if (!f) return null;
  if (lock.locked && !isDaily(f)) return html`<${Sheet} title="New habit" draft=${draft} onClose=${onClose}><${Locked} what=${BREAKING} /></${Sheet}>`;
  const daily = isDaily(f), free = slots(data.habits, data.done, today).free, kinds = habit ? daily ? ['core', 'good'] : ['bad', 'quit'] : ['good', 'core', 'bad', 'quit'];
  return html`<${Sheet} title=${habit ? 'Edit habit' : 'New habit'} draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="Habit" maxlength="200" value=${f.name} onInput=${e => draft.set({ name: e.target.value })} />
    <${Chips} label="Kind" value=${f.kind} options=${kinds.map(k => [k, KIND[k]])} onChange=${v => draft.set({ kind: v })} />
    <p class="muted">${{ core: 'One you already do, or must do, every day.', good: habit ? 'One you’re building.' : free ? 'One you’re building. It starts today.' : 'One you’re building. Every place is taken, so it waits until one opens.', bad: 'One you want to break. Days count as clean unless you log that you gave in.', quit: 'Counts down to the date, then counts days clean. Nothing to log each day.' }[f.kind]}</p>
    ${f.kind === 'quit' && html`<${Field} label="Quit date" type="date" value=${f.quitDate ?? ''} onInput=${e => draft.set({ quitDate: e.target.value })} hint="After a slip, keep this date. Moving it starts the count again." />`}
    ${f.kind === 'bad' && html`<${Field} label="Count clean days from" type="date" value=${f.cleanFrom ?? ''} onInput=${e => draft.set({ cleanFrom: e.target.value })} />`}
    ${!daily && html`<${Area} label="Instead, I’ll…" hint="Your swap. It shows when you tap the urge button." maxlength="500" value=${f.replacement} onValue=${v => draft.set({ replacement: v })} />`}
    ${lawsFor(f).map(([k, title, hint]) => html`<${Area} key=${k} label=${title} hint=${hint} maxlength="500" value=${f[k]} onValue=${v => draft.set({ [k]: v })} />`)}
    <${ErrorNote} error=${save.error} /><${Button} type="submit" kind="main" busy=${save.busy}>${habit ? 'Save' : 'Save habit'}</${Button}></form></${Sheet}>`;
}

// ---- replacement pairs ----
function Swaps({ habits }) {
  const bad = habits.filter(h => !isDaily(h) && !h.archived), [edit, setEdit] = useState(null);
  return html`<p class="muted">You rarely just stop something. You swap it for something that gives you the same thing.</p>
    ${bad.length ? html`<${Card} class="rows">${bad.map(h => html`<button type="button" class="row" key=${h.id} onClick=${() => setEdit(h)}><span class="row-text"><small>When I want to</small><b>${h.name}</b><small>I’ll</small><b class=${h.replacement ? 'good-text' : 'muted'}>${h.replacement || 'Add a swap'}</b></span><${Icon} name="chevron" /></button>`)}</${Card}>`
      : html`<p>Add a habit you want to break first, then pair it with something better.</p><a class="btn main" href="#/habits">Go to habits</a>`}
    ${edit && html`<${SwapSheet} key=${edit.id} habit=${edit} onClose=${() => setEdit(null)} />`}`;
}
function SwapSheet({ habit, onClose }) {
  const draft = useDraft(`swap.${habit.id}`, { replacement: habit.replacement ?? '' });
  const save = useAction(async () => { await db.update('habits', habit.id, h => h && { ...h, replacement: draft.form.replacement.trim() || undefined }); await draft.clear(); onClose(); });
  if (!draft.form) return null;
  return html`<${Sheet} title="Replacement" draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <p>When I want to: <b>${habit.name}</b></p><${Area} label="Instead, I’ll…" maxlength="500" value=${draft.form.replacement} onValue=${v => draft.set({ replacement: v })} />
    <${ErrorNote} error=${save.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}></form></${Sheet}>`;
}

// ---- scorecard: { id, text, mark, at } ----
const MARKS = [['good', 'Good'], ['neutral', 'Neutral'], ['bad', 'Bad']], SIGN = { good: ['+', 'strong'], neutral: ['=', ''], bad: ['−', 'weak'] };
const inOrder = l => l.sort((a, b) => (a.at ?? 0) - (b.at ?? 0) || byStart(a, b));
function Scorecard() {
  const list = useLive(async () => inOrder(await db.all('scorecard')), ['scorecard']), draft = useDraft('score.new', { id: uid(), text: '', mark: 'neutral' }), [edit, setEdit] = useState(null), f = draft.form;
  const add = useAction(async () => {
    const text = f.text.trim(); if (!text) throw new UserError('Write what you do first.');
    await db.update('scorecard', f.id, old => ({ at: (list.at(-1)?.at ?? 0) + 1, ...old, text, mark: f.mark })); await draft.again();
  });
  if (!list || !f) return null;
  return html`<p class="muted">List what you do on a normal day, in order, from waking up. Mark each one good, neutral or bad for who you want to become. Only notice. No need to change anything yet.</p>
    <form onSubmit=${e => { e.preventDefault(); add.run(); }}><${Card}><${Field} label="Something I do" maxlength="200" value=${f.text} onInput=${e => draft.set({ text: e.target.value })} />
      <${Chips} label="It’s" value=${f.mark} options=${MARKS} onChange=${v => draft.set({ mark: v })} /><${ErrorNote} error=${add.error} /><${Button} type="submit" kind="main" busy=${add.busy}>Add</${Button}></${Card}></form>
    ${list.length > 0 && html`<p class="muted">${MARKS.map(([m, t]) => `${list.filter(x => x.mark === m).length} ${t.toLowerCase()}`).join(', ')}</p>
      <${Card} class="rows">${list.map(x => html`<button type="button" class="row" key=${x.id} onClick=${() => setEdit(x)}><span class=${`badge sign ${SIGN[x.mark][1]}`} aria-label=${MARKS.find(([m]) => m === x.mark)[1]}>${SIGN[x.mark][0]}</span><span class="row-text">${x.text}</span><${Icon} name="chevron" /></button>`)}</${Card}>`}
    ${edit && html`<${ScoreSheet} key=${edit.id} item=${edit} onClose=${() => setEdit(null)} />`}`;
}
function ScoreSheet({ item, onClose }) {
  const draft = useDraft(`score.${item.id}`, { text: item.text, mark: item.mark }), f = draft.form, close = async () => { await draft.clear(); onClose(); };
  const save = useAction(async () => { const text = f.text.trim(); if (!text) throw new UserError('Write what you do first.'); await db.update('scorecard', item.id, x => x && { ...x, text, mark: f.mark }); await close(); });
  const up = useAction(async () => { await db.tx('scorecard', 'readwrite', async t => {
    const l = inOrder(await req(t.objectStore('scorecard').getAll())), i = l.findIndex(x => x.id === item.id); if (i < 1) return;
    await db.change(t, 'scorecard', l[i].id, x => ({ ...x, at: l[i - 1].at })); await db.change(t, 'scorecard', l[i - 1].id, x => ({ ...x, at: l[i].at }));
  }); onClose(); });
  if (!f) return null;
  return html`<${Sheet} title="Edit" draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="What I do" maxlength="200" value=${f.text} onInput=${e => draft.set({ text: e.target.value })} /><${Chips} label="It’s" value=${f.mark} options=${MARKS} onChange=${v => draft.set({ mark: v })} />
    <${ErrorNote} error=${save.error ?? up.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>
    ${!draft.dirty && html`<${Button} busy=${up.busy} onClick=${up.run}>Move up</${Button}>`}<${Remove} sure="Tap again to remove it" run=${async () => { await db.delete('scorecard', item.id); await close(); }}>Remove</${Remove}></form></${Sheet}>`;
}
