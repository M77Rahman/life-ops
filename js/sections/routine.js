import { html, useState, useLive, useStore, useAction, useDraft, useWrites, Page, Card, Button, LinkRow, Field, Chips, Sheet, Note, ErrorNote, Tick, Icon, Remove } from '../ui/kit.js';
import { useDay, useNow } from '../ui/day.js';
import { ListEditor, useList } from '../ui/text.js';
import { db } from '../core/db.js';
import { addDays, isTime, localDay, localTime, formatDay } from '../core/dates.js';
import { prayer, showTime, onLondonTime } from '../core/prayer.js';
import { UserError, uid, plural } from '../core/util.js';
import { dayName } from '../logic/tasks.js';
import { prayed } from '../logic/deen.js';
import { getSet, nextItem } from '../logic/dhikr.js';
import { TIMES, NIGHT, readTimes, wake, night, nightItem, fromTemplate, changedByHand, withTimes, nightOf, upDay, inBed, hours, averageNights, averageClock, clockAt, sleepTimes, moment } from '../logic/routine.js';
import { BlockFields, checkBlocks, KINDS } from './blocks.js';
import { useStretch, setStretch } from './stretch.js';

const back = { to: 'routine', label: 'Routine' };
export function Routine({ page, sub }) {
  const today = useDay();
  if (page === 'checklist') return sub === 'edit' ? html`<${Page} title="Edit checklist" back=${{ to: 'routine/checklist', label: 'Night checklist' }}><${ListEditor} id="nightList" start=${NIGHT} label="Add a step" empty="Nothing yet. Add what gets you to bed on time." /></${Page}>`
    : html`<${Page} title="Night checklist" back=${back}><${Checklist} key=${today} today=${today} /></${Page}>`;
  if (page === 'templates') return html`<${Page} title="Day templates" back=${back}><${Templates} /></${Page}>`;
  if (page === 'template') return html`<${Page} title=${sub === 'new' ? 'New template' : 'Edit template'} back=${{ to: 'routine/templates', label: 'Day templates' }}><${TemplateEdit} key=${sub} id=${sub} today=${today} /></${Page}>`;
  if (page === 'sleep') return html`<${Page} title="Sleep" back=${back}><${Nights} /></${Page}>`;
  if (page === 'times') return html`<${Page} title="Wake and sleep times" back=${back}><${TimesForm} /></${Page}>`;
  return html`<${Page} title="Routine" back=${{ to: 'more', label: 'More' }}><${SleepCard} /><${Tomorrow} today=${today} /><${NightCard} today=${today} />
    <${Card} class="rows"><${LinkRow} to="routine/templates" title="Day templates" detail="Work shifts and days off" /><${LinkRow} to="routine/sleep" title="Sleep" detail="Every night, and your average" /><${LinkRow} to="routine/times" title="Wake and sleep times" detail="Before sunrise, earliest, checklist" /></${Card}></${Page}>`;
}

const useTimes = () => useLive(async () => readTimes((await db.get('settings', 'routine'))?.value), ['settings']);
const useSleep = () => useLive(() => db.all('sleep'), ['sleep']);
const useDayPlan = day => useLive(async () => { const [p, t] = await Promise.all([db.get('dayPlans', day), db.all('templates')]); return { plan: withTimes(p ?? null, t), templates: t.sort((a, b) => a.name.localeCompare(b.name)) }; }, ['dayPlans', 'templates'], [day]);

// A second tap never moves a time already logged.
const goToBed = () => { const now = new Date(), id = nightOf(now); return db.update('sleep', id, old => old?.bed ? old : { up: null, ...old, date: id, bed: now.toISOString() }); };
const getUp = async () => { const now = new Date(), id = upDay(await db.all('sleep'), now); return db.update('sleep', id, old => old?.up ? old : { bed: null, ...old, date: id, up: now.toISOString() }); };
const clockOf = iso => iso ? localTime(new Date(iso)) : '–';
const wakeText = w => w.fajr ? `${w.fajr} for Fajr, then up at ${w.up}` : `Up at ${w.up}`;
const wakeWhy = (w, times, name) => w.fajr ? `${times.beforeSunrise} minutes before sunrise (${w.sunrise}) is early, so pray Fajr, sleep again and get up at ${w.up}${w.must ? `, when ${name} needs you up` : ''}.` : w.must ? `${name} needs you up by then. Sunrise is ${w.sunrise}.` : `${times.beforeSunrise} minutes before sunrise, ${w.sunrise}.`;

