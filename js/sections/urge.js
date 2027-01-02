import { html, useState, useEffect, useStore, useLive, useAction, useAutosave, useDraft, Card, Button, LinkRow, Field, Chips, Sheet, Note, ErrorNote, Remove, intoView } from '../ui/kit.js';
import { useNow } from '../ui/day.js';
import { Locked, LockedPart } from '../ui/locked.js';
import { db } from '../core/db.js';
import { lock } from '../core/lock.js';
import { isDay, isTime, localTime, formatDay, addDays } from '../core/dates.js';
import { lifeDay } from '../core/prayer.js';
import { UserError, uid, plural } from '../core/util.js';
import { at } from '../logic/day.js';
import { BORED, RESULTS, PLACES, TRIGGERS, TIMER, isDaily, clean, timeLeft, clock, openUrge, suggest, needsHabit, resisted } from '../logic/habits.js';
import { useIdeas } from './ideas.js';

const breaking = habits => habits.filter(h => !isDaily(h) && !h.archived);
const begin = async habit => {
  const now = new Date(), all = await db.all('urges');
  if (!openUrge(all, now)) {
    const mine = breaking(await db.all('habits'));
    await db.put('urges', { id: uid(), date: lifeDay(now), startedAt: now.toISOString(), habitId: habit ?? (mine.length === 1 ? mine[0].id : null), place: '', trigger: '', strength: null, result: null });
  }
  location.hash = '#/habits/urge';
};

// One tap from Today: the timer is running before the next screen shows.
export function UrgeButton({ habit }) {
  const urges = useLive(() => db.all('urges'), ['urges']), [on, setOn] = useState(false), now = useNow(on ? 1000 : 15000), go = useAction(() => begin(habit));
  const open = urges && openUrge(urges, now), left = open && timeLeft(open, now);
  useEffect(() => setOn(!!left), [!!left]);
  return html`<${Button} kind="urge" icon="urge" busy=${go.busy} onClick=${go.run}>${open ? left ? `Back to your timer, ${clock(left)} left` : 'Log how that urge went' : 'I have an urge'}</${Button}><${ErrorNote} error=${go.error} />`;
}

export function Urge({ data, today }) {
  const now = new Date(), open = openUrge(data.urges, now), [over, setOver] = useState(null), ended = over && data.urges.find(u => u.id === over);
  if (open) return html`<${Ride} key=${open.id} urge=${open} data=${data} onDone=${setOver} />`;
  if (ended) return html`<${Ended} u=${ended} data=${data} today=${today} />`;
  return html`<p>Tap when an urge hits. You’ll see why you’re doing this, a 10-minute timer and something to do instead.</p><${UrgeButton} />
    <${Card} class="rows"><${LinkRow} to="habits/urges" title="Urges" detail="Everything you’ve logged" /></${Card}>`;
}

