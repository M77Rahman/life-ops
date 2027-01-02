import { html, useState, useLive, useStore, useAction, useDraft, useWrites, Page, Card, Button, LinkRow, Field, Chips, Select, Sheet, Note, ErrorNote, Tick, Remove } from '../ui/kit.js';
import { useDay, useNow } from '../ui/day.js';
import { db } from '../core/db.js';
import { addDays, isDay, formatDay, mondayOf } from '../core/dates.js';
import { prayer, timesFor, nextPrayer, showTime, londonDay, onLondonTime, readSettings, TIMES, METHODS, HIGH_LATITUDE, SHAFAQ, ANGLES, MAX_ADJUST } from '../core/prayer.js';
import { UserError, uid, plural } from '../core/util.js';
import { PRAYERS } from '../logic/day.js';
import { dayName } from '../logic/tasks.js';
import { SUNNAH, WITR, byDay, complete, streak, score, prayed, toMakeUp, madeUp, notLogged, prayerName, readId, addPages, khatm, pagesUpTo } from '../logic/deen.js';
import { DayBar, Salah, StatusPicker, ReasonSheet, logStatus, tapWitr } from './salah-ui.js';
import { current, phase, fastDay, taraweehNight, isFriday, fastsOwed, learned, LEARN } from '../logic/dhikr.js';
import { HifzCard, Hifz } from './hifz.js';
import { DhikrCard, Dhikr, FridayCard, SunnahCard, SunnahPage, Knowledge, Fasting } from './dhikr.js';
import { RamadanDay, Ramadan, Umrah, UMRAH, ReturnToday, seasonDetail } from './seasons.js';

const short = { weekday: 'short', day: 'numeric', month: 'short' };
const back = { to: 'deen', label: 'Deen' };

// Every Deen record, gathered once. undefined until it has loaded.
const useDeen = () => useLive(async () => {
  const [salah, quran, ticks, khatms, fasts, seasons] = await Promise.all(['salah', 'quranLog', 'ticks', 'khatms', 'fasts', 'seasons'].map(s => db.all(s)));
  return { salah, quran, khatms, fasts, seasons, days: byDay({ salah, quran, ticks, fasts }), active: khatms.find(k => !k.finishedOn && !k.stoppedOn) ?? null };
}, ['salah', 'quranLog', 'ticks', 'khatms', 'fasts', 'seasons']);
function Season({ what: What, ...p }) { const all = useDeen(); return all && html`<${What} all=${all} ...${p} />`; }

export function Deen({ page, sub }) {
  const today = useDay();
  if (page === 'times') return html`<${Page} title="Prayer times" back=${back}><${Times} /></${Page}>`;
  if (page === 'makeup') return html`<${Page} title="Make-up list" back=${back}><${MakeUp} today=${today} /></${Page}>`;
  if (page === 'quran') return html`<${Page} title="Quran" back=${back}><${Quran} today=${today} /></${Page}>`;
  if (page === 'hifz') return html`<${Hifz} key=${sub} sub=${sub} today=${today} />`;
  if (page === 'dhikr') return html`<${Dhikr} key=${sub} id=${sub} today=${today} />`;
  if (page === 'sunnah') return html`<${Page} title="Sunnah of the week" back=${back}><${SunnahPage} today=${today} /></${Page}>`;
  if (page === 'knowledge') return html`<${Page} title="Knowledge" back=${back}><${Knowledge} today=${today} /></${Page}>`;
  if (page === 'fasting') return html`<${Page} title="Fasting" back=${back}><${Fasting} today=${today} /></${Page}>`;
  if (page === 'ramadan') return html`<${Page} title="Ramadan" back=${sub ? { to: 'deen/ramadan', label: 'Ramadan' } : back}><${Season} what=${Ramadan} key=${sub} today=${today} sub=${sub} /></${Page}>`;
  if (page === 'umrah') return html`<${Page} title=${UMRAH[sub] ?? 'Umrah'} back=${UMRAH[sub] ? { to: 'deen/umrah', label: 'Umrah' } : back}><${Season} what=${Umrah} key=${sub} today=${today} sub=${sub} /></${Page}>`;
  const past = isDay(page) && page < today;
  return html`<${Day} key=${past ? page : 'now'} day=${past ? page : today} today=${today} />`;
}

