import { html, useState, useLive, useAction, useDraft, useTyping, useWrites, Page, Card, Button, LinkRow, InfoRow, Field, FilePick, Choice, Chips, Sheet, Note, ErrorNote, Tick, Icon, Remove } from '../ui/kit.js';
import { useDay } from '../ui/day.js';
import { LineChart } from '../ui/chart.js';
import { ListEditor, useList } from '../ui/text.js';
import { Locked } from '../ui/locked.js';
import { db, req } from '../core/db.js';
import { addDays, isDay, formatDay, localDay } from '../core/dates.js';
import { lifeDay } from '../core/prayer.js';
import { savePhoto, dropPhoto, shrink } from '../core/photos.js';
import { Photo } from '../ui/photo.js';
import { UserError, uid, plural } from '../core/util.js';
import { averageNights, hours } from '../logic/routine.js';
import { lift, best, nameOf } from '../logic/gym.js';
import { LIMITS, CARDIO, CARDIO_MIN, STEPS, SLEEP, FOOD, OPTIONS, measureId, latest, average, one, trend, energy, waist, cardioWeek, readTime, clockTime, fastest, foodItem, foodFor } from '../logic/body.js';
import { useGym, number, GymCard, SessionPage, GymHistory, Lift, lifts, PlanPage, PlanSession, OldWeights } from './gym.js';
import { StretchCard, Stretch } from './stretch.js';
import { DayBar } from './salah-ui.js';

const short = { weekday: 'short', day: 'numeric', month: 'short' }, full = { ...short, year: 'numeric' }, whole = n => n.toLocaleString('en-GB');
const useMeasures = () => useLive(() => db.all('measures'), ['measures']);
const PAGES = { weight: 'Weight', calories: 'Calories', food: 'Food', waist: 'Waist', photos: 'Photos', performance: 'Performance', stretch: 'Stretch', history: 'Gym history', plan: 'Gym plan', old: 'Old weights' };

export function Body({ page, sub }) {
  const today = useDay(), g = useGym(today), back = { to: 'body', label: 'Body' };
  if (page === 'gym') return g && html`<${SessionPage} id=${sub} g=${g} today=${today} />`;
  if (page === 'lift') return html`<${Page} title=${g ? nameOf(g, sub) : 'Exercise'} back=${{ to: 'body/history', label: 'Gym history' }}>${g && html`<${Lift} g=${g} id=${sub} />`}</${Page}>`;
  if (page === 'plan' && sub) return html`<${Page} title=${g?.plan?.sessions.find(s => s.id === sub)?.name ?? 'Session'} back=${{ to: 'body/plan', label: 'Gym plan' }}>${g && html`<${PlanSession} g=${g} id=${sub} />`}</${Page}>`;
  if (page === 'food') return sub === 'edit' ? html`<${Page} title="Edit food ticks" back=${{ to: 'body/food', label: 'Food' }}><${ListEditor} id="foodList" start=${FOOD} label="Add a tick" empty="Nothing yet. Add what you want to tick every day." /></${Page}>`
    : html`<${FoodDay} key=${sub} day=${isDay(sub) && sub < today ? sub : today} today=${today} />`;
  if (PAGES[page]) return html`<${Page} title=${PAGES[page]} back=${page === 'old' ? { to: 'body/plan', label: 'Gym plan' } : back}>${
    page === 'weight' ? html`<${Weight} today=${today} />` : page === 'calories' ? html`<${Calories} today=${today} />` : page === 'waist' ? html`<${Waist} today=${today} />` : page === 'photos' ? html`<${Locked} what="your progress photos"><${Photos} today=${today} /></${Locked}>`
    : page === 'stretch' ? html`<${Stretch} today=${today} />` : g && (page === 'performance' ? html`<${Performance} g=${g} today=${today} />` : page === 'history' ? html`<${GymHistory} g=${g} />` : page === 'plan' ? html`<${PlanPage} g=${g} today=${today} />` : html`<${OldWeights} g=${g} />`)}</${Page}>`;
  return html`<${Page} title="Body">${g && html`<${Main} g=${g} today=${today} />`}</${Page}>`;
}

