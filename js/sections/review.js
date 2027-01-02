import { html, useState, useMemo, useLive, useAction, useDraft, useWrites, Page, Card, Button, LinkRow, Field, Area, Chips, Choice, Note, ErrorNote, Icon } from '../ui/kit.js';
import { Locked } from '../ui/locked.js';
import { LineChart, Spark } from '../ui/chart.js';
import { useDay } from '../ui/day.js';
import { db } from '../core/db.js';
import { addDays, askedWeek, isDay, isTime, formatDay, mondayOf } from '../core/dates.js';
import { UserError, plural } from '../core/util.js';
import { changedByHand } from '../logic/routine.js';
import { PILLARS, monthDue, monthName, monthOf, unrated } from '../logic/mind.js';
import { reviewDue as moneyReviewDue, reviewId as moneyReview, snapshotDue } from '../logic/money.js';
import { one, waist } from '../logic/body.js';
import { AREAS, ENOUGH, GROUPS, MEASURES, MOST, RESULTS, SPANS, STORES, SYSTEM, WINDOW, anything, areaName, canReview, changeId, changesFor, freeChange, gather, lastWeek, patterns, reviewDue, reviewId, sameWeakness, scoreboard, streaks, titleOf, trend, weekAt, weekName, weeksOnly } from '../logic/review.js';
import { saveNoted } from './decisions.js';
import { Form } from './money-ui.js';
import { clearDay, setDay, wouldLose } from './routine.js';

const home = { to: 'review', label: 'Sunday review' }, short = { day: 'numeric', month: 'short' }, long = { weekday: 'long', day: 'numeric', month: 'long' };
const upper = s => s && s[0].toUpperCase() + s.slice(1), lines = l => l.filter(Boolean).join('\n');

export function Review({ page, sub }) {
  const today = useDay(), week = page === 'week' && isDay(sub) && sub === mondayOf(sub) && sub <= today ? sub : null, m = page === 'trends' && MEASURES.find(m => m.id === sub);
  const [title, back, View] = week ? ['Week review', home, Week] : m ? ['Trend', { to: 'review/trends', label: 'Trends' }, Trend] : page === 'trends' ? ['Trends', home, Trends] : page === 'patterns' ? ['Patterns', home, Patterns] : ['Sunday review', { to: 'more', label: 'More' }, Home];
  return html`<${Page} title=${title} back=${back}><${Locked} what="your Sunday review" suggest=${View === Home}><${Loaded} View=${View} today=${today} monday=${week} m=${m} /></${Locked}></${Page}>`;
}
const OTHER = ['changes', 'settings'];
function Loaded({ View, ...p }) {
  const d = useLive(async () => {
    const [rows, changes, hifz, start] = await Promise.all([Promise.all(STORES.map(s => db.all(s))), db.all('changes'), db.get('settings', 'hifz'), db.get('settings', 'screenTimeStart')]);
    return { ...gather({ ...Object.fromEntries(STORES.map((s, i) => [s, rows[i]])), hifz: hifz?.value, screenStart: start?.value }), changes };
  }, [...STORES, ...OTHER]);
  return d ? html`<${View} d=${d} ...${p} />` : null;
}