function Day({ day, today }) {
  const all = useDeen(), now = day === today;
  const d = all?.days.get(day), owed = all ? toMakeUp(all.salah).length : 0, gaps = all ? notLogged(all.salah, today).length : 0, extra = score(d);
  const learnt = useLive(async () => learned(await db.all('knowledgeLog'), mondayOf(today)), ['knowledgeLog'], [today]);
  const ramadan = all && current(all.seasons, 'ramadan', day), umrah = all && current(all.seasons, 'umrah', day), fasts = all ? fastsOwed(all.fasts).length : 0;
  return html`<${Page} title=${now ? 'Deen' : formatDay(day)} back=${!now && back}>
    <${DayBar} day=${day} today=${today} base="deen" />
    ${now && !onLondonTime() && html`<${Note} title="These are London times">Your phone is set to another time zone.</${Note}>`}
    ${all && (now ? html`<${Streak} days=${all.days} today=${today} />` : complete(d) && html`<p class="good-text">A full day: salah, Quran and hifz.</p>`)}
    ${ramadan && (fastDay(ramadan, day) || taraweehNight(ramadan, day)) && html`<${RamadanDay} s=${ramadan} d=${d} day=${day} />`}
    ${umrah && phase(umrah, day).at === 'return' && html`<${ReturnToday} day=${day} d=${d} />`}
    <${Salah} day=${day} today=${today} />
    ${all && html`<${SunnahWitr} d=${d} day=${day} today=${today} /><${Pages} all=${all} day=${day} today=${today} /><${HifzCard} done=${d?.hifz} day=${day} today=${today} />
    ${now && html`<${DhikrCard} d=${d} />`}${isFriday(day) && html`<${FridayCard} d=${d} day=${day} />`}<${SunnahCard} d=${d} day=${day} />
    <${Card}><div class="between"><h2>Extra score</h2><b class="score">${extra.total}</b></div>
      <p class="muted">${extra.parts.length ? extra.parts.map(([name, n]) => `${name} ${n}`).join(', ') : 'One point each for jamaat, mosque, each sunnah, witr, pages after the first, listening, each finished dhikr set, and the other extras.'}</p></${Card}>
    <${Card} class="rows"><${LinkRow} to="deen/makeup" title="Make-up list" detail=${[owed ? `${owed} to make up` : 'Nothing to make up', gaps && `${plural(gaps, 'day')} not fully logged`].filter(Boolean).join(', ')} />
      <${LinkRow} to="deen/quran" title="Khatm and listening" detail=${all.active ? `Page ${khatm(all.active, all.quran, today).done} of ${all.active.totalPages}` : 'No khatm started'} />
      <${LinkRow} to="deen/hifz" title="Hifz" detail="Page map, order and teacher log" />
      <${LinkRow} to="deen/knowledge" title="Knowledge" detail=${`${learnt ?? 0} of ${LEARN.times} sessions this week`} />
      <${LinkRow} to="deen/fasting" title="Fasting" detail=${fasts ? `${fasts} to make up` : 'Log a fast'} />
      <${LinkRow} to="deen/ramadan" title="Ramadan" detail=${seasonDetail(ramadan, day)} /><${LinkRow} to="deen/umrah" title="Umrah" detail=${seasonDetail(umrah, day)} />
      <${LinkRow} to="deen/times" title="Prayer times" detail="Coming days, method and adjustments" /></${Card}>`}
  </${Page}>`;
}