// "I'm up" and "Going to sleep", with last night's hours.
function SleepCard() {
  const now = useNow(), sleep = useSleep(), up = useAction(getUp), bed = useAction(goToBed), [edit, setEdit] = useState(null);
  if (!sleep) return null;
  const today = localDay(now), last = sleep.find(s => s.id === today), tonight = sleep.find(s => s.id === nightOf(now) && s.bed && !s.up), ms = inBed(last), avg = averageNights(sleep, today), before = averageNights(sleep, addDays(today, -7));
  const canUp = tonight || !last?.up, canBed = !tonight && !(nightOf(now) === today && last?.up);
  return html`<${Card}><div class="between"><h2>Sleep</h2>${last && html`<button type="button" class="link" onClick=${() => setEdit(today)}>Change</button>`}</div>
    ${ms ? html`<p class="big">${hours(ms)}</p>` : ''}<p class="muted">${last && (last.bed || last.up) && !(tonight && tonight.id === today && !last.up) ? `In bed from ${clockOf(last.bed)} to ${clockOf(last.up)}${ms ? '' : '. Add the missing time to see your hours'}.` : tonight ? `Going to sleep at ${clockOf(tonight.bed)}. Tap I’m up in the morning.` : 'Tap one button at night and one in the morning.'}</p>
    <div class="pair"><${Button} kind=${canUp && !canBed ? 'main' : ''} disabled=${!canUp} busy=${up.busy} onClick=${up.run}>I’m up</${Button}><${Button} disabled=${!canBed} busy=${bed.busy} onClick=${bed.run}>Going to sleep</${Button}></div><${ErrorNote} error=${up.error ?? bed.error} />
    ${avg.ms && html`<p>Last 7 nights: <b>${hours(avg.ms)}</b> in bed on average${avg.nights < 7 ? `, from ${plural(avg.nights, 'night')}` : ''}.${before.ms ? html` <span class="muted">The 7 before: ${hours(before.ms)}.</span>` : ''}</p>`}
    ${edit && html`<${SleepSheet} key=${edit} date=${edit} row=${sleep.find(s => s.id === edit)} onClose=${() => setEdit(null)} />`}</${Card}>`;
}

// Sets a day from a template, or clears it. The Sunday review uses these too.
export const setDay = async (day, t) => { await db.update('dayPlans', day, old => ({ ...old, ...fromTemplate(t), date: day })); await db.delete('meta', `draft.blocks.${day}`); };
export const clearDay = async day => { await db.delete('dayPlans', day); await db.delete('meta', `draft.blocks.${day}`); };
// What a template would wipe on that day: blocks you changed by hand, or changes you haven't saved yet.
export const wouldLose = async (day, plan, templates, whose = 'that day’s') => await db.get('meta', `draft.blocks.${day}`) ? `started changing ${whose} blocks and haven’t saved them` : changedByHand(plan, templates) ? `changed ${whose} blocks yourself` : null;
// One tap sets tomorrow from a template. It asks first only if that would lose something.
export function Tomorrow({ today }) {
  const day = addDays(today, 1), data = useDayPlan(day), times = useTimes(), { settings } = useStore(prayer), [ask, setAsk] = useState(null);
  const set = useAction(async t => { await setDay(day, t); setAsk(null); });
  const tap = useAction(async t => { const why = await wouldLose(day, data.plan, data.templates, 'tomorrow’s'); if (why) setAsk({ t, why }); else await set.run(t); });
  if (!data || !times) return null;
  const { plan, templates } = data, w = wake(day, plan, times, settings);
  return html`<${Card}><div class="between"><h2>Tomorrow</h2><small>${formatDay(day, { weekday: 'long', day: 'numeric', month: 'short' })}</small></div>
    ${templates.length ? html`<div class="chips" role="group" aria-label="Set tomorrow">${templates.map(t => html`<button type="button" key=${t.id} aria-pressed=${plan?.templateId === t.id ? 'true' : 'false'} onClick=${() => tap.run(t)}>${t.name}</button>`)}</div>`
      : html`<p class="muted">Make a template for each kind of day, like a work shift or a day off. Then tomorrow takes one tap.</p><a class="btn main" href="#/routine/template/new">Add a template</a>`}
    ${ask && html`<${Note} tone="warn" title=${`Use ${ask.t.name}?`} actions=${html`<${Button} kind="small main" busy=${set.busy} onClick=${() => set.run(ask.t)}>Replace</${Button}><${Button} kind="small" onClick=${() => setAsk(null)}>Keep mine</${Button}>`}>You’ve ${ask.why}. This replaces them.</${Note}>`}
    <p><b>${wakeText(w)}</b></p><p class="muted">${wakeWhy(w, times, plan?.templateName || 'Tomorrow')}</p>
    ${!onLondonTime() && html`<p class="muted">Your phone isn’t on UK time. Sunrise and Fajr here are for London.</p>`}
    ${plan?.blocks.length > 0 && html`<a class="link" href=${`#/today/blocks/${day}`}>${plural(plan.blocks.length, 'block')}. Change them</a>`}<${ErrorNote} error=${set.error ?? tap.error} /></${Card}>`;
}