function Main({ g, today }) {
  const rows = useMeasures(), cardio = useLive(() => db.all('cardio'), ['cardio']), sleep = useLive(() => db.all('sleep'), ['sleep']), e = useEnergy(today);
  if (!rows || !cardio || !sleep || !e) return null;
  const c = cardioWeek(cardio, today, g.ramadan), steps = rows.find(r => r.id === measureId(today, 'steps')), avg = average(rows, 'steps', today), nights = averageNights(sleep, localDay()), w = waist(rows, today), photo = latest(rows, 'photos');
  return html`<${GymCard} g=${g} today=${today} /><${WeightCard} rows=${rows} today=${today} link />
    <${FoodCard} day=${today} today=${today} /><${StretchCard} today=${today} />
    <${Card} class="rows"><h2 class="row-title">This week</h2>
      <${LinkRow} to="body/performance" title=${g.ramadan ? 'Easy walk' : 'Cardio'} detail=${`${c.done} of ${c.target} done${g.ramadan ? '' : `, ${CARDIO_MIN} min each`}`} />
      <${LinkRow} to="body/performance" title="Steps" detail=${steps ? `${whole(steps.value)} today, ${whole(Math.round(avg.value))} a day on average` : avg.n ? `Not typed in today. ${whole(Math.round(avg.value))} a day on average` : `Aim for ${whole(STEPS)} a day`} />
      <${LinkRow} to="routine/sleep" title="Sleep" detail=${nights.ms ? `${hours(nights.ms)} a night on average. Aim for ${SLEEP.join(' to ')} hours` : `Aim for ${SLEEP.join(' to ')} hours`} /></${Card}>
    <${Card} class="rows">
      <${LinkRow} to="body/calories" title="Calories" detail=${e.target ? html`${whole(e.target)} kcal a day${e.protein ? `, ${e.protein} g protein` : ''}${e.review?.state === 'due' ? html`. <span class="warn-text">Review due</span>` : ''}` : `Needs your ${e.missing.join(', ').replace(/, ([^,]*)$/, ' and $1')}`} />
      <${LinkRow} to="body/waist" title="Waist" detail=${w.isDue ? html`<span class="warn-text">${w.last ? 'Due now' : 'Not measured yet'}</span>` : `${one(w.last.value)} cm. Next on ${formatDay(w.due, short)}`} />
      <${LinkRow} to="body/photos" title="Photos" detail=${photo ? `Last on ${formatDay(photo.date, short)}` : 'Optional'} />
      <${LinkRow} to="body/performance" title="Performance" detail="Main lifts, cardio, 5 km, steps, sleep" />
      <${LinkRow} to="body/history" title="Gym history" detail=${g.done.length ? plural(g.done.length, 'session') : 'Every session and exercise'} />
      <${LinkRow} to="body/plan" title="Gym plan" detail="Exercises, targets and the 12 weeks" /></${Card}>`;
}

// ---- one number on one day ----
const KINDS = { weight: { label: 'Weight (kg)', title: 'weight', mode: 'decimal' }, waist: { label: 'Waist (cm)', title: 'waist', mode: 'decimal', hint: 'At your navel, relaxed, after breathing out.' }, steps: { label: 'Steps', title: 'steps', mode: 'numeric' }, '5k': { label: 'Time (minutes:seconds)', title: '5 km time', hint: 'Like 31:40' } };
const show = (kind, v) => kind === '5k' ? clockTime(v) : kind === 'steps' ? whole(v) : `${one(v)} ${LIMITS[kind][2]}`;
function readValue(kind, text) {
  if (kind === '5k') { const s = readTime(text); if (s === null) throw new UserError('Type it as minutes and seconds, like 31:40.'); return s; }
  const [low, high, unit] = LIMITS[kind], n = number(kind === 'steps' ? text.replace(/[, ]/g, '') : text);
  if (n === null) throw new UserError('Type a number first.');
  if (n < low || n > high || kind === 'steps' && n % 1) throw new UserError(`That should be from ${whole(low)} to ${whole(high)} ${unit}.`);
  return Math.round(n * 100) / 100;
}
const saveMeasure = (date, kind, value) => db.update('measures', measureId(date, kind), old => ({ ...old, date, kind, value }));

function Quick({ kind, today, label, row }) {
  const draft = useDraft(`measure.${kind}.${today}`, { text: '' }), save = useAction(async () => { await saveMeasure(lifeDay(), kind, readValue(kind, draft.form.text)); await draft.again(); });
  const [edit, setEdit] = useState(false);
  if (row) return html`<div class="between"><p><b>${show(kind, row.value)}</b> today</p><button type="button" class="link" onClick=${() => setEdit(true)}>Change</button></div>${edit && html`<${MeasureSheet} kind=${kind} row=${row} today=${today} onClose=${() => setEdit(false)} />`}`;
  return draft.form && html`<form class="quick" onSubmit=${e => { e.preventDefault(); save.run(); }}><${Field} label=${label} inputmode=${KINDS[kind].mode} maxlength="8" value=${draft.form.text} onInput=${e => draft.set({ text: e.target.value })} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}></form><${ErrorNote} error=${save.error} />`;
}