function Streak({ days, today }) {
  const s = streak(days, today), d = days.get(today), w = s.waiting;
  const parts = [[`${PRAYERS.filter(([p]) => prayed(d?.salah[p])).length} of 5 salah`, PRAYERS.every(([p]) => prayed(d?.salah[p]))], ['Quran page', d?.pages > 0], ['Hifz', !!d?.hifz]];
  return html`<section class="now streak"><div><small>Core streak</small><b>${plural(s.current, 'day')}</b><small>Best: ${plural(s.best, 'day')}</small></div>
      <div><small>Today</small>${parts.map(([t, ok]) => html`<span class=${ok ? 'on' : ''}>${ok ? '✓' : '○'} ${t}</span>`)}</div></section>
    ${w && html`<${Note} tone="warn" title=${`Finish ${formatDay(w.day, { weekday: 'long' })} to keep your ${w.streak}-day streak`} actions=${html`<a class="btn small main" href=${`#/deen/${w.day}`}>Log it</a>`}>Not logged: ${w.missing.join(', ')}.</${Note}>`}`;
}

function SunnahWitr({ d, day, today }) {
  const { go, error } = useWrites(), [open, setOpen] = useState(false), w = d?.salah.witr;
  const n = SUNNAH.reduce((t, [id, , r]) => t + (d?.sunnah.has(id) ? r : 0), 0);
  return html`<${Card}><div class="between"><h2>Sunnah</h2><small>${n} of 12 rak’ahs</small></div>
    <div>${SUNNAH.map(([id, label, r]) => html`<${Tick} key=${id} label=${label} detail=${`${r} rak’ahs`} on=${!!d?.sunnah.has(id)}
      onChange=${on => go(db.update('ticks', `${day}|sunnah|${id}`, old => ({ ...old, date: day, item: `sunnah|${id}`, value: on ? r : 0 })))} />`)}
      <${Tick} label="Witr" detail=${w && !prayed(w) ? WITR.find(([v]) => v === w.status)[1] : '3 rak’ahs, wajib'} on=${prayed(w) || w?.status === 'madeup'} onOpen=${() => setOpen(!open)}
        onChange=${on => go(tapWitr(day, today, on))} /></div>
    ${open ? html`<${StatusPicker} id="witr" day=${day} today=${today} log=${w} go=${go} />` : html`<button type="button" class="link" onClick=${() => setOpen(true)}>Missed witr?</button>`}
    <${ErrorNote} error=${error} /></${Card}>`;
}

const finishKhatm = (k, today) => db.update('khatms', k.id, old => old && { ...old, finishedOn: today });
function Pages({ all, day, today }) {
  const k = all.active && all.active.startDate <= day ? all.active : null, id = readId(day, k);
  const n = all.days.get(day)?.pages ?? 0, here = all.quran.find(l => l.id === id)?.pages ?? 0, p = k && khatm(k, all.quran, today);
  const { go, error } = useWrites(), [upTo, setUpTo] = useState(false), [listen, setListen] = useState(false), finish = useAction(() => finishKhatm(k, today));
  const add = x => go(db.update('quranLog', id, old => addPages(old, day, k, x, k ? here + p.left : Infinity)));
  // Pages may also have been logged that day before this khatm was started.
  const from = here ? id : all.quran.find(l => l.kind === 'read' && l.date === day && l.pages)?.id;
  const less = () => go(db.update('quranLog', from, old => old && { ...old, pages: Math.max(0, old.pages - 1) }));
  const heard = all.quran.filter(l => l.kind === 'listen' && l.date === day);
  return html`<${Card}><div class="target"><div class="tick-text"><h2>Quran</h2><small class=${n ? 'good-text' : ''}>${plural(n, 'page')} read ${day === today ? 'today' : 'this day'}</small></div>
      <button type="button" class="round" aria-label="One page less" disabled=${!from} onClick=${less}>−</button>
      <button type="button" class="round main" aria-label="One page more" disabled=${k && !p.left} onClick=${() => add(1)}>+</button>
      ${k && html`<div class="bar"><div style=${{ width: `${p.percent}%` }}></div></div>`}</div>
    ${k && html`<p class="muted">Khatm: page ${p.done} of ${k.totalPages}${p.perDay ? `, ${p.perDay} a day to finish on time` : ''}</p>`}
    ${k && !p.left && html`<p class="muted">You’ve reached the last page. Mark it finished to keep logging pages.</p><${Button} kind="main" busy=${finish.busy} onClick=${finish.run}>Mark this khatm finished</${Button}>`}
    ${heard.length > 0 && html`<p class="muted">Listened: ${heard.map(l => l.what).join(', ')}</p>`}
    <div class="pair">${k && day === today ? html`<${Button} onClick=${() => setUpTo(true)}>I’m on page…</${Button}>` : html`<a class="btn" href="#/deen/quran">${k ? 'Khatm' : 'Start a khatm'}</a>`}<${Button} onClick=${() => setListen(true)}>Log listening</${Button}></div>
    <${ErrorNote} error=${error ?? finish.error} />
    ${upTo && html`<${UpToSheet} k=${k} id=${id} logs=${all.quran} today=${today} onClose=${() => setUpTo(false)} />`}
    ${listen && html`<${ListenSheet} day=${day} today=${today} onClose=${() => setListen(false)} />`}</${Card}>`;
}

function UpToSheet({ k, id, logs, today, onClose }) {
  const draft = useDraft('khatmPage', { page: '' });
  const save = useAction(async () => {
    const pages = pagesUpTo(k, logs, today, Number(draft.form.page));
    await db.update('quranLog', id, old => ({ ...old, date: today, kind: 'read', khatmId: k.id, pages })); await draft.clear(); onClose();
  });
  if (!draft.form) return null;
  return html`<${Sheet} title="Where are you up to?" draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="Last page you finished" hint="Today’s pages are worked out from this" inputmode="numeric" value=${draft.form.page} onInput=${e => draft.set({ page: e.target.value })} />
    <${ErrorNote} error=${save.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}></form></${Sheet}>`;
}

// ---- make-up list ----
function MakeUp({ today }) {
  const salah = useLive(() => db.all('salah'), ['salah']), { go, error } = useWrites(), [why, setWhy] = useState(null), [many, setMany] = useState(30);
  if (!salah) return null;
  const owed = toMakeUp(salah), done = madeUp(salah), gaps = notLogged(salah, today);
  const counts = [...PRAYERS.map(([p]) => p), 'witr'].map(p => [prayerName(p), owed.filter(s => s.prayer === p).length]).filter(([, n]) => n);
  return html`<${ErrorNote} error=${error} />
    <${Card} title=${owed.length ? `${owed.length} to make up` : 'Nothing to make up'}>
      ${counts.length > 0 && html`<p class="muted">${counts.map(([n, c]) => `${n} ${c}`).join(', ')}</p>`}
      <div>${owed.slice(0, many).map(s => html`<div class="row" key=${s.id}><button type="button" class="tick-text" onClick=${() => setWhy(s)}><span>${prayerName(s.prayer)}</span><small>${formatDay(s.date, short)} · ${s.reason || 'Add a reason'}</small></button>
        <button type="button" class="btn small main" aria-label=${`Made up ${prayerName(s.prayer)}, ${formatDay(s.date, short)}`} onClick=${() => go(logStatus(s.date, today, s.prayer, 'madeup'))}>Made up</button></div>`)}</div>
      ${owed.length > many && html`<${Button} onClick=${() => setMany(many + 30)}>Show more</${Button}>`}
      <p class="muted">Missed salah and witr land here by themselves. Making one up clears it from the list, but doesn’t bring the streak back.</p></${Card}>
    ${gaps.length > 0 && html`<h2>Not fully logged</h2><${Card} class="rows">${gaps.map(g => html`<${LinkRow} key=${g.day} to=${`deen/${g.day}`} title=${dayName(g.day, today)} detail=${g.names.join(', ')} />`)}</${Card}>`}
    ${done.length > 0 && html`<h2>Made up</h2><${Card}><div>${done.slice(0, 20).map(s => html`<div class="row" key=${s.id}><span class="row-text">${prayerName(s.prayer)}, ${formatDay(s.date, short)}<small>Made up ${dayName(s.madeUpOn, today).replace(/^(Today|Yesterday)$/, w => w.toLowerCase())}</small></span>
      <button type="button" class="btn small" aria-label=${`Undo ${prayerName(s.prayer)}, ${formatDay(s.date, short)}`} onClick=${() => go(logStatus(s.date, today, s.prayer, 'missed'))}>Undo</button></div>`)}</div></${Card}>`}
    ${why && html`<${ReasonSheet} log=${why} onClose=${() => setWhy(null)} />`}`;
}

// ---- Quran page ----
function Quran({ today }) {
  const all = useDeen(), [edit, setEdit] = useState(undefined), [listen, setListen] = useState(undefined), [many, setMany] = useState(20);
  const finish = useAction(k => finishKhatm(k, today));
  if (!all) return null;
  const k = all.active, p = k && khatm(k, all.quran, today), past = all.khatms.filter(x => x.finishedOn).sort((a, b) => b.finishedOn.localeCompare(a.finishedOn));
  const heard = all.quran.filter(l => l.kind === 'listen').sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)), total = week.reduce((n, d) => n + (all.days.get(d)?.pages ?? 0), 0);
  return html`<${Card} title="Khatm">${k ? html`
      <div class="big">${p.percent}%</div><div class="bar"><div style=${{ width: `${p.percent}%` }}></div></div>
      <p>Page ${p.done} of ${k.totalPages}, ${p.left} left</p>
      <p class="muted">Started ${formatDay(k.startDate, { day: 'numeric', month: 'short' })}${k.targetDate ? `. To finish by ${formatDay(k.targetDate, { day: 'numeric', month: 'short' })}: ${p.overdue ? 'that date has passed' : p.left ? `${plural(p.perDay, 'page')} a day` : 'done'}` : ''}</p>
      <${ErrorNote} error=${finish.error} />
      ${!p.left && html`<${Button} kind="main" busy=${finish.busy} onClick=${() => finish.run(k)}>Mark this khatm finished</${Button}>`}
      <${Button} onClick=${() => setEdit(k)}>Edit khatm</${Button}>` : html`
      <p class="muted">Track your way through the whole Quran. Your daily pages move it along.</p><${Button} kind="main" icon="plus" onClick=${() => setEdit(null)}>Start a khatm</${Button}>`}
      ${past.length > 0 && html`<p class="muted">Finished: ${past.map(x => formatDay(x.finishedOn, { day: 'numeric', month: 'short', year: 'numeric' })).join(', ')}</p>`}</${Card}>
    <${Card}><div class="between"><h2>Last 7 days</h2><small>${plural(total, 'page')}</small></div>
      <div class="week">${week.map(d => html`<div key=${d}><b class=${all.days.get(d)?.pages ? 'good-text' : ''}>${all.days.get(d)?.pages ?? 0}</b><small>${formatDay(d, { weekday: 'short' })}</small></div>`)}</div></${Card}>
    <${Card}><div class="between"><h2>Listening log</h2><button type="button" class="link" onClick=${() => setListen(null)}>Add</button></div>
      ${heard.length ? html`<div>${heard.slice(0, many).map(l => html`<button type="button" class="row" key=${l.id} onClick=${() => setListen(l)}><span class="row-text">${l.what}<small>${dayName(l.date, today)}${l.minutes ? ` · ${l.minutes} min` : ''}</small></span></button>`)}</div>` : html`<p class="muted">Nothing logged yet.</p>`}
      ${heard.length > many && html`<${Button} onClick=${() => setMany(many + 20)}>Show more</${Button}>`}</${Card}>
    ${edit !== undefined && html`<${KhatmSheet} k=${edit} today=${today} onClose=${() => setEdit(undefined)} />`}
    ${listen !== undefined && html`<${ListenSheet} log=${listen} day=${today} today=${today} onClose=${() => setListen(undefined)} />`}`;
}

