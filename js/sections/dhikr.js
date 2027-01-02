import { html, useState, useEffect, useRef, useLive, useAction, useDraft, useWrites, Page, Card, Button, Field, Area, Chips, Sheet, Note, ErrorNote, Tick, Icon, Remove } from '../ui/kit.js';
import { Arabic, Sources, ListEditor, useList } from '../ui/text.js';
import { db, req } from '../core/db.js';
import { isDay, formatDay, mondayOf, addDays } from '../core/dates.js';
import { UserError, uid, plural } from '../core/util.js';
import { dayName } from '../logic/tasks.js';
import { PRAYERS } from '../logic/day.js';
import { SETS, getSet, dhikrId, nextItem, doneItems, FRIDAY, SUNNAHS, weekSunnah, LEARN, learned, FAST_KINDS, covers, fastsOwed, current, fastDay } from '../logic/dhikr.js';

const back = { to: 'deen', label: 'Deen' };
// One-a-day ticks that only add to the score. `value` can be worked out from the last one.
export const tickItem = (day, item, value) => db.update('ticks', `${day}|${item}`, old => ({ ...old, date: day, item, value: typeof value === 'function' ? value(old?.value ?? 0) : value }));
const tapped = counts => Object.values(counts ?? {}).some(n => n > 0);

// Progress for the day: five circles for after salah, then the other sets.
export function DhikrCard({ d }) {
  const state = s => { const c = d?.dhikr[s.id]; return [c ? doneItems(s, c) : 0, s.items.length, tapped(c)]; };
  return html`<${Card}><div class="between"><h2>Dhikr</h2><small>After salah</small></div>
    <div class="salah">${PRAYERS.map(([id, name]) => { const s = getSet(id), [n, of, some] = state(s); return html`<a key=${id} href=${`#/deen/dhikr/${id}`} class=${n === of ? 'ontime' : some ? 'madeup' : ''} aria-label=${`Dhikr after ${name}, ${n} of ${of}`}><span class="dot"><${Icon} name=${n === of ? 'tick' : ''} /></span>${name}<small>${n} of ${of}</small></a>`; })}</div>
    <div>${SETS.slice(5).map(s => { const [n, of] = state(s); return html`<a class="row" key=${s.id} href=${`#/deen/dhikr/${s.id}`}><span class="row-text"><b>${s.title}</b></span><span class=${`value ${n === of ? 'good' : ''}`}>${n} of ${of}</span><${Icon} name="chevron" /></a>`; })}</div></${Card}>`;
}

export function Dhikr({ id, today }) {
  const set = getSet(id) ?? getSet('any'), [day, setDay] = useState(today);
  return html`<${Page} title=${set.title} back=${back}><${Counter} key=${`${day}|${set.id}`} set=${set} day=${day} today=${today} move=${() => setDay(today)} /></${Page}>`;
}