// The ten minutes. Everything you tap is saved as you go, so closing the app loses nothing. It opens without
// the passcode, so while it's locked it never names a habit, a swap or anything you've logged before.
function Ride({ urge, data, onDone }) {
  useStore(lock);
  const [u, setU] = useState(urge), now = useNow(1000), left = timeLeft(u, now), auto = useAutosave(v => db.putNow('urges', v)), mine = breaking(data.habits), h = mine.find(x => x.id === u.habitId);
  const vision = useLive(async () => (await db.get('settings', 'vision'))?.value ?? '', ['settings']), ideas = useIdeas('boredomMenu', BORED), [turn, setTurn] = useState(0);
  const set = patch => setU(v => { const n = { ...v, ...patch }; auto.change(n); return n; });
  const [ask, setAsk] = useState(false);
  // Giving in needs to say to what, so it asks there and then. One tap answers it.
  const end = useAction(async (result, habitId = u.habitId) => {
    if (needsHabit(data.habits, { result, habitId })) { setAsk(true); return; }
    auto.flush(); await db.putNow('urges', { ...u, habitId, result, endedAt: new Date().toISOString() }); onDone(u.id);
  });
  const drop = async () => { auto.flush(); await db.delete('urges', u.id); location.hash = '#/today'; };
  const [hide, setHide] = useState(lock.locked && typed(u)); useEffect(() => setHide(lock.locked && typed(u)), [lock.locked]); // typed before it locked
  const quick = ideas?.filter(i => i.minutes === 5) ?? [], idea = quick[turn % quick.length];
  return html`<section class="timer" role="timer" aria-label=${left ? `${clock(left)} left` : 'Ten minutes done'}><b>${clock(left)}</b><span>${left ? 'Wait this out. Decide when it ends.' : 'Ten minutes done. How is it now?'}</span><div class="bar"><div style=${{ width: `${(1 - left / TIMER) * 100}%` }}></div></div></section>
    ${vision !== undefined && (vision ? html`<p class="vision still">${vision}</p>` : html`<a class="btn" href="#/today">Write your vision on Today</a>`)}
    ${mine.length > 0 && !lock.locked && html`<${Card}><${Chips} label="What’s the pull?" value=${u.habitId} options=${mine.map(x => [x.id, x.name])} onChange=${v => set({ habitId: v === u.habitId ? null : v })} /></${Card}>`}
    <${Card} title="Do this instead">${h && !lock.locked && html`<p class="swap">${h.replacement || html`<span class="muted">No swap for this yet. Add one later under Replacement pairs.</span>`}</p>`}
      ${idea && html`<p class="idea">${idea.text}</p>`}<div class="pair">${quick.length > 1 ? html`<${Button} kind="small" onClick=${() => setTurn(turn + 1)}>Another idea</${Button}>` : html`<span></span>`}<a class="btn small" href="#/habits/bored">Boredom menu</a></div></${Card}>
    ${mine.length > 0 && lock.locked && !hide && html`<${LockedPart} text="Unlock to see your habits and swaps" what="your habits and swaps" />`}
    <${Card} title="Log it"><small>Started at ${localTime(new Date(u.startedAt))}</small>${hide && lock.locked ? html`<${LockedPart} text="Unlock to see what you logged" what="what you logged" />` : html`<${Details} f=${u} set=${set} urges=${lock.locked ? [] : data.urges} />`}</${Card}>
    <${Card} title="How did it end?"><div class="stack">${RESULTS.map(([v, t]) => html`<${Button} key=${v} kind=${v === 'gave' ? '' : 'main'} busy=${end.busy} onClick=${() => end.run(v)}>${t}</${Button}>`)}</div>
      ${ask && html`<div role="alert" ref=${intoView}><${Locked} what="your habits, to say which one" suggest=${false}><${Chips} label="Which one did you give in to?" value=${null} options=${mine.map(x => [x.id, x.name])} onChange=${v => end.run('gave', v)} /></${Locked}></div>`}<${ErrorNote} error=${end.error} /></${Card}>
    <${Remove} kind="" sure="Tap again to remove it" run=${drop}>Started by mistake</${Remove}>`;
}

const typed = u => !!(u.place || u.trigger || u.strength);

// Place, trigger and strength. Tap a suggestion or type your own.
const Details = ({ f, set, urges }) => html`${[['place', 'Place', PLACES], ['trigger', 'Trigger', TRIGGERS]].map(([k, label, start]) => html`<div key=${k} class="stack"><${Field} label=${label} maxlength="100" value=${f[k]} onInput=${e => set({ [k]: e.target.value })} />
    <div class="chips" role="group" aria-label=${`${label} suggestions`}>${suggest(urges.filter(u => u.id !== f.id), k, start).map(t => html`<button type="button" key=${t} aria-pressed=${t === f[k] ? 'true' : 'false'} onClick=${() => set({ [k]: t === f[k] ? '' : t })}>${t}</button>`)}</div></div>`)}
  <div class="field"><span class="label">Strength</span><div class="scale" role="group" aria-label="Strength">${[1, 2, 3, 4, 5].map(n => html`<button type="button" key=${n} aria-pressed=${n === f.strength ? 'true' : 'false'} aria-label=${`Strength ${n} of 5`} onClick=${() => set({ strength: n === f.strength ? null : n })}>${n}</button>`)}</div><div class="between"><small>Faint</small><small>Very strong</small></div></div>`;

function Ended({ u, data, today }) {
  useStore(lock);
  const h = !lock.locked && data.habits.find(x => x.id === u.habitId), c = h && clean(h, data.urges, today), r = resisted(data.urges);
  return html`<${Note} tone=${u.result === 'gave' ? 'warn' : 'good'} title=${u.result === 'gave' ? 'Logged. One slip, not two.' : 'You beat that one'}>${u.result === 'gave' ? 'What would have made it harder? Add that to the habit’s four laws while it’s fresh.' : lock.locked ? 'It’s saved.' : `${r.beat} of ${plural(r.all, 'urge')} beaten so far.`}</${Note}>
    ${c && !c.before && html`<${Card} title=${h.name}><div class="week three">${[['Current', c.current], ['Best', c.best], ['Total', c.total]].map(([t, n]) => html`<div key=${t}><b>${n}</b><small>${t}</small></div>`)}</div><p class="muted">Clean days</p></${Card}>`}
    ${h && html`<a class="btn" href=${`#/habits/habit/${h.id}`}>Open ${h.name}</a>`}<a class="btn main" href="#/today">Back to Today</a>`;
}