// ---- night checklist ----
// Isha and the sleep adhkar tick themselves from what's logged in Deen. The stretch is the
// same tick as in Body, and isn't here if you stretch in the morning.
function useNight(today) {
  const list = useList('nightList', NIGHT), times = useTimes(), stretch = useStretch(today), { settings } = useStore(prayer);
  const log = useLive(async () => { const [ticks, salah] = await Promise.all([db.between('ticks', today, today), db.between('salah', today, today)]); return { ticks: new Map(ticks.map(t => [t.item, t])), salah: new Map(salah.map(s => [s.prayer, s])) }; }, ['ticks', 'salah'], [today]);
  if (!list || !times || !log || !stretch) return null;
  const auto = { pray: prayed(log.salah.get('isha')), adhkar: !nextItem(getSet('sleep'), log.ticks.get('dhikr|sleep')?.counts) };
  const steps = list.filter(i => i.id !== 'stretch' || stretch.when === 'night').map(i => ({ ...i, auto: !!auto[i.id], on: i.id === 'stretch' ? stretch.today : !!auto[i.id] || !!log.ticks.get(nightItem(i.id))?.value }));
  return { steps, done: steps.filter(s => s.on).length, times, witr: log.salah.get('witr'), ...night(today, times, settings) };
}
const nightText = n => `From ${showTime(n.from)}, asleep by ${showTime(n.asleep)}${n.late ? `. Later than usual because Isha is at ${showTime(n.isha)}` : ''}.`;

function NightCard({ today }) {
  const n = useNight(today);
  return n && html`<${Card}><div class="between"><h2>Night checklist</h2><small>${n.done} of ${n.steps.length}</small></div><p class="muted">${nightText(n)}</p><a class="btn" href="#/routine/checklist">Open checklist</a></${Card}>`;
}

function Checklist({ today }) {
  const n = useNight(today), day = addDays(today, 1), data = useDayPlan(day), sleep = useSleep(), now = useNow(), { settings } = useStore(prayer), { go, error } = useWrites(), bed = useAction(goToBed);
  if (!n || !data || !sleep) return null;
  const tonight = sleep.find(s => s.id === nightOf(now) && s.bed), tick = (id, on) => go(id === 'stretch' ? setStretch(today, on) : db.update('ticks', `${today}|${nightItem(id)}`, old => ({ ...old, date: today, item: nightItem(id), value: on ? 1 : 0 })));
  const more = {
    pray: { detail: n.steps.find(s => s.id === 'pray')?.auto ? prayed(n.witr) ? 'Isha and witr are logged' : 'Isha is logged. Witr isn’t yet' : `Isha isn’t logged. It ${n.isha > now ? 'comes' : 'came'} in at ${showTime(n.isha)}`, to: 'deen', link: 'Deen' },
    journal: { to: 'journal', link: 'Journal' }, stretch: { detail: '10 minutes', to: 'body/stretch', link: 'Start' }, alarm: { detail: wakeText(wake(day, data.plan, n.times, settings)) }, adhkar: { detail: n.steps.find(s => s.id === 'adhkar')?.auto ? 'Finished' : 'Ticks itself when the counters are done', to: 'deen/dhikr/sleep', link: 'Count' },
  };
  return html`<p class="muted">${nightText(n)}</p>
    <${Card}><div class="bar"><div style=${{ width: `${n.steps.length ? n.done / n.steps.length * 100 : 0}%` }}></div></div>
      ${n.steps.length ? html`<div class="night">${n.steps.map(s => html`<div class="step" key=${s.id}><${Tick} label=${s.text} on=${s.on} detail=${more[s.id]?.detail} onChange=${on => { if (!s.auto) tick(s.id, on); }} />${more[s.id]?.to && html`<a class="btn small" href=${`#/${more[s.id].to}`}>${more[s.id].link}</a>`}</div>`)}</div>` : html`<p class="muted">Your checklist is empty.</p>`}
      <${ErrorNote} error=${error} /></${Card}>
    ${tonight ? html`<${Note} tone="good" title="Good night">Going to sleep at ${clockOf(tonight.bed)}. ${wakeText(wake(day, data.plan, n.times, settings))}.</${Note}>` : html`<${Button} kind="main" busy=${bed.busy} onClick=${bed.run}>Going to sleep</${Button}>`}<${ErrorNote} error=${bed.error} />
    <${Tomorrow} today=${today} /><a class="btn" href="#/routine/checklist/edit">Edit checklist</a>`;
}