// ---- home ----
function Home({ d, today }) {
  const [many, setMany] = useState(12), due = reviewDue(d.weeklyReviews, today), ready = useMemo(() => due && anything(scoreboard(d, due, today)), [d, due, today]), past = weeksOnly(d.weeklyReviews), now = mondayOf(today), next = addDays(now, 7), on = askedWeek(today), run = useMemo(() => streaks(d, today), [d, today]);
  return html`${due ? html`<${Card}><div><h2>${due === now ? 'Time to look back' : 'Last week isn’t reviewed yet'}</h2><p class="muted">${weekName(due, today)}</p></div>${ready ? '' : html`<p class="muted">Nothing was logged that week, so there are no numbers. You can still write about it.</p>`}<a class="btn main" href=${`#/review/week/${due}`}>Start the review</a></${Card}>`
      : html`<${Card}><h2>${on ? 'Reviewed' : 'This week'}</h2><p class="muted">${on ? `${upper(weekName(on, today))} is done. ` : ''}The next review is on ${formatDay(addDays(on === now ? next : now, 6), long)}.</p></${Card}>`}
    <${ChangeList} title="This week’s changes" list=${changesFor(d.changes, now)} today=${today} check /><${ChangeList} title="Next week’s changes" list=${changesFor(d.changes, next)} today=${today} />
    <${Card} class="rows"><${LinkRow} to=${`review/week/${now}`} title="This week so far" detail="Your scoreboard, filled in for you" /><${LinkRow} to="review/trends" title="Trends" detail="4 and 12 weeks" /><${LinkRow} to="review/patterns" title="Patterns" detail="What tends to happen together" /></${Card}>
    <${Card} class="rows board"><h2 class="row-title">Streaks</h2>${run.length ? run.map(s => html`<a class="row" key=${s.id} href=${`#/${s.to}`}><span class="row-text"><b>${s.title}</b><small>${s.clean ? 'Clean days. ' : ''}Best: ${plural(s.best, 'day')}</small></span><span class="score">${plural(s.now, 'day')}</span></a>`) : html`<p class="muted">They start when you log your first day.</p>`}</${Card}>
    ${past.length > 0 && html`<${Card} class="rows"><h2 class="row-title">Earlier reviews</h2>${past.slice(0, many).map(r => html`<${LinkRow} key=${r.id} to=${`review/week/${r.date}`} title=${weekName(r.date, today)} detail=${`Weakness: ${areaName(r.area)}`} />`)}</${Card}>`}
    ${past.length > many && html`<${Button} onClick=${() => setMany(many + 26)}>Show more</${Button}>`}`;
}