// The big button counts for whatever is highlighted and moves on at each target, so
// you can go through a set without looking. Every tap counts, however quick: the
// count is kept here and saved like typing is, so closing the app mid-save loses none.
// If the day changes while you're in the middle of one, it's finished on its own day.
const OPEN = 30 * 60000;
function Counter({ set, day, today, move }) {
  const id = dhikrId(day, set.id), s = useRef({ counts: {}, pick: null, trail: [] }).current, [ready, setReady] = useState(false), [, draw] = useState(0), { go, error } = useWrites(), [sure, setSure] = useState(false), [stay, setStay] = useState(false);
  useEffect(() => { let live = true; db.get('ticks', id).then(old => { if (!live) return; s.counts = { ...old?.counts }; s.from = old?.createdAt ?? new Date().toISOString(); setReady(true); }); return () => { live = false; }; }, []);
  useEffect(() => { if (day === today) return; if (day < today && s.last && Date.now() - s.last < OPEN && nextItem(set, s.counts)) setStay(true); else move(); }, [today]);
  const save = () => { s.last = Date.now(); draw(x => x + 1); go(db.putNow('ticks', { id, date: day, item: `dhikr|${set.id}`, value: 1, counts: { ...s.counts }, createdAt: s.from })); };
  const at = () => set.items.find(i => i.id === s.pick) ?? nextItem(set, s.counts);
  const tap = () => {
    const i = at(); if (!i) return;
    const n = s.counts[i.id] = (s.counts[i.id] ?? 0) + 1;
    s.trail.push(i.id); if (n === i.n) s.pick = null;
    setSure(false); save();
  };
  const undo = () => {
    const item = s.trail.pop() ?? [...set.items].reverse().find(i => s.counts[i.id] > 0)?.id; if (!item) return;
    s.counts[item]--; s.pick = item; save();
  };
  const again = () => { if (!sure) { setSure(true); return; } setSure(false); s.counts = {}; s.pick = null; s.trail = []; save(); };
  if (!ready) return null;
  const now = at(), n = now ? s.counts[now.id] ?? 0 : 0;
  return html`${stay && html`<${Note} title="These taps still count for yesterday" actions=${html`<${Button} kind="small" onClick=${move}>Start today’s</${Button}>`}>A new day has started. Finish this one first if you like.</${Note}>`}
    ${now ? html`<${Card}><h2>${now.name}</h2>${now.hint && html`<p class="muted">${now.hint}</p>`}${now.text.length === 1 ? html`<${Arabic} id=${now.text[0]} also=${now.from} label=${now.n > 1 ? 'Count' : 'Practice'} />` : html`${now.text.map(t => html`<${Arabic} key=${t} id=${t} />`)}<${Sources} refs=${now.from} label=${now.n > 1 ? 'Count' : 'Practice'} />`}</${Card}>` : html`<${Card}><p class="good-text">All done. Tap one below to count more.</p></${Card}>`}
    <${ErrorNote} error=${error} />
    <${Card} class="rows">${set.items.map(i => { const c = s.counts[i.id] ?? 0; return html`<button type="button" class=${`row ${i === now ? 'picked' : ''}`} key=${i.id} aria-pressed=${i === now ? 'true' : 'false'} onClick=${() => { s.pick = i.id; draw(x => x + 1); }}><span class="row-text">${i.name}</span><span class=${`value ${c >= i.n ? 'good' : ''}`}>${c} of ${i.n}</span></button>`; })}</${Card}>
    <div class="pair"><${Button} disabled=${!tapped(s.counts)} onClick=${undo}>Undo last tap</${Button}><${Button} disabled=${!tapped(s.counts)} onClick=${again}>${sure ? 'Tap again to clear' : 'Start again'}</${Button}></div>
    <div class="counter-bar"><button type="button" class="counter" disabled=${!now} onClick=${tap}>${now ? html`<b>${n}</b><span>of ${now.n}, ${now.name}</span>` : html`<b><${Icon} name="tick" /></b><span>Done</span>`}</button></div>`;
}

export function FridayCard({ d, day }) {
  const { go, error } = useWrites();
  return html`<${Card} title="Friday"><div>${FRIDAY.map(([item, label]) => html`<${Tick} key=${item} label=${label} on=${d?.extra.has(item)} onChange=${on => go(tickItem(day, item, on ? 1 : 0))} />`)}</div><${ErrorNote} error=${error} /></${Card}>`;
}

// ---- one new Sunnah a week ----
const weekOf = day => useLive(async () => { const weeks = (await db.all('weeklyFocus')).filter(w => w.id === w.date); // the week's trait is in Mind
  return { weeks, days: (await db.between('ticks', mondayOf(day), addDays(mondayOf(day), 6))).filter(t => t.item === 'focus' && t.value).length }; }, ['weeklyFocus', 'ticks'], [day]);