function MeasureSheet({ kind, row, today, onClose }) {
  const k = KINDS[kind], draft = useDraft(row ? `measure.${row.id}` : `measure.new.${kind}`, { date: row?.date ?? today, text: row ? kind === '5k' ? clockTime(row.value) : String(row.value) : '' }), f = draft.form, close = async () => { await draft.clear(); onClose(); };
  const save = useAction(async () => {
    if (!isDay(f.date) || f.date > lifeDay()) throw new UserError('Choose today or an earlier day.');
    const value = readValue(kind, f.text), id = measureId(f.date, kind);
    await db.tx('measures', 'readwrite', async t => {
      const os = t.objectStore('measures'); if (id !== row?.id && await req(os.get(id))) throw new UserError('You already have one for that day. Tap it in the list to change it.');
      await db.change(t, 'measures', id, old => ({ ...old, date: f.date, kind, value })); if (row && row.id !== id) await req(os.delete(row.id));
    }); await close();
  });
  if (!f) return null;
  return html`<${Sheet} title=${row ? `Edit ${k.title}` : `Add ${k.title}`} draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="Day" type="date" value=${f.date} onInput=${e => draft.set({ date: e.target.value })} /><${Field} label=${k.label} hint=${k.hint} inputmode=${k.mode} maxlength="8" value=${f.text} onInput=${e => draft.set({ text: e.target.value })} />
    <${ErrorNote} error=${save.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>${row && html`<${Remove} run=${async () => { await db.delete('measures', row.id); await close(); }} />`}</form></${Sheet}>`;
}
// Every entry of a kind, newest first. Tap one to change it.
function Entries({ kind, rows, today, title, detail }) {
  const [edit, setEdit] = useState(undefined), [many, setMany] = useState(30), list = rows.filter(r => r.kind === kind).sort((a, b) => b.date.localeCompare(a.date));
  return html`<${Button} icon="plus" onClick=${() => setEdit(null)}>Add an earlier one</${Button}>
    ${list.length > 0 && html`<${Card} class="rows"><h2 class="row-title">${title}</h2>${list.slice(0, many).map(r => html`<button type="button" class="row" key=${r.id} onClick=${() => setEdit(r)}><span class="row-text"><b>${show(kind, r.value)}</b><small>${formatDay(r.date, full)}${detail ? detail(r) : ''}</small></span><${Icon} name="chevron" /></button>`)}</${Card}>`}
    ${list.length > many && html`<${Button} onClick=${() => setMany(many + 60)}>Show more</${Button}>`}
    ${edit !== undefined && html`<${MeasureSheet} key=${edit?.id ?? 'new'} kind=${kind} row=${edit} today=${today} onClose=${() => setEdit(undefined)} />`}`;
}

// ---- weight ----
const change = (a, b) => a === null || b === null ? null : Math.round((a - b) * 10) / 10;
const moved = n => n === 0 ? 'the same' : `${one(Math.abs(n))} kg ${n < 0 ? 'down' : 'up'}`;
function WeightCard({ rows, today, link }) {
  const now = average(rows, 'weight', today), before = average(rows, 'weight', addDays(today, -7)), d = change(now.value, before.value);
  return html`<${Card}><div class="between"><h2>Morning weight</h2>${link && html`<a class="link" href="#/body/weight">${now.n ? 'Chart' : 'All'}</a>`}</div>
    ${now.n > 0 && html`<div><p class="big">${one(now.value)} kg</p><p class="muted">7-day average${now.n < 7 ? `, from ${plural(now.n, 'day')}` : ''}${d !== null ? `. ${moved(d)[0].toUpperCase()}${moved(d).slice(1)} on the week before` : ''}.</p></div>`}
    <${Quick} key=${today} kind="weight" today=${today} label="This morning (kg)" row=${rows.find(r => r.id === measureId(today, 'weight'))} /></${Card}>`;
}
function Weight({ today }) {
  const rows = useMeasures(), [range, setRange] = useState(90);
  if (!rows) return null;
  const all = trend(rows), list = range ? all.filter(t => t.date > addDays(today, -range)) : all, by = new Map(all.map(t => [t.date, t.average]));
  return html`<${WeightCard} rows=${rows} today=${today} />
    ${all.length > 1 && html`<${Choice} label="How far back" value=${range} options=${[[28, '4 weeks'], [90, '3 months'], [0, 'All']]} onChange=${setRange} />
      <${Card}>${list.length ? html`<${LineChart} points=${list.map(t => ({ date: t.date, value: t.average, dot: t.value }))} label="Weight, 7-day average" line="7-day average" dots="Morning weight" format=${v => `${one(v)} kg`} least=${2} />` : html`<p class="muted">Nothing logged in this time.</p>`}</${Card}>`}
    <${Entries} kind="weight" rows=${rows} today=${today} title="Every morning" detail=${r => `. Average ${one(by.get(r.date))} kg`} />`;
}