function KhatmSheet({ k, today, onClose }) {
  const draft = useDraft(k ? `khatm.${k.id}` : 'khatm.new', k ? { id: k.id, total: String(k.totalPages), start: String(k.startPage), targetDate: k.targetDate ?? '' } : { id: uid(), total: '', start: '1', targetDate: '' });
  const f = draft.form, [sure, setSure] = useState(false), close = async () => { await draft.clear(); onClose(); };
  const whole = (v, lo, hi, msg) => { const n = Number(v); if (v.trim() === '' || !Number.isInteger(n) || n < lo || n > hi) throw new UserError(msg); return n; };
  const save = useAction(async () => {
    const totalPages = whole(f.total, 1, 2000, 'Type how many pages your mushaf has.'), startPage = whole(f.start, 1, totalPages, `The starting page should be from 1 to ${totalPages}.`);
    if (f.targetDate && (!isDay(f.targetDate) || (f.targetDate < today && f.targetDate !== k?.targetDate))) throw new UserError('Choose a finish date from today on.');
    await db.update('khatms', f.id, old => ({ startDate: today, ...old, totalPages, startPage, targetDate: f.targetDate || null })); await close();
  });
  const stop = useAction(async () => { if (!sure) { setSure(true); return; } await db.update('khatms', k.id, old => old && { ...old, stoppedOn: today }); await close(); });
  if (!f) return null;
  return html`<${Sheet} title=${k ? 'Edit khatm' : 'Start a khatm'} draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="Pages in your mushaf" hint="The number on its last page. Editions differ" inputmode="numeric" value=${f.total} onInput=${e => draft.set({ total: e.target.value })} />
    <${Field} label="Starting page" hint="1, unless you’re already part of the way through" inputmode="numeric" value=${f.start} onInput=${e => draft.set({ start: e.target.value })} />
    <${Field} label="Finish by (optional)" type="date" value=${f.targetDate} onInput=${e => draft.set({ targetDate: e.target.value })} />
    <${ErrorNote} error=${save.error ?? stop.error} /><${Button} type="submit" kind="main" busy=${save.busy}>${k ? 'Save' : 'Start'}</${Button}>
    ${k && html`<${Button} kind="danger" busy=${stop.busy} onClick=${stop.run}>${sure ? 'Tap again to stop' : 'Stop this khatm'}</${Button}><p class="muted">The pages you’ve read stay in your log.</p>`}</form></${Sheet}>`;
}