const choose = (monday, s) => db.update('weeklyFocus', monday, old => ({ ...old, date: monday, focusId: s.focusId ?? s.id, text: s.text, from: s.from ?? null }));
export function SunnahCard({ d, day }) {
  const list = useList('sunnahs', SUNNAHS), w = weekOf(day), { go, error } = useWrites(), monday = mondayOf(day);
  if (!list || !w) return null;
  const s = weekSunnah(list, w.weeks, monday);
  // The week keeps the one it started with, even if the list changes later.
  const tick = on => go(db.tx(['weeklyFocus', 'ticks'], 'readwrite', async t => {
    await db.change(t, 'weeklyFocus', monday, old => old ? null : { date: monday, focusId: s.focusId, text: s.text, from: s.from });
    await db.change(t, 'ticks', `${day}|focus`, old => ({ ...old, date: day, item: 'focus', value: on ? 1 : 0 }));
  }));
  return html`<${Card}><div class="between"><h2>Sunnah this week</h2><a class="link" href="#/deen/sunnah">Change</a></div>
    ${s ? html`<${Tick} label=${s.text} detail=${`${plural(w.days, 'day')} this week`} on=${d?.extra.has('focus')} onChange=${tick} />${s.from && html`<${Sources} refs=${[s.from]} />`}` : html`<p class="muted">Your list is empty. Add one to start.</p>`}
    <${ErrorNote} error=${error} /></${Card}>`;
}
export function SunnahPage({ today }) {
  const list = useList('sunnahs', SUNNAHS), w = weekOf(today), { go, error } = useWrites(), monday = mondayOf(today);
  if (!list || !w) return null;
  const s = weekSunnah(list, w.weeks, monday), past = w.weeks.filter(x => x.id < monday).sort((a, b) => b.id.localeCompare(a.id));
  return html`<${Card}><${Chips} label="This week" value=${s?.focusId} options=${list.map(i => [i.id, i.text])} onChange=${v => go(choose(monday, list.find(i => i.id === v)))} /><${ErrorNote} error=${error} /></${Card}>
    <h2>Your list</h2><${ListEditor} id="sunnahs" start=${SUNNAHS} label="Add a Sunnah" empty="Nothing on your list yet." />
    <p class="muted">The starter ones are short summaries. Open one for its hadith.</p>
    ${past.length > 0 && html`<h2>Earlier weeks</h2><${Card} class="rows">${past.slice(0, 30).map(x => html`<div class="row" key=${x.id}><span class="row-text">${x.text}<small>Week of ${formatDay(x.id, { day: 'numeric', month: 'short' })}</small></span></div>`)}</${Card}>`}`;
}