// ---- calories ----
const useEnergy = today => useLive(async () => {
  const [rows, reviews, seasons, born, cm] = await Promise.all([db.all('measures'), db.all('calorieReviews'), db.all('seasons'), db.get('settings', 'profile.dateOfBirth'), db.get('settings', 'profile.heightCm')]);
  return { ...energy({ rows, reviews, seasons, born: born?.value ?? null, cm: cm?.value ?? null, day: today }), reviews: reviews.sort((a, b) => b.date.localeCompare(a.date) || (b.at ?? '').localeCompare(a.at ?? '')) };
}, ['measures', 'calorieReviews', 'seasons', 'settings'], [today]);
const decide = (kind, target, more = {}) => { const date = lifeDay(); return db.update('calorieReviews', `${date}|${kind}`, () => ({ date, kind, target, at: new Date().toISOString(), ...more })); };

function Calories({ today }) {
  const e = useEnergy(today), act = useAction(decide), [sure, setSure] = useState(false);
  if (!e) return null;
  const r = e.review, names = { start: 'Started a cut', stop: 'Stopped the cut', review: 'Review' };
  if (e.missing.length) return html`<${Note} title="A few things first">To work out your calories I need your ${e.missing.join(', ').replace(/, ([^,]*)$/, ' and $1')}. They stay on this phone.</${Note}>
    ${(e.missing.includes('date of birth') || e.missing.includes('height')) && html`<a class="btn main" href="#/settings/about">Add them in About you</a>`}${e.missing.includes('weight') && html`<a class="btn" href="#/body/weight">Log your weight</a>`}`;
  const step = n => act.run('review', r.advice === 'keep' || !n ? e.last.target : e.last.target + n, { change: n, rate: r.rate, kg: r.now });
  return html`<${Card}><small>${e.ramadan ? 'Ramadan: maintenance' : e.cutting ? 'Your target' : 'Maintenance'}</small><p class="big">${whole(e.target)} kcal</p><p>About <b>${e.protein} g</b> of protein a day.</p>
      ${e.ramadan && e.cutting && html`<p class="muted">Your cut of ${whole(e.last.target)} kcal is waiting and comes back after Ramadan. The next review is 2 weeks later.</p>`}
      ${!e.ramadan && e.cutting && e.target < 1500 && html`<p class="warn-text">That’s low. Talk to your GP before going any lower.</p>`}</${Card}>
    ${r && html`<${Review} r=${r} e=${e} step=${step} busy=${act.busy} />`}
    ${!e.cutting && !e.ramadan && html`<${Button} kind="main" busy=${act.busy} onClick=${() => act.run('start', e.cut, { kg: e.kg })}>Start a cut at ${whole(e.cut)} kcal</${Button}><p class="muted">That’s maintenance minus 500. It stays at that number until a review changes it.</p>`}
    <${ErrorNote} error=${act.error} />
    <${Card} class="rows"><h2 class="row-title">How it’s worked out</h2><${InfoRow} title=${e.averaged ? '7-day average weight' : 'Last weight'} value=${`${one(e.kg)} kg`} /><${InfoRow} title="Maintenance now" value=${`${whole(e.maintenance)} kcal`} /><${InfoRow} title="Maintenance minus 500" value=${`${whole(e.cut)} kcal`} /></${Card}>
    <p class="muted small-text">Maintenance = (10 x kg + 6.25 x cm − 5 x age + 5) x 1.55. Protein is 2.1 g per kg.</p>
    ${e.reviews.length > 0 && html`<${Card} class="rows"><h2 class="row-title">What you’ve decided</h2>${e.reviews.map(x => html`<div class="row" key=${x.id}><span class="row-text"><b>${names[x.kind]}${x.change ? `: ${x.change > 0 ? 'added' : 'removed'} ${Math.abs(x.change)} kcal` : x.kind === 'review' ? ': kept the same' : ''}</b><small>${formatDay(x.date, full)}${x.rate != null ? `. ${rateText(x.rate)}` : ''}</small></span>${x.kind !== 'stop' && html`<span class="value">${whole(x.target)}</span>`}</div>`)}</${Card}>`}
    ${e.cutting && html`<${Button} busy=${act.busy} onClick=${async () => { if (!sure) { setSure(true); return; } await act.run('stop', e.maintenance, { kg: e.kg }); setSure(false); }}>${sure ? 'Tap again to go back to maintenance' : 'Stop the cut'}</${Button}>`}`;
}
const rateText = n => n === 0 ? 'No change a week' : `${n.toFixed(2)} kg a week ${n > 0 ? 'lost' : 'gained'}`.replace('-', '');
function Review({ r, e, step, busy }) {
  const on = formatDay(r.due ?? e.last.date, short);
  if (r.state === 'paused') return null;
  if (r.state === 'waiting') return html`<${Card} title="Next review"><p>${on}</p><p class="muted">Every 2 weeks. Weigh in most mornings so the averages are fair.</p></${Card}>`;
  if (r.state === 'short') return html`<${Card} title="Review due"><p>${r.have < 4 ? `Only ${plural(r.have, 'weight')} in the last 7 days. Weigh in on at least 4 mornings, then it’s ready.` : 'There aren’t enough weights from when this started to compare with. Add any you have to the list.'}</p><a class="btn" href="#/body/weight">Go to weight</a></${Card}>`;
  return html`<${Card} title="Review due"><p class="big">${rateText(r.rate)}</p><p class="muted">From ${one(r.then)} kg to ${one(r.now)} kg, comparing 7-day averages.</p>
    <p>${{ less: 'That’s under 0.3 kg a week, so remove 150 to 200 kcal.', more: 'That’s over 0.8 kg a week, so add 200 kcal.', keep: 'That’s on track. Keep going.' }[r.advice]}</p>
    <div class="stack">${OPTIONS[r.advice].map((n, i) => html`<${Button} key=${n} kind=${i ? '' : 'main'} busy=${busy} onClick=${() => step(n)}>${n < 0 ? 'Remove' : 'Add'} ${Math.abs(n)}, to ${whole(e.last.target + n)} kcal</${Button}>`)}<${Button} kind=${r.advice === 'keep' ? 'main' : ''} busy=${busy} onClick=${() => step(0)}>Keep ${whole(e.last.target)} kcal</${Button}></div></${Card}>`;
}