// On Today: "I'm up" in the morning, the checklist at night, nothing in between.
export function RoutineNow({ today, plan }) {
  const now = useNow(), sleep = useSleep(), n = useNight(today), templates = useLive(() => db.all('templates'), ['templates']), { settings } = useStore(prayer), up = useAction(getUp), bed = useAction(goToBed);
  if (!sleep || !n || !templates || plan === undefined) return null;
  const at = moment(now, sleep, n), error = html`<${ErrorNote} error=${up.error ?? bed.error} />`;
  if (at === 'up') { const w = wake(localDay(now), withTimes(plan, templates), n.times, settings); return html`<${Card}><div class="between"><h2>Good morning</h2><small>${w.fajr ? `Fajr ${w.fajr}, up ${w.up}` : `Plan: ${w.up}`}</small></div>${w.fajr && html`<p class="muted">Tap this when you get up for the day, not for Fajr.</p>`}<${Button} kind="main" busy=${up.busy} onClick=${up.run}>I’m up</${Button}>${error}</${Card}>`; }
  if (at === 'asleep') return html`<${Card}><p>Going to sleep at ${clockOf(sleep.find(s => s.bed && !s.up && s.id === upDay(sleep, now))?.bed)}. Put the phone across the room.</p></${Card}>`;
  if (at === 'night') return html`<${Card}><div class="between"><h2>Night checklist</h2><small>${n.done} of ${n.steps.length}</small></div><p class="muted">Asleep by ${showTime(n.asleep)}.</p><div class="pair"><a class="btn main" href="#/routine/checklist">Open</a><${Button} busy=${bed.busy} onClick=${bed.run}>Going to sleep</${Button}></div>${error}</${Card}>`;
  return null;
}