// ---- knowledge: 3 x 20 minutes a week ----
export function Knowledge({ today }) {
  const logs = useLive(() => db.all('knowledgeLog'), ['knowledgeLog']), [edit, setEdit] = useState(undefined), [many, setMany] = useState(20);
  if (!logs) return null;
  const n = learned(logs, mondayOf(today)), list = [...logs].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  return html`<${Card}><div class="between"><h2>This week</h2><small class=${n >= LEARN.times ? 'good-text' : ''}>${n} of ${LEARN.times} sessions</small></div><div class="bar"><div style=${{ width: `${Math.min(100, n / LEARN.times * 100)}%` }}></div></div>
      <p class="muted">A session is ${LEARN.minutes} minutes or more.</p><${Button} kind="main" icon="plus" onClick=${() => setEdit(null)}>Log a session</${Button}></${Card}>
    ${list.length > 0 && html`<${Card} class="rows">${list.slice(0, many).map(l => html`<button type="button" class="row" key=${l.id} onClick=${() => setEdit(l)}><span class="row-text"><b>${l.topic}</b><small>${dayName(l.date, today)}, ${l.minutes} min${l.willDo ? `. Will do: ${l.willDo}` : ''}</small></span><${Icon} name="chevron" /></button>`)}</${Card}>`}
    ${list.length > many && html`<${Button} onClick=${() => setMany(many + 20)}>Show more</${Button}>`}
    ${edit !== undefined && html`<${LearnSheet} key=${edit?.id ?? 'new'} log=${edit} today=${today} onClose=${() => setEdit(undefined)} />`}`;
}
function LearnSheet({ log, today, onClose }) {
  const draft = useDraft(log ? `learn.${log.id}` : 'learn.new', log ? { id: log.id, date: log.date, topic: log.topic, minutes: String(log.minutes), learnt: log.learnt, willDo: log.willDo } : { id: uid(), date: today, topic: '', minutes: String(LEARN.minutes), learnt: '', willDo: '' });
  const f = draft.form, close = async () => { await draft.clear(); onClose(); };
  const save = useAction(async () => {
    const r = { date: f.date, topic: f.topic.trim(), minutes: Number(f.minutes), learnt: f.learnt.trim(), willDo: f.willDo.trim() };
    if (!r.topic) throw new UserError('Write what you studied.');
    if (!(Number.isInteger(r.minutes) && r.minutes > 0 && r.minutes <= 1440)) throw new UserError('Minutes should be a whole number.');
    if (!r.learnt) throw new UserError('Write one thing you learnt.');
    if (!isDay(r.date) || r.date > today) throw new UserError('Choose today or an earlier day.');
    await db.tx(['knowledgeLog', 'notes'], 'readwrite', async t => {
      await db.change(t, 'knowledgeLog', f.id, old => ({ ...old, ...r }));
      await db.change(t, 'notes', `knowledge|${f.id}`, old => ({ ...old, date: r.date, section: 'Knowledge', text: [r.topic, `Learnt: ${r.learnt}`, r.willDo && `Will do: ${r.willDo}`].filter(Boolean).join('\n') }));
    });
    await close();
  });
  const del = async () => { await db.tx(['knowledgeLog', 'notes'], 'readwrite', async t => { await req(t.objectStore('knowledgeLog').delete(log.id)); await req(t.objectStore('notes').delete(`knowledge|${log.id}`)); }); await close(); };
  if (!f) return null;
  const on = k => e => draft.set({ [k]: e.target.value });
  return html`<${Sheet} title=${log ? 'Edit session' : 'Log a session'} draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="What you studied" hint="A book, lecture or class" maxlength="200" value=${f.topic} onInput=${on('topic')} />
    <${Field} label="Minutes" inputmode="numeric" value=${f.minutes} onInput=${on('minutes')} />
    <${Area} label="What I learnt" value=${f.learnt} onValue=${v => draft.set({ learnt: v })} /><${Area} label="What I will do (optional)" value=${f.willDo} onValue=${v => draft.set({ willDo: v })} />
    <${Field} label="Day" type="date" max=${today} value=${f.date} onInput=${on('date')} />
    <${ErrorNote} error=${save.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>${log && html`<${Remove} run=${del} />`}<p class="muted">Sessions also show in your journal on that day.</p></form></${Sheet}>`;
}