// ---- food ----
function FoodCard({ day, today }) {
  const list = useList('foodList', FOOD), on = useLive(async () => new Set((await db.between('ticks', day, day)).filter(t => t.value).map(t => t.item)), ['ticks'], [day]), { go, error } = useWrites();
  if (!list || !on) return null;
  const mine = foodFor(list, day), done = mine.filter(i => on.has(foodItem(i.id))).length;
  return html`<${Card}><div class="between"><h2>Food</h2>${day === today ? html`<a class="link" href="#/body/food">${done} of ${mine.length}</a>` : html`<small>${done} of ${mine.length}</small>`}</div>
    ${mine.length ? html`<div>${mine.map(i => html`<${Tick} key=${i.id} label=${i.text} on=${on.has(foodItem(i.id))} onChange=${v => go(db.update('ticks', `${day}|${foodItem(i.id)}`, old => ({ ...old, date: day, item: foodItem(i.id), value: v ? 1 : 0 })))} />`)}</div>` : html`<p class="muted">No food ticks.</p>`}<${ErrorNote} error=${error} /></${Card}>`;
}
const FoodDay = ({ day, today }) => html`<${Page} title="Food" back=${{ to: 'body', label: 'Body' }}><${DayBar} day=${day} today=${today} base="body/food" /><${FoodCard} day=${day} today=${today} />
  <p class="muted">Vitamin D shows from October to March.</p><a class="btn" href="#/body/food/edit">Edit food ticks</a></${Page}>`;