// ---- sleep history ----
function Nights() {
  const now = useNow(), sleep = useSleep(), [edit, setEdit] = useState(null), [many, setMany] = useState(14);
  if (!sleep) return null;
  const today = localDay(now), by = new Map(sleep.map(s => [s.id, s])), ahead = sleep.filter(s => s.id > today).map(s => s.id), weeks = [0, 1, 2, 3].map(i => [i, averageNights(sleep, addDays(today, -7 * i))]);
  return html`<${Card} title="Average in bed"><div>${weeks.map(([i, a]) => { const [bed, up] = ['bed', 'up'].map(k => averageClock(sleep, addDays(today, -7 * i), k).at); return html`<div class="row" key=${i}><span class="row-text"><b>${i ? `${i * 7} to ${i * 7 + 6} nights ago` : 'Last 7 nights'}</b>${(bed ?? up) !== null && html`<small>${[bed !== null && `bed ${clockAt(bed)}`, up !== null && `up ${clockAt(up)}`].filter(Boolean).join(', ')}</small>`}</span><span class="value">${a.ms ? `${hours(a.ms)}${a.nights < 7 ? ` (${plural(a.nights, 'night')})` : ''}` : 'Not logged'}</span></div>`; })}</div></${Card}>
    <${Card} class="rows"><h2 class="row-title">Nights</h2>${[...ahead, ...Array.from({ length: many }, (_, i) => addDays(today, -i))].map(d => { const s = by.get(d), ms = inBed(s); return html`<button type="button" class="row" key=${d} onClick=${() => setEdit(d)}><span class="row-text"><b>${d > today ? 'Tonight' : `Night to ${d >= addDays(today, -1) ? dayName(d, today).toLowerCase() : dayName(d, today)}`}</b><small>${s ? `${clockOf(s.bed)} to ${clockOf(s.up)}` : 'Not logged'}</small></span><span class="value">${ms ? hours(ms) : s ? 'Half logged' : 'Add'}</span><${Icon} name="chevron" /></button>`; })}</${Card}>
    <${Button} onClick=${() => setMany(many + 30)}>Show more</${Button}>
    ${edit && html`<${SleepSheet} key=${edit} date=${edit} row=${by.get(edit)} onClose=${() => setEdit(null)} />`}`;
}
function SleepSheet({ date, row, onClose }) {
  const t = iso => iso ? localTime(new Date(iso)) : '', draft = useDraft(`sleep.${date}`, { bed: t(row?.bed), up: t(row?.up) }), f = draft.form, close = async () => { await draft.clear(); onClose(); };
  const save = useAction(async () => {
    if (!f.bed && !f.up) throw new UserError('Type at least one time.');
    const next = sleepTimes(date, f.bed, f.up, row);
    if (next.bed && next.up && !inBed(next)) throw new UserError('You can’t get up before you went to bed. Check the two times.');
    await db.update('sleep', date, old => ({ ...old, date, ...next })); await close();
  });
  if (!f) return null;
  return html`<${Sheet} title=${`Night to ${formatDay(date, { weekday: 'long', day: 'numeric', month: 'short' })}`} draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <div class="pair"><${Field} label="Going to sleep" type="time" value=${f.bed} onInput=${e => draft.set({ bed: e.target.value })} /><${Field} label="Got up" type="time" value=${f.up} onInput=${e => draft.set({ up: e.target.value })} /></div>
    <p class="muted">A bedtime from noon on counts as the evening before.</p><${ErrorNote} error=${save.error} />
    <${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>${row && html`<${Remove} sure="Tap again to clear it" run=${async () => { await db.delete('sleep', date); await close(); }}>Clear this night</${Remove}>`}</form></${Sheet}>`;
}