// ---- fasting log ----
const short = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' };
const MISSED = ['Unwell', 'Travelling', 'Other'];
export const setFast = (day, patch) => db.update('fasts', day, old => ({ reason: '', notes: '', for: null, ...old, date: day, ...patch }));
export const FastReason = ({ fast, go }) => html`<${Chips} label="Why was it missed?" value=${fast.reason} options=${MISSED.map(r => [r, r])} onChange=${v => go(setFast(fast.date, { reason: v === fast.reason ? '' : v }))} />`;
export function Fasting({ today }) {
  const all = useLive(async () => ({ fasts: await db.all('fasts'), seasons: await db.all('seasons') }), ['fasts', 'seasons']), [edit, setEdit] = useState(undefined), [many, setMany] = useState(30), { go, error } = useWrites();
  if (!all) return null;
  const owed = fastsOwed(all.fasts), pays = covers(all.fasts), list = [...all.fasts].sort((a, b) => b.date.localeCompare(a.date)), year = list.filter(f => f.status === 'fasted' && f.date.slice(0, 4) === today.slice(0, 4)).length;
  const now = all.fasts.find(f => f.date === today);
  return html`<${ErrorNote} error=${error} /><${Card}><div class="between"><h2>${plural(year, 'fast')} this year</h2></div>
      ${owed.length > 0 && html`<p class="warn-text">${plural(owed.length, 'Ramadan fast')} to make up. Oldest: ${formatDay(owed[0].date, short)}</p>
        ${!now && html`<${Button} kind="main" onClick=${() => go(setFast(today, { status: 'fasted', kind: 'makeup', for: owed[0].date }))}>I’m making one up today</${Button}>`}`}
      <${Button} kind=${owed.length && !now ? '' : 'main'} icon="plus" onClick=${() => setEdit(null)}>Log a fast</${Button}></${Card}>
    ${list.length > 0 ? html`<${Card} class="rows">${list.slice(0, many).map(f => html`<button type="button" class="row" key=${f.id} onClick=${() => setEdit(f)}><span class="row-text"><b>${formatDay(f.date, short)}</b><small>${[FAST_KINDS.find(([k]) => k === f.kind)?.[1], pays.has(f.date) && `for ${formatDay(pays.get(f.date), { day: 'numeric', month: 'short' })}`, f.reason, f.notes].filter(Boolean).join(', ')}</small></span><span class=${`value ${f.status === 'fasted' ? 'good' : owed.includes(f) ? 'warn' : ''}`}>${f.status === 'fasted' ? 'Fasted' : owed.includes(f) ? 'Missed' : 'Made up'}</span></button>`)}</${Card}>` : html`<p class="muted">No fasts logged yet.</p>`}
    ${list.length > many && html`<${Button} onClick=${() => setMany(many + 30)}>Show more</${Button}>`}
    ${edit !== undefined && html`<${FastSheet} key=${edit?.id ?? 'new'} fast=${edit} fasts=${all.fasts} seasons=${all.seasons} today=${today} onClose=${() => setEdit(undefined)} />`}`;
}
function FastSheet({ fast, fasts, seasons, today, onClose }) {
  const kindFor = d => { const s = isDay(d) && current(seasons, 'ramadan', d); return s && fastDay(s, d) ? 'ramadan' : 'sunnah'; };
  const draft = useDraft(fast ? `fast.${fast.id}` : 'fast.new', fast ? { date: fast.date, status: fast.status, kind: fast.kind, notes: fast.notes ?? '' } : { date: today, status: 'fasted', kind: kindFor(today), notes: '' });
  const f = draft.form, close = async () => { await draft.clear(); onClose(); }, [sure, setSure] = useState(false);
  const save = useAction(async () => {
    if (!isDay(f.date) || f.date > today) throw new UserError('Choose today or an earlier day.');
    if (!fast && fasts.some(x => x.date === f.date)) throw new UserError('That day is already logged. Tap it in the list to change it.');
    // A make-up fast covers the oldest one still owed.
    const now = { date: f.date, status: f.status, kind: f.kind, for: fast?.for ?? null }, pays = covers([...fasts.filter(x => x.date !== f.date), now]).get(f.date) ?? null;
    await setFast(f.date, { status: f.status, kind: f.status === 'missed' && f.kind !== 'ramadan' ? 'ramadan' : f.kind, notes: f.notes.trim(), for: pays }); await close();
  });
  const del = useAction(async () => { if (!sure) { setSure(true); return; } await db.delete('fasts', fast.id); await close(); });
  if (!f) return null;
  return html`<${Sheet} title=${fast ? formatDay(fast.date) : 'Log a fast'} draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    ${!fast && html`<${Field} label="Day" type="date" max=${today} value=${f.date} onInput=${e => draft.set({ date: e.target.value, kind: kindFor(e.target.value) })} />`}
    <${Chips} label="Did you fast?" value=${f.status} options=${[['fasted', 'Fasted'], ['missed', 'Missed a Ramadan fast']]} onChange=${v => draft.set({ status: v })} />
    ${f.status === 'fasted' ? html`<${Chips} label="Kind" value=${f.kind} options=${FAST_KINDS} onChange=${v => draft.set({ kind: v })} />` : html`<p class="muted">It goes on your list to make up.</p>`}
    <${Field} label="Note (optional)" maxlength="200" value=${f.notes} onInput=${e => draft.set({ notes: e.target.value })} />
    <${ErrorNote} error=${save.error ?? del.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>
    ${fast && html`<${Button} kind="danger" busy=${del.busy} onClick=${del.run}>${sure ? 'Tap again to delete' : 'Delete'}</${Button}>`}</form></${Sheet}>`;
}