// ---- waist and photos ----
function Waist({ today }) {
  const rows = useMeasures(); if (!rows) return null;
  const w = waist(rows, today), list = rows.filter(r => r.kind === 'waist').sort((a, b) => a.date.localeCompare(b.date)), d = w.before && change(w.last.value, w.before.value);
  return html`<${Card}>${w.last && html`<div><p class="big">${one(w.last.value)} cm</p><p class="muted">${formatDay(w.last.date, short)}${w.before ? `. ${d ? `${one(Math.abs(d))} cm ${d < 0 ? 'down' : 'up'} on` : 'The same as'} the time before` : ''}.</p></div>`}
      ${w.isDue ? html`<p class=${w.last ? 'warn-text' : 'muted'}>${w.last ? 'Due now. Every 4 weeks is enough.' : 'Measure every 4 weeks. Once is enough to start.'}</p><${Quick} kind="waist" today=${today} label="Waist today (cm)" /><p class="muted small-text">${KINDS.waist.hint}</p>` : html`<p>Next on ${formatDay(w.due, short)}.</p>`}</${Card}>
    ${list.length > 1 && html`<${Card}><${LineChart} points=${list} label="Waist" format=${v => `${one(v)} cm`} least=${2} /></${Card}>`}
    <${Entries} kind="waist" rows=${rows} today=${today} title="Every measurement" />
    <${Card} class="rows"><${LinkRow} to="body/photos" title="Photos" detail="Optional. Same day, same light helps" /></${Card}>`;
}

const POSES = [['front', 'Front'], ['side', 'Side'], ['back', 'Back']];
const putPhoto = async (date, pose, file) => {
  const id = await savePhoto(await shrink(file)); let old = null;
  await db.update('measures', measureId(date, 'photos'), r => { old = r?.photos?.[pose]; return { ...r, date, kind: 'photos', photos: { ...r?.photos, [pose]: id } }; });
  if (old && old !== id) await dropPhoto(old);
};
const removePhoto = async (row, pose) => {
  const id = row.photos[pose];
  await db.tx('measures', 'readwrite', async t => { const os = t.objectStore('measures'), r = await req(os.get(row.id)); if (!r) return; const { [pose]: gone, ...rest } = r.photos; if (Object.keys(rest).length) await db.change(t, 'measures', row.id, x => ({ ...x, photos: rest })); else await req(os.delete(row.id)); });
  await dropPhoto(id);
};
function Photos({ today }) {
  const rows = useMeasures(), [date, setDate] = useState(today), [pose, setPose] = useState('front'), [open, setOpen] = useState(null);
  const [swap, setSwap] = useState(null); // a photo you've picked for a place that already has one: the old one stays until you say so
  const add = useAction(async (p, file) => {
    if (!isDay(date) || date > lifeDay()) throw new UserError('Choose today or an earlier day.');
    if ((await db.get('measures', measureId(date, 'photos')))?.photos?.[p]) { setSwap({ date, pose: p, file }); return; }
    await putPhoto(date, p, file);
  });
  const replace = useAction(async () => { await putPhoto(swap.date, swap.pose, swap.file); setSwap(null); });
  useTyping(!!swap || add.busy || replace.busy);
  if (!rows) return null;
  const list = rows.filter(r => r.kind === 'photos').sort((a, b) => b.date.localeCompare(a.date)), now = list.find(r => r.date === date), mine = list.filter(r => r.photos[pose]), alt = (r, p) => `${POSES.find(([k]) => k === p)[1]}, ${formatDay(r.date, full)}`;
  return html`<p class="muted">Optional. They stay on this phone and in your backups. The place they were taken is removed.</p>
    <${Card} title="Add photos"><${Field} label="Day" type="date" value=${date} onInput=${e => setDate(e.target.value)} /><div class="three">${POSES.map(([k, t]) => html`<${FilePick} key=${k} accept="image/*" busy=${add.busy || replace.busy} onFile=${f => add.run(k, f)}>${now?.photos[k] ? `${t}, again` : t}</${FilePick}>`)}</div>${(add.busy || replace.busy) && html`<p class="muted" role="status">Saving…</p>`}
      ${swap && html`<${Note} tone="warn" title=${`Replace the ${swap.pose} photo?`} actions=${html`<${Button} kind="small main" busy=${replace.busy} onClick=${replace.run}>Replace it</${Button}><${Button} kind="small" onClick=${() => setSwap(null)}>Keep the old one</${Button}>`}>You already have one for ${formatDay(swap.date, full)}. Replacing it deletes it for good.</${Note}>`}<${ErrorNote} error=${add.error ?? replace.error} /></${Card}>
    ${list.length > 1 && html`<${Card} title="First and latest"><${Choice} label="Which view" value=${pose} options=${POSES} onChange=${setPose} />${mine.length > 1 ? html`<div class="pair">${[mine.at(-1), mine[0]].map(r => html`<figure key=${r.id}><${Photo} key=${r.photos[pose]} id=${r.photos[pose]} alt=${alt(r, pose)} /><figcaption>${formatDay(r.date, { day: 'numeric', month: 'short', year: 'numeric' })}</figcaption></figure>`)}</div>` : html`<p class="muted">Add this view on two days to compare them.</p>`}</${Card}>`}
    ${list.map(r => html`<${Card} key=${r.id} title=${formatDay(r.date, full)}><div class="three">${POSES.filter(([k]) => r.photos[k]).map(([k, t]) => html`<button type="button" class="thumb" key=${k} aria-label=${`Open ${alt(r, k)}`} onClick=${() => setOpen([r.id, k])}><${Photo} key=${r.photos[k]} id=${r.photos[k]} alt="" /><small>${t}</small></button>`)}</div></${Card}>`)}
    ${open && html`<${PhotoSheet} key=${open.join()} row=${list.find(r => r.id === open[0])} pose=${open[1]} alt=${alt} onClose=${() => setOpen(null)} />`}`;
}
function PhotoSheet({ row, pose, alt, onClose }) {
  const [sure, setSure] = useState(false), del = useAction(async () => { if (!sure) { setSure(true); return; } await removePhoto(row, pose); onClose(); });
  return row?.photos[pose] ? html`<${Sheet} title=${alt(row, pose)} onClose=${onClose}><div class="stack"><${Photo} id=${row.photos[pose]} alt=${alt(row, pose)} /><${ErrorNote} error=${del.error} /><${Button} kind="danger" busy=${del.busy} onClick=${del.run}>${sure ? 'Tap again to delete this photo' : 'Delete photo'}</${Button}></div></${Sheet}>` : null;
}