// ---- one week ----
function Week({ d, today, monday }) {
  const next = addDays(monday, 7), last = addDays(monday, -7), old = d.weeklyReviews.find(r => r.id === reviewId(monday)) ?? null, can = canReview(monday, today), open = addDays(next, 6) >= today, mine = changesFor(d.changes, next), [change, setChange] = useState(null), [edit, setEdit] = useState(false);
  const write = system => setChange(mine.find(c => system && c.system) ?? { id: freeChange(d.changes, next) ?? changeId(next, MOST), week: next, system, ...(mine.length >= MOST && mine[MOST - 1]), ...(system && { system }) });
  const after = can && open && html`<${ChangeList} title="1 or 2 changes for next week" list=${mine} today=${today} onEdit=${setChange} onAdd=${mine.length < MOST && (() => write(false))} /><${Shifts} monday=${next} today=${today} />`;
  const also = can && monday >= lastWeek(today) && html`<${Also} d=${d} monday=${monday} today=${today} />`;
  return html`<div class="between day-bar"><a class="btn small" aria-label="The week before" href=${`#/review/week/${last}`}><${Icon} name="back" /></a><b>${weekName(monday, today)}</b>${next <= today ? html`<a class="btn small" aria-label="The week after" href=${`#/review/week/${next}`}><${Icon} name="chevron" /></a>` : html`<span class="gap"></span>`}</div>
    <${ChangeList} title="The changes you chose" list=${changesFor(d.changes, monday)} today=${today} onEdit=${setChange} check empty=${can && !old && 'You didn’t choose any changes for this week.'} />
    <${Scoreboard} d=${d} monday=${monday} today=${today} />
    ${!can ? html`<p class="muted">You can review this week from Sunday.</p>` : old && !edit ? html`<${Answers} r=${old} reviews=${d.weeklyReviews} onEdit=${() => setEdit(true)} />${after}${also}`
      : html`<${Write} old=${old} monday=${monday} today=${today} reviews=${d.weeklyReviews} needs=${open && !mine.length} unsaid=${changesFor(d.changes, monday).some(c => !c.result && c.date < today)} onSystem=${open && (() => write(true))} hasSystem=${mine.some(c => c.system)} onDone=${() => setEdit(false)}>${after}${also}</${Write}>`}
    ${change && html`<${ChangeSheet} key=${change.id} c=${change} saved=${d.changes.find(c => c.id === change.id)} today=${today} onClose=${() => setChange(null)} />`}`;
}

function Scoreboard({ d, monday, today }) {
  const rows = useMemo(() => scoreboard(d, monday, today), [d, monday, today]), w = weekAt(monday, today);
  const lifts = rows.filter(r => r.m.lift), none = !lifts.some(r => r.text || r.before);
  const row = (r, title = titleOf(r.m, d, today), to = r.m.to) => html`<a class="row" key=${r.m.id} href=${`#/${to}`}><span class="row-text"><b>${title}</b>${r.detail.length > 0 && html`<small class=${r.best ? 'good-text' : ''}>${upper(r.detail.join(', '))}</small>`}${(r.text || r.before) && html`<small>Week before: ${r.before ?? 'no data'}</small>`}</span>${r.text ? html`<span class="score">${r.text}</span>` : html`<span class="value">No data</span>`}</a>`;
  return html`${!anything(rows) && html`<p class="muted">Nothing was logged in this week${w.over ? '' : ' yet'}.</p>`}${!w.over && html`<p class="muted">The week isn’t over, so this is how it stands. Habits and clean days count once a day ends.</p>`}
    ${GROUPS.map(g => html`<${Card} class="rows board" key=${g}><h2 class="row-title">${g}</h2>${rows.filter(r => r.m.group === g && !r.m.lift).map(r => row(r))}${g === 'Body' && (none ? row(lifts[0], 'Main lifts', 'body/performance') : lifts.map(r => row(r)))}</${Card}>`)}`;
}

const QUESTIONS = [['worked', 'What worked?'], ['slipped', 'What slipped?'], ['win', 'Biggest win']];
const MOVED = ['moved', 'What moved?'];
function Answers({ r, reviews, onEdit }) {
  const n = sameWeakness(reviews, r.date);
  return html`<${Card}><div class="between"><h2>Your review</h2><button type="button" class="link" onClick=${onEdit}>Edit</button></div>
    ${QUESTIONS.map(([k, label]) => r[k] && html`<div key=${k}><small>${label}</small><p class="pre">${r[k]}</p></div>`)}<div><small>Biggest weakness${n > 1 ? `, ${n} weeks running` : ''}</small><p class="pre"><b>${areaName(r.area)}</b>${r.weakness ? `\n${r.weakness}` : ''}</p></div>${r.moved && html`<div><small>${MOVED[1]}</small><p class="pre">${r.moved}</p></div>`}</${Card}>`;
}

// The questions, then what's passed in, then the button that finishes the review.
function Write({ old, monday, today, reviews, needs, unsaid, onSystem, hasSystem, onDone, children }) {
  const draft = useDraft(`week.${monday}`, { worked: old?.worked ?? '', slipped: old?.slipped ?? '', win: old?.win ?? '', area: old?.area ?? null, weakness: old?.weakness ?? '', moved: old?.moved ?? '' }), f = draft.form;
  const save = useAction(async () => {
    const r = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v?.trim() ?? v]));
    if (!r.area) throw new UserError('Choose your biggest weakness.');
    if (r.area === 'other' && !r.weakness) throw new UserError('Say what the weakness was.');
    if (unsaid) throw new UserError('Say how the changes you chose went. They’re at the top.');
    if (needs) throw new UserError('Choose at least one change for next week.');
    await saveNoted('weeklyReviews', reviewId(monday), x => ({ ...x, ...r, date: monday, kind: 'week', doneOn: x?.doneOn ?? today }), { id: reviewId(monday), date: old?.doneOn ?? today, section: 'Sunday review', text: lines([...QUESTIONS.map(([k, label]) => r[k] && `${label.replace('?', '')}: ${r[k]}`), `Biggest weakness: ${[r.area !== 'other' && areaName(r.area), r.weakness].filter(Boolean).join('. ')}`, r.moved && `What moved: ${r.moved}`]) });
    await draft.clear(); if (old) onDone(); else location.hash = '#/review';
  });
  const drop = async () => { await draft.clear(); onDone(); };
  if (!f) return null;
  const area = ([k, label], hint) => html`<${Area} label=${label} hint=${hint} value=${f[k]} onValue=${v => draft.set({ [k]: v })} />`, n = f.area ? sameWeakness(reviews, monday, f) : 0;
  return html`<${Card}><h2>Your week</h2>${QUESTIONS.map(q => area(q))}<${Chips} label="Biggest weakness" value=${f.area} options=${AREAS} onChange=${v => draft.set({ area: v })} />${f.area && area(['weakness', f.area === 'other' ? 'What was it?' : 'What got in the way? (optional)'])}
      ${n >= SYSTEM && html`<${Note} tone="warn" title=${`${f.area === 'other' ? 'The same weakness' : areaName(f.area)}, ${n} weeks running`} actions=${onSystem && !hasSystem && html`<${Button} kind="small main" onClick=${onSystem}>Change the system</${Button}>`}>${hasSystem ? 'You’ve chosen a system change for next week. Check next Sunday if it made this easier.' : 'Trying harder isn’t fixing it. Change the system instead: when, where or how it happens, or what gets in the way.'}</${Note}>`}
      ${area(MOVED, 'Anything that changed since last week, or that you pushed to another week.')}</${Card}>
    ${children}<${ErrorNote} error=${save.error} /><${Button} kind="main" busy=${save.busy} onClick=${save.run}>${old ? 'Save' : 'Finish the review'}</${Button}>${old && html`<${Button} onClick=${drop}>Cancel</${Button}>`}`;
}

// ---- 1 or 2 changes, each with a day and a time ----
const when = c => `${formatDay(c.date, long)}, ${c.time}`;
function ChangeList({ title, list, today, onEdit, onAdd, check, empty }) {
  const { go, error } = useWrites(), set = (c, result) => go(db.update('changes', c.id, x => x && { ...x, result }));
  return (list.length > 0 || onAdd || empty) && html`<${Card}><h2>${title}</h2>${!list.length && html`<p class="muted">${empty || 'Small enough to do, with a day and a time.'}</p>`}
    ${list.map(c => html`<div class="stack change" key=${c.id}><div class="between"><div class="row-text"><b>${c.text}</b><small>${when(c)}${c.system ? '. System change' : ''}</small>${c.note && html`<small class="pre">${c.note}</small>`}</div>${onEdit && html`<button type="button" class="link" aria-label=${`Edit: ${c.text}`} onClick=${() => onEdit(c)}>Edit</button>`}</div>${check && html`<${Choice} label=${`How did it go: ${c.text}`} value=${c.result} options=${RESULTS} onChange=${v => set(c, v)} />`}</div>`)}
    ${onAdd && html`<${Button} kind=${list.length ? '' : 'main'} icon="plus" onClick=${onAdd}>${list.length ? 'Add another' : 'Choose a change'}</${Button}>`}<${ErrorNote} error=${error} /></${Card}>`;
}
function ChangeSheet({ c, saved, today, onClose }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(c.week, i)).filter(x => x >= today || x === c.date), started = saved && c.week <= today;
  const save = async f => {
    if (!f.text.trim()) throw new UserError('Write what you’ll change.');
    if (!days.includes(f.date)) throw new UserError('Choose a day.');
    if (!isTime(f.time)) throw new UserError('Choose a time.');
    await db.update('changes', c.id, old => ({ result: null, note: '', ...old, week: c.week, date: f.date, time: f.time, text: f.text.trim(), system: !!c.system, ...(started && { note: f.note.trim() }) }));
  };
  return html`<${Form} title=${c.system ? 'Change the system' : saved ? 'Edit change' : 'One change'} name=${`change.${c.id}`} start=${{ text: c.text ?? '', date: c.date ?? null, time: c.time ?? '', note: c.note ?? '' }} save=${save} onClose=${onClose} remove=${saved && { text: 'Delete this change', run: () => db.delete('changes', c.id) }}>${(f, set) => html`
    <${Area} label="What will you do differently?" hint=${c.system ? 'Make the right thing easier, or the wrong thing harder. Not “try harder”.' : 'One small thing.'} maxlength="300" value=${f.text} onValue=${v => set({ text: v })} />
    <${Chips} label="Which day?" value=${f.date} options=${days.map(x => [x, formatDay(x, { weekday: 'short', day: 'numeric' })])} onChange=${v => set({ date: v })} /><${Field} label="What time?" type="time" value=${f.time} onInput=${e => set({ time: e.target.value })} />
    ${started && html`<${Area} label="How did it go? (optional)" value=${f.note} onValue=${v => set({ note: v })} />`}`}</${Form}>`;
}

// ---- next week's shifts: a template for each day ----
function Shifts({ monday, today }) {
  const d = useLive(async () => { const [plans, templates] = await Promise.all([db.between('dayPlans', monday, addDays(monday, 6)), db.all('templates')]); return { plans: new Map(plans.map(p => [p.date, p])), templates: templates.sort((a, b) => a.name.localeCompare(b.name)) }; }, ['dayPlans', 'templates'], [monday]), [ask, setAsk] = useState(null);
  const { go, error } = useWrites(), set = (day, t) => go((t ? setDay(day, t) : clearDay(day)).then(() => setAsk(null)));
  if (!d) return null;
  const pick = (day, id) => { const t = d.templates.find(t => t.id === id) ?? null, plan = d.plans.get(day); if (id === 'own') return; go(wouldLose(day, plan, d.templates).then(why => why ? setAsk({ day, t, why }) : set(day, t))); };
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter(x => x >= today);
  return html`<${Card}><h2>Next week’s shifts</h2>${d.templates.length ? html`<div>${days.map(day => { const plan = d.plans.get(day), known = d.templates.some(t => t.id === plan?.templateId), value = known ? plan.templateId : plan ? 'own' : ''; return html`<div key=${day}><label class="row shift"><span class="row-text"><b>${formatDay(day, { weekday: 'long' })}</b><small>${formatDay(day, short)}${known && changedByHand(plan, d.templates) ? ', changed by you' : ''}</small></span>
        <select value=${value} onChange=${e => { pick(day, e.target.value); e.target.value = value; }}>${[['', 'Not set'], ...(plan && !known ? [['own', plan.templateName || 'Your own']] : []), ...d.templates.map(t => [t.id, t.name])].map(([v, t]) => html`<option value=${v} selected=${v === value}>${t}</option>`)}</select></label>
      ${ask?.day === day && html`<${Note} tone="warn" title=${ask.t ? `Use ${ask.t.name}?` : 'Clear this day?'} actions=${html`<${Button} kind="small main" onClick=${() => set(day, ask.t)}>${ask.t ? 'Replace' : 'Clear'}</${Button}><${Button} kind="small" onClick=${() => setAsk(null)}>Keep mine</${Button}>`}>You’ve ${ask.why}. This ${ask.t ? 'replaces' : 'removes'} them.</${Note}>`}</div>`; })}</div>`
    : html`<p class="muted">Make a template for each kind of day first, like a work shift or a day off.</p><a class="btn" href="#/routine/template/new">Add a template</a>`}<${ErrorNote} error=${error} /></${Card}>`;
}

// ---- the spending review and the monthly checks, each done in its own section ----
function Also({ d, monday, today }) {
  const x = useLive(async () => { const [ratings, snaps, ...any] = await Promise.all([db.all('pillarRatings'), ...['netWorth', 'accounts', 'pots', 'cars'].map(s => db.all(s))]); return { ratings, snaps: snaps.sort((a, b) => a.month.localeCompare(b.month)), money: any.some(l => l.length) }; }, ['pillarRatings', 'netWorth', 'accounts', 'pots', 'cars']);
  if (!x) return null;
  const spend = moneyReviewDue(d.weeklyReviews, d.transactions, today), spent = d.weeklyReviews.some(r => r.id === moneyReview(monday)), rate = monthDue(x.ratings, today), net = x.money || x.snaps.length ? snapshotDue(x.snaps, today) : null, w = waist(d.measures, today), lastRated = x.ratings.map(r => r.month).sort().at(-1), now = t => html`<span class="warn-text">${t}</span>`;
  const rated = rate ? unrated(x.ratings, rate).length : 0;
  return html`<${Card} class="rows"><h2 class="row-title">Spending and monthly checks</h2>
    <${LinkRow} to="money/review" title="Sunday spending review" detail=${spent ? 'Done' : spend ? now('Not done yet') : 'No spending to review'} />
    <${LinkRow} to="mind/pillars" title="Pillar ratings" detail=${rate ? now(rated < PILLARS.length ? `${rated} left to rate for ${monthName(rate, false)}` : `Rate ${monthName(rate, false)}`) : `${monthName(lastRated ?? monthOf(today), false)} is rated`} />
    <${LinkRow} to="money/net-worth" title="Net worth" detail=${net ? now(`Save ${monthName(net, false)}’s`) : x.snaps.length ? `${monthName(x.snaps.at(-1).month, false)} is saved` : 'Add accounts and pots first'} />
    <${LinkRow} to="body/waist" title="Waist" detail=${w.isDue ? now(w.last ? 'Due now' : 'Not measured yet') : `${one(w.last.value)} cm. Next on ${formatDay(w.due, short)}`} /></${Card}>`;
}

// ---- trends ----
let weeks = SPANS[0]; // kept while you move between the list and a chart
const useSpan = () => { const [n, set] = useState(weeks); return [n, html`<${Choice} label="How long" value=${n} options=${SPANS.map(s => [s, `${s} weeks`])} onChange=${v => { weeks = v; set(v); }} />`]; };
const compare = (t, n) => t.before.text === null ? `No data for the ${n} weeks before` : t.way ? `${t.way > 0 ? 'Up' : 'Down'} from ${t.before.text}` : `Same as the ${n} weeks before`;
const tone = t => t.good > 0 ? 'good-text' : t.good < 0 ? 'warn-text' : '';
const LATER = { bed: ['Later than', 'Earlier than'], up: ['Later than', 'Earlier than'] };
const words = (m, t, n) => LATER[m.id] && t.way ? `${LATER[m.id][t.way > 0 ? 0 : 1]} ${t.before.text}` : compare(t, n);
function Trends({ d, today }) {
  const [n, picker] = useSpan(), all = useMemo(() => MEASURES.map(m => [m, trend(m, d, today, n)]), [d, today, n]), some = all.filter(([, t]) => t.now.text !== null), none = all.filter(([, t]) => t.now.text === null);
  return html`${picker}<p class="muted">The average week, next to the ${n} weeks before. Weeks with nothing logged are left out. For gym, learning and deep work they count as zero, from your first one on.</p>
    ${GROUPS.map(g => [g, some.filter(([m]) => m.group === g)]).filter(([, l]) => l.length).map(([g, l]) => html`<${Card} class="rows board" key=${g}><h2 class="row-title">${g}</h2>${l.map(([m, t]) => html`<a class="row" key=${m.id} href=${`#/review/trends/${m.id}`}><span class="row-text"><b>${titleOf(m, d, today)}</b><small class=${tone(t)}>${words(m, t, n)}</small>${t.now.weeks < n && html`<small>From ${t.now.weeks} of ${n} weeks</small>`}</span><${Spark} values=${t.list.map(w => w.n)} /><span class="score">${t.now.text}</span></a>`)}</${Card}>`)}
    ${none.length > 0 && html`<${Card}><h2>No data yet</h2><p class="muted">${none.map(([m]) => titleOf(m, d, today)).join(', ')}.</p></${Card}>`}`;
}
function Trend({ d, today, m }) {
  const [n, picker] = useSpan(), t = useMemo(() => trend(m, d, today, n), [d, today, m, n]), got = t.list.filter(w => w.n !== null), name = titleOf(m, d, today), f = v => m.show(v, d);
  return html`${picker}<${Card}><h2>${name}</h2>${t.now.text === null ? html`<p class="muted">Nothing logged in these ${n} weeks.</p>` : html`<p class="big">${t.now.text}</p><p class="muted">the average week, from ${t.now.weeks} of ${n} weeks. <span class=${tone(t)}>${words(m, t, n)}.</span></p>
      <${LineChart} key=${n} points=${got.map(w => ({ date: w.monday, value: m.id === 'sleep' ? w.n / 36e5 : m.id === 'spending' ? w.n / 100 : m.id === 'learning' || m.id === 'screen' ? w.n / 60 : w.n }))} span=${[t.list[0].monday, t.list.at(-1).monday]} gap=${7} label=${`${name}, week by week`} say=${p => weekName(p.date, today)} format=${v => f(m.id === 'sleep' ? v * 36e5 : m.id === 'spending' ? v * 100 : m.id === 'learning' || m.id === 'screen' ? v * 60 : v)} axis=${m.id === 'bed' || m.id === 'up' ? f : undefined} />`}</${Card}>
    <${Card} class="rows board"><h2 class="row-title">Week by week</h2>${[...t.list].reverse().map(w => html`<a class="row" key=${w.monday} href=${`#/review/week/${w.monday}`}><span class="row-text"><b>${weekName(w.monday, today)}</b>${w.detail.length > 0 && html`<small>${upper(w.detail.join(', '))}</small>`}</span>${w.text ? html`<span class="score">${w.text}</span>` : html`<span class="value">No data</span>`}</a>`)}</${Card}>`;
}

// ---- patterns ----
function Patterns({ d, today }) {
  const all = useMemo(() => patterns(d, today), [d, today]), ready = all.filter(p => p.ready && p.rows.length), wait = all.filter(p => !p.ready && p.weeks > 0), most = Math.max(0, ...wait.map(p => p.weeks));
  return html`<p class="muted">Counts from the last ${WINDOW} weeks, using only days with something logged. They show what happened together, not why.</p>
    ${ready.map(p => html`<${Card} class="rows board" key=${p.id}><h2 class="row-title">${p.title}</h2>${p.rows.map(r => html`<div class="row" key=${r.label}><span class="row-text">${r.label}</span><span class="score">${r.n} of ${r.of}</span></div>`)}${p.unit === 'reviews' && html`<p class="muted small-text">Out of your reviews.</p>`}</${Card}>`)}
    ${!ready.length && html`<${Card}><h2>Not enough yet</h2><p>Patterns start once there are ${ENOUGH} weeks to count.${most ? ` You have ${plural(most, 'week')} so far.` : ''}</p></${Card}>`}
    ${ready.length > 0 && wait.length > 0 && html`<p class="muted">Still to come, at ${ENOUGH} weeks each: ${wait.map(p => `${p.title.toLowerCase()} (${p.weeks})`).join(', ')}.</p>`}`;
}

// ---- on Today: that it's due, or that you have a change today. Never what you wrote. ----
const LOGGED = ['salah', 'quranLog', 'ticks', 'gymSessions', 'measures', 'urges', 'screenTime', 'sleep', 'focusSessions', 'transactions'];
export function ReviewNow({ today }) {
  const d = useLive(async () => {
    const [reviews, mine] = await Promise.all([db.all('weeklyReviews'), db.between('changes', today, today)]), monday = reviewDue(reviews, today);
    return { due: monday && (await Promise.all(LOGGED.map(s => db.between(s, monday, addDays(monday, 6))))).some(l => l.length) ? monday : null, changes: mine.filter(c => !c.result).sort((a, b) => a.time.localeCompare(b.time)) };
  }, ['weeklyReviews', 'changes', ...LOGGED], [today]);
  return d && (d.due || d.changes.length > 0) && html`<${Card} class="rows">${d.due && html`<${LinkRow} to=${`review/week/${d.due}`} icon="review" title="Sunday review" detail=${d.due === mondayOf(today) ? 'Look back, then choose 1 or 2 changes' : 'Last week isn’t reviewed yet'} />`}${d.changes.map(c => html`<${LinkRow} key=${c.id} to="review" icon="review" title="A change you chose for today" detail=${`At ${c.time}`} />`)}</${Card}>`;
}