function ListenSheet({ log, day, today, onClose }) {
  const draft = useDraft(log ? `listen.${log.id}` : 'listen.new', log ? { id: log.id, what: log.what, minutes: log.minutes ? String(log.minutes) : '', date: log.date } : { id: uid(), what: '', minutes: '', date: day });
  const f = draft.form, close = async () => { await draft.clear(); onClose(); };
  const save = useAction(async () => {
    const what = f.what.trim(), minutes = f.minutes.trim() ? Number(f.minutes) : null;
    if (!what) throw new UserError('Write what you listened to.');
    if (minutes !== null && !(Number.isInteger(minutes) && minutes > 0 && minutes <= 1440)) throw new UserError('Minutes should be a whole number.');
    if (!isDay(f.date) || f.date > today) throw new UserError('Choose today or an earlier day.');
    await db.update('quranLog', f.id, old => ({ ...old, date: f.date, kind: 'listen', what, minutes })); await close();
  });
  if (!f) return null;
  return html`<${Sheet} title=${log ? 'Edit listening' : 'Log listening'} draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="What you listened to" hint="A surah, reciter or both" maxlength="200" value=${f.what} onInput=${e => draft.set({ what: e.target.value })} />
    <${Field} label="Minutes (optional)" inputmode="numeric" value=${f.minutes} onInput=${e => draft.set({ minutes: e.target.value })} />
    <${Field} label="Day" type="date" max=${today} value=${f.date} onInput=${e => draft.set({ date: e.target.value })} />
    <${ErrorNote} error=${save.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>
    ${log && html`<${Remove} run=${async () => { await db.delete('quranLog', log.id); await close(); }} />`}</form></${Sheet}>`;
}