// ---- everything logged ----
const when = (u, today) => `${u.date === today ? 'Today' : u.date === addDays(today, -1) ? 'Yesterday' : formatDay(u.date, { weekday: 'short', day: 'numeric', month: 'short' })}, ${localTime(new Date(u.startedAt))}`;
export const UrgeRow = ({ u, today, name, onOpen }) => html`<button type="button" class="row" onClick=${onOpen}><span class="row-text"><b>${when(u, today)}</b><small>${[name, u.place, u.trigger, u.strength && `strength ${u.strength}`].filter(Boolean).join(', ') || 'No details'}</small></span>
  <span class=${`badge ${u.result === 'gave' ? 'weak' : u.result ? 'strong' : 'okay'}`}>${{ passed: 'Passed', swapped: 'Swapped', gave: 'Gave in' }[u.result] ?? 'Not finished'}</span></button>`;

export function Urges({ data, today }) {
  const [edit, setEdit] = useState(undefined), [many, setMany] = useState(50), list = [...data.urges].sort((a, b) => b.startedAt.localeCompare(a.startedAt)), week = resisted(list.filter(u => u.date > addDays(today, -7))), all = resisted(list);
  return html`${list.length > 0 && html`<${Card}><div class="week two"><div><b>${week.beat} of ${week.all}</b><small>beaten in 7 days</small></div><div><b>${all.beat} of ${all.all}</b><small>beaten overall</small></div></div></${Card}>`}
    <${Button} icon="plus" onClick=${() => setEdit(null)}>Log an earlier one</${Button}>
    ${list.length ? html`<${Card} class="rows">${list.slice(0, many).map(u => html`<${UrgeRow} key=${u.id} u=${u} today=${today} name=${data.habits.find(h => h.id === u.habitId)?.name} onOpen=${() => setEdit(u)} />`)}</${Card}>` : html`<p class="muted">Nothing logged yet. Urges show here with the time, place and trigger, so you can spot what sets them off.</p>`}
    ${list.length > many && html`<${Button} onClick=${() => setMany(many + 50)}>Show more</${Button}>`}
    ${edit !== undefined && html`<${UrgeSheet} key=${edit?.id ?? 'new'} urge=${edit} data=${data} today=${today} onClose=${() => setEdit(undefined)} />`}`;
}

// Log one from earlier, log a slip (`slip` is the habit), or fix an old one.
export function UrgeSheet({ urge, slip, data, today, onClose }) {
  const draft = useDraft(urge ? `urge.${urge.id}` : `urge.new${slip ?? ''}`, urge ? { ...urge, time: localTime(new Date(urge.startedAt)) } : { id: uid(), date: today, time: localTime(), habitId: slip ?? null, place: '', trigger: '', strength: null, result: slip ? 'gave' : null });
  const f = draft.form, close = async () => { await draft.clear(); onClose(); }, [sure, setSure] = useState(false), habits = data.habits.filter(h => !isDaily(h) && (!h.archived || h.id === f?.habitId));
  const save = useAction(async () => {
    if (!isDay(f.date) || f.date > lifeDay()) throw new UserError('Choose today or an earlier day.');
    if (!isTime(f.time)) throw new UserError('Choose a time.');
    if (!f.result) throw new UserError('Choose how it ended.');
    if (needsHabit(data.habits, f)) throw new UserError('Choose the habit you gave in to.');
    // Before 03:00 is still the night of that day. An untouched time keeps its exact moment.
    const same = urge && urge.date === f.date && localTime(new Date(urge.startedAt)) === f.time, startedAt = same ? urge.startedAt : at(f.time < '03:00' ? addDays(f.date, 1) : f.date, f.time).toISOString();
    await db.update('urges', f.id, old => ({ ...old, date: f.date, startedAt, habitId: f.habitId, place: f.place.trim(), trigger: f.trigger.trim(), strength: f.strength, result: f.result })); await close();
  });
  const del = useAction(async () => { if (!sure) { setSure(true); return; } await db.delete('urges', urge.id); await close(); });
  if (!f) return null;
  return html`<${Sheet} title=${urge ? 'Edit' : slip ? 'Log a slip' : 'Log an urge'} draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <div class="pair"><${Field} label="Day" type="date" value=${f.date} onInput=${e => draft.set({ date: e.target.value })} /><${Field} label="Time" type="time" value=${f.time} onInput=${e => draft.set({ time: e.target.value })} /></div>
    ${habits.length > 0 && html`<${Chips} label=${f.result === 'gave' ? 'Habit you gave in to' : 'Habit'} value=${f.habitId} options=${habits.map(h => [h.id, h.name])} onChange=${v => draft.set({ habitId: v === f.habitId ? null : v })} />`}
    <${Details} f=${f} set=${draft.set} urges=${data.urges} /><${Chips} label="How did it end?" value=${f.result} options=${RESULTS} onChange=${v => draft.set({ result: v })} />
    <${ErrorNote} error=${save.error ?? del.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>
    ${urge && html`<${Button} kind="danger" busy=${del.busy} onClick=${del.run}>${sure ? 'Tap again to delete' : 'Delete'}</${Button}>`}</form></${Sheet}>`;
}