// ---- templates ----
function Templates() {
  const list = useLive(async () => (await db.all('templates')).sort((a, b) => a.name.localeCompare(b.name)), ['templates']);
  return list && html`<p class="muted">A template is a day laid out in blocks, with the time you must be up. Changing one never changes days you’ve already planned.</p>
    ${list.length > 0 && html`<${Card} class="rows">${list.map(t => html`<${LinkRow} key=${t.id} to=${`routine/template/${t.id}`} title=${t.name} detail=${[KINDS.find(([k]) => k === t.kind)?.[1], plural(t.blocks.length, 'block'), t.mustBeUpBy && `up by ${t.mustBeUpBy}`].filter(Boolean).join(', ')} />`)}</${Card}>`}
    <a class="btn main" href="#/routine/template/new"><${Icon} name="plus" /><span>Add a template</span></a>`;
}
function TemplateEdit({ id, today }) {
  const all = useLive(() => db.all('templates'), ['templates']), t = all?.find(t => t.id === id);
  return all && (t || id === 'new' ? html`<${TemplateForm} t=${t} all=${all} today=${today} />` : html`<p class="muted">That template isn’t here any more.</p>`);
}
function TemplateForm({ t, all, today }) {
  const draft = useDraft(`template.${t?.id ?? 'new'}`, t ? { id: t.id, name: t.name, kind: t.kind ?? 'other', mustBeUpBy: t.mustBeUpBy ?? '', getUp: t.getUp ?? '', blocks: t.blocks.map(b => ({ ...b, id: uid() })) } : { id: uid(), name: '', kind: 'work', mustBeUpBy: '', getUp: '', blocks: [] });
  const f = draft.form, [sure, setSure] = useState(false), leave = async () => { await draft.clear(); location.hash = '#/routine/templates'; };
  const save = useAction(async () => {
    const name = f.name.trim(); if (!name) throw new UserError('Give the template a name.');
    if (all.some(x => x.id !== f.id && x.name.trim().toLowerCase() === name.toLowerCase())) throw new UserError('You already have a template with that name.');
    const blocks = checkBlocks(f.blocks, today).map(({ id, ...b }) => b);
    await db.update('templates', f.id, old => ({ ...old, name, kind: f.kind, mustBeUpBy: f.mustBeUpBy || null, getUp: f.getUp || null, blocks })); await leave();
  });
  const del = useAction(async () => { if (!sure) { setSure(true); return; } await db.delete('templates', t.id); await leave(); });
  if (!f) return null;
  return html`${draft.restored && html`<${Note} actions=${html`<${Button} kind="small" onClick=${leave}>Discard changes</${Button}>`}>Picked up where you left off. These changes aren’t saved yet.</${Note}>`}
    <form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}><${Card}><${Field} label="Template name" maxlength="200" value=${f.name} onInput=${e => draft.set({ name: e.target.value })} />
      <${Chips} label="Kind of day" value=${f.kind} options=${KINDS} onChange=${v => draft.set({ kind: v })} />
      <${Field} label="Must be up by (optional)" hint="Always wins over the sunrise time" type="time" value=${f.mustBeUpBy} onInput=${e => draft.set({ mustBeUpBy: e.target.value })} />
      <${Field} label="Get up after Fajr sleep (optional)" hint="For months when Fajr is early. Usually 08:00 to 09:00" type="time" value=${f.getUp} onInput=${e => draft.set({ getUp: e.target.value })} /></${Card}>
      <h2>Time blocks</h2><${BlockFields} blocks=${f.blocks} onChange=${blocks => draft.set({ blocks })} /><${ErrorNote} error=${save.error ?? del.error} />
      <${Button} type="submit" kind="main" busy=${save.busy}>Save template</${Button}>${t && html`<${Button} kind="danger" busy=${del.busy} onClick=${del.run}>${sure ? 'Tap again to delete' : 'Delete template'}</${Button}>`}</form>`;
}

// ---- the rules ----
function TimesForm() {
  const saved = useTimes(); return saved && html`<${TimesEdit} key=${JSON.stringify(saved)} saved=${saved} />`;
}
function TimesEdit({ saved }) {
  const draft = useDraft('routineTimes', { ...saved, beforeSunrise: String(saved.beforeSunrise) }), f = draft.form;
  const save = useAction(async () => {
    const n = Number(f.beforeSunrise.trim() || NaN); if (!Number.isInteger(n) || n < 0 || n > 120) throw new UserError('Minutes before sunrise should be from 0 to 120.');
    for (const k of ['earliest', 'getUp', 'checklist', 'asleep']) if (!isTime(f[k])) throw new UserError('Fill in every time.');
    const order = t => t < '12:00' ? `1${t}` : `0${t}`; // after midnight comes last
    if (order(f.checklist) >= order(f.asleep)) throw new UserError('The checklist has to start before you’re asleep.');
    await db.put('settings', { id: 'routine', value: { beforeSunrise: n, earliest: f.earliest, getUp: f.getUp, checklist: f.checklist, asleep: f.asleep } }); await draft.clear(); location.hash = '#/routine';
  });
  if (!f) return null;
  const time = (k, label, hint) => html`<${Field} label=${label} hint=${hint} type="time" value=${f[k]} onInput=${e => draft.set({ [k]: e.target.value })} />`;
  return html`<form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}><${Card} title="Waking up">
      <${Field} label="Minutes before sunrise" inputmode="numeric" maxlength="3" value=${f.beforeSunrise} onInput=${e => draft.set({ beforeSunrise: e.target.value })} />
      ${time('earliest', 'Earliest to get up for the day', 'If sunrise makes it earlier than this, pray Fajr and sleep again')}${time('getUp', 'Then get up at', 'Used when a day has no template time of its own')}</${Card}>
    <${Card} title="Going to bed">${time('checklist', 'Night checklist from')}${time('asleep', 'Asleep by')}<p class="muted">When Isha comes in after the checklist time, both move later with it.</p></${Card}>
    <${ErrorNote} error=${save.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>
    <${Button} onClick=${() => draft.set({ ...TIMES, beforeSunrise: String(TIMES.beforeSunrise) })}>Put back the starting times</${Button}></form>`;
}