// ---- prayer times ----
function Times() {
  const { settings: s } = useStore(prayer), now = useNow(), today = londonDay(now), next = nextPrayer(now, s), { go, error } = useWrites(), [sure, setSure] = useState(false);
  const set = patch => go(prayer.change(v => ({ ...v, ...patch }))), moon = s.method === 'MoonsightingCommittee';
  const nudge = (k, n) => go(prayer.change(v => ({ ...v, adjust: { ...v.adjust, [k]: Math.max(-MAX_ADJUST, Math.min(MAX_ADJUST, v.adjust[k] + n)) } })));
  return html`<p class="muted">London. Next: ${next.name} at ${showTime(next.at)}.</p>
    <${Card} title="Next 7 days"><div class="scroll"><table class="times"><thead><tr><th></th>${TIMES.map(([, n]) => html`<th>${n}</th>`)}</tr></thead>
      <tbody>${Array.from({ length: 7 }, (_, i) => addDays(today, i)).map(d => { const t = timesFor(d, s); return html`<tr key=${d} class=${d === today ? 'current' : ''}><th>${formatDay(d, { weekday: 'short', day: 'numeric' })}</th>${TIMES.map(([k]) => html`<td>${showTime(t[k])}</td>`)}</tr>`; })}</tbody></table></div></${Card}>
    <${ErrorNote} error=${error} />
    <${Card} title="Method">
      <${Select} label="Calculation method" value=${s.method} options=${METHODS} onChange=${v => set({ method: v })} />
      ${s.method === 'Other' && html`<div class="pair">${[['fajrAngle', 'Fajr angle'], ['ishaAngle', 'Isha angle']].map(([k, label]) => html`<${Angle} key=${k} label=${label} value=${s[k]} onSave=${v => set({ [k]: v })} />`)}</div>`}
      <${Chips} label="High-latitude rule" value=${s.highLatitude} options=${HIGH_LATITUDE} onChange=${v => set({ highLatitude: v })} />
      <p class="muted">${moon ? 'Moonsighting has its own rule for London’s short nights, so this choice only matters if you change the method.' : 'Used when the summer night is too short for the normal Fajr and Isha angles.'}</p>
      ${moon && html`<${Chips} label="Twilight for Isha (shafaq)" value=${s.shafaq} options=${SHAFAQ} onChange=${v => set({ shafaq: v })} />`}
      <p class="muted">Asr is Hanafi: second mithl.</p></${Card}>
    <${Card} title="Adjust by minutes"><p class="muted">Match your mosque’s timetable. Changes show above straight away.</p>
      <div>${TIMES.map(([k, name]) => html`<div class="row" key=${k}><span class="row-text">${name}<small>${s.adjust[k] ? `${s.adjust[k] > 0 ? '+' : '−'}${Math.abs(s.adjust[k])} min` : 'No change'}</small></span>
        <button type="button" class="round" aria-label=${`${name} one minute earlier`} onClick=${() => nudge(k, -1)}>−</button><button type="button" class="round" aria-label=${`${name} one minute later`} onClick=${() => nudge(k, 1)}>+</button></div>`)}</div>
      <${Button} onClick=${() => { if (!sure) { setSure(true); return; } setSure(false); go(prayer.change(() => readSettings())); }}>${sure ? 'Tap again to reset everything' : 'Reset to the defaults'}</${Button}></${Card}>`;
}

function Angle({ label, value, onSave }) {
  const [text, setText] = useState(String(value)), n = Number(text), ok = text.trim() !== '' && n >= ANGLES[0] && n <= ANGLES[1];
  return html`<${Field} label=${label} inputmode="decimal" value=${text} hint=${ok ? '' : `From ${ANGLES[0]} to ${ANGLES[1]}`} onInput=${e => { setText(e.target.value); const v = Number(e.target.value); if (e.target.value.trim() && v >= ANGLES[0] && v <= ANGLES[1]) onSave(v); }} />`;
}