// ---- performance ----
function Performance({ g, today }) {
  const rows = useMeasures(), cardio = useLive(() => db.all('cardio'), ['cardio']), sleep = useLive(() => db.all('sleep'), ['sleep']), [edit, setEdit] = useState(undefined), [time, setTime] = useState(undefined), [steps, setSteps] = useState(undefined);
  if (!rows || !cardio || !sleep) return null;
  const c = cardioWeek(cardio, today, g.ramadan), list = [...cardio].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? '').localeCompare(a.createdAt ?? '')), fast = fastest(rows), runs = rows.filter(r => r.kind === '5k').sort((a, b) => b.date.localeCompare(a.date)), avg = average(rows, 'steps', today), nights = averageNights(sleep, localDay()), names = new Map(CARDIO), good = nights.ms && nights.ms >= SLEEP[0] * 3600e3;
  const walked = rows.filter(r => r.kind === 'steps').sort((a, b) => b.date.localeCompare(a.date));
  return html`<${Card} class="rows"><h2 class="row-title">Main lifts</h2>${lifts(g).map(l => { const now = l.list[0] && best(l.list[0]); return html`<${LinkRow} key=${l.id} to=${`body/lift/${l.id}`} title=${l.name} detail=${l.top ? `Best ${lift(l.top.weight, l.top.reps)}${now ? `. Latest ${lift(now.weight, now.reps)}` : ''}` : 'Not logged yet'} />`; })}</${Card}>
    <${Card}><div class="between"><h2>${g.ramadan ? 'Easy walk' : 'Cardio'}</h2><small>${c.done} of ${c.target} this week</small></div><p class="muted">${g.ramadan ? 'One easy walk a week in Ramadan.' : `Twice a week, ${CARDIO_MIN} minutes each.`}</p>
      ${list.length > 0 && html`<div>${list.slice(0, 5).map(r => html`<button type="button" class="row" key=${r.id} onClick=${() => setEdit(r)}><span class="row-text"><b>${names.get(r.kind) ?? r.kind}, ${r.minutes} min</b><small>${formatDay(r.date, short)}${r.notes ? `. ${r.notes}` : ''}</small></span><${Icon} name="chevron" /></button>`)}</div>`}
      ${list.length > 5 && html`<details><summary>Earlier</summary><div>${list.slice(5, 65).map(r => html`<button type="button" class="row" key=${r.id} onClick=${() => setEdit(r)}><span class="row-text"><b>${names.get(r.kind) ?? r.kind}, ${r.minutes} min</b><small>${formatDay(r.date, full)}</small></span><${Icon} name="chevron" /></button>`)}</div></details>`}
      <${Button} onClick=${() => setEdit(null)}>Log cardio</${Button}></${Card}>
    <${Card}><div class="between"><h2>5 km</h2>${fast && html`<small>Best ${clockTime(fast.value)}</small>`}</div>
      ${runs.length ? html`<div>${runs.slice(0, 5).map(r => html`<button type="button" class="row" key=${r.id} onClick=${() => setTime(r)}><span class="row-text"><b>${clockTime(r.value)}${r.id === fast.id ? ', your best' : ''}</b><small>${formatDay(r.date, full)}</small></span><${Icon} name="chevron" /></button>`)}</div>` : html`<p class="muted">Time a 5 km now and then to see your fitness change.</p>`}<${Button} onClick=${() => setTime(null)}>Add a 5 km time</${Button}></${Card}>
    <${Card}><div class="between"><h2>Steps</h2><small>Aim for ${whole(STEPS)}</small></div>
      ${avg.n > 0 && html`<p class="big">${whole(Math.round(avg.value))}</p><p class="muted">a day on average over 7 days${avg.n < 7 ? `, from ${plural(avg.n, 'day')}` : ''}.</p>`}
      <${Quick} key=${today} kind="steps" today=${today} label="Steps today" row=${rows.find(r => r.id === measureId(today, 'steps'))} /><p class="muted small-text">Your total is in the Health app, under Steps.</p>
      ${walked.length > 0 && html`<details><summary>Every day</summary><div>${walked.slice(0, 60).map(r => html`<button type="button" class="row" key=${r.id} onClick=${() => setSteps(r)}><span class="row-text"><b>${whole(r.value)}</b><small>${formatDay(r.date, full)}</small></span><${Icon} name="chevron" /></button>`)}</div></details>`}
      <button type="button" class="link left" onClick=${() => setSteps(null)}>Add an earlier day</button></${Card}>
    <${Card}><div class="between"><h2>Sleep</h2><a class="link" href="#/routine/sleep">Every night</a></div>${nights.ms ? html`<p class="big">${hours(nights.ms)}</p><p class=${good ? 'muted' : 'warn-text'}>a night in bed over 7 nights${nights.nights < 7 ? `, from ${nights.nights}` : ''}. ${good ? 'You’re in range' : 'Under your range'}: ${SLEEP.join(' to ')} hours.</p>` : html`<p class="muted">Aim for ${SLEEP.join(' to ')} hours. It fills in from Going to sleep and I’m up in Routine.</p>`}</${Card}>
    ${edit !== undefined && html`<${CardioSheet} key=${edit?.id ?? 'new'} row=${edit} today=${today} ramadan=${g.ramadan} onClose=${() => setEdit(undefined)} />`}
    ${time !== undefined && html`<${MeasureSheet} key=${time?.id ?? 'new'} kind="5k" row=${time} today=${today} onClose=${() => setTime(undefined)} />`}
    ${steps !== undefined && html`<${MeasureSheet} key=${steps?.id ?? 'new'} kind="steps" row=${steps} today=${today} onClose=${() => setSteps(undefined)} />`}`;
}
function CardioSheet({ row, today, ramadan, onClose }) {
  const draft = useDraft(row ? `cardio.${row.id}` : 'cardio.new', row ? { ...row, minutes: String(row.minutes), notes: row.notes ?? '' } : { id: uid(), date: today, kind: ramadan ? 'walk' : 'run', minutes: String(CARDIO_MIN), notes: '' }), f = draft.form, close = async () => { await draft.clear(); onClose(); };
  const save = useAction(async () => {
    if (!isDay(f.date) || f.date > lifeDay()) throw new UserError('Choose today or an earlier day.');
    const m = number(f.minutes); if (m === null || m % 1 || m < 1 || m > 600) throw new UserError('Minutes should be a whole number from 1 to 600.');
    await db.update('cardio', f.id, old => ({ ...old, date: f.date, kind: f.kind, minutes: m, notes: f.notes.trim() })); await close();
  });
  if (!f) return null;
  return html`<${Sheet} title=${row ? 'Edit cardio' : 'Log cardio'} draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Chips} label="What" value=${f.kind} options=${CARDIO} onChange=${v => draft.set({ kind: v })} /><div class="pair"><${Field} label="Minutes" inputmode="numeric" maxlength="3" value=${f.minutes} onInput=${e => draft.set({ minutes: e.target.value })} /><${Field} label="Day" type="date" value=${f.date} onInput=${e => draft.set({ date: e.target.value })} /></div>
    <${Field} label="Notes (optional)" maxlength="200" value=${f.notes} onInput=${e => draft.set({ notes: e.target.value })} /><${ErrorNote} error=${save.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>${row && html`<${Remove} run=${async () => { await db.delete('cardio', row.id); await close(); }} />`}</form></${Sheet}>`;
}
