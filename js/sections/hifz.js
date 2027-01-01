import { html, useState, useLive, useAction, useDraft, useWrites, Page, Card, Button, LinkRow, Field, Area, Chips, Sheet, Switch, Note, ErrorNote, Icon } from '../ui/kit.js';
import { db, req } from '../core/db.js';
import { addDays, isDay, formatDay, mondayOf, daysBetween } from '../core/dates.js';
import { UserError, uid, plural } from '../core/util.js';
import { dayName } from '../logic/tasks.js';
import { inUmrah } from '../logic/dhikr.js';
import { GRADES, grade, readHifz, plan, planDone, map, finishBy, setPages } from '../logic/hifz.js';

const short = { weekday: 'short', day: 'numeric', month: 'short' }, dm = { day: 'numeric', month: 'short' };
const back = { to: 'deen/hifz', label: 'Hifz' };
const SCALE = [0, 1, 2, 3, 4, 5, 6];
const STORES = ['hifzPages', 'hifzReviews', 'settings', 'seasons'];
const gather = ([pages, reviews, settings, seasons]) => ({ pages, reviews, seasons, ...readHifz(settings?.value) });
const useHifz = () => useLive(async () => gather(await Promise.all([db.all('hifzPages'), db.all('hifzReviews'), db.get('settings', 'hifz'), db.all('seasons')])), STORES);
const planFor = (data, day) => plan(data, day, { light: inUmrah(data.seasons, day) });
const logged = (data, day) => new Map(data.reviews.filter(r => r.date === day).map(r => [r.pageId, r]));

// Saves one result (or clears it with null) and, in the same step, whether hifz is
// done that day. Logging never takes a done day away; clearing a result can.
export const logRecital = (day, page, mistakes) => db.tx([...STORES, 'ticks'], 'readwrite', async t => {
  const id = `${day}|${page}`, all = s => req(t.objectStore(s).getAll());
  if (mistakes === null) await req(t.objectStore('hifzReviews').delete(id));
  else await db.change(t, 'hifzReviews', id, old => ({ ...old, date: day, pageId: page, mistakes }));
  const data = gather(await Promise.all([all('hifzPages'), all('hifzReviews'), req(t.objectStore('settings').get('hifz')), all('seasons')]));
  const p = planFor(data, day), done = planDone(p, logged(data, day));
  if (done) await db.change(t, 'ticks', `${day}|hifz`, old => ({ ...old, date: day, item: 'hifz', value: 1, kind: p.type }));
  else if (mistakes === null) await req(t.objectStore('ticks').delete(`${day}|hifz`));
});

const numbers = l => { const n = l.map(p => p.page); return n.length > 2 && n.every((x, i) => !i || x === n[i - 1] + 1) ? `${n[0]} to ${n.at(-1)}` : n.join(', '); };
const WHY = {
  sunday: () => 'Sunday: the week’s pages again, plus weak ones. No new page.',
  last: p => `No new page: page ${p.blockedBy.page} had ${plural(p.blockedBy.s.mistakes, 'mistake')}. Recite it with 2 or fewer and new pages start again the next day.`,
  missed: () => 'No new page yet: you’ve had 2 or more days off. New pages start again the day after nothing is overdue.',
  finished: () => 'Every page you’ve added is learnt. Keep them strong.',
  umrah: () => 'Light revision during Umrah. No new page.',
};

// The card on the Deen page.
export function HifzCard({ done, day, today }) {
  const data = useHifz(), { go, error } = useWrites(), id = `${day}|hifz`;
  if (!data) return null;
  const head = html`<div class="between"><h2>Hifz</h2><small class=${done ? 'good-text' : ''}>${done ? 'Done' : 'Not done yet'}</small></div>`;
  const p = data.pages.length ? planFor(data, day) : null;
  if (!p?.needs.length) return html`<${Card}>${head}
    <${Chips} label="What was due?" value=${done} options=${[['new', 'New page'], ['revision', 'Scheduled revision']]} onChange=${v => go(v === done ? db.delete('ticks', id) : db.update('ticks', id, old => ({ ...old, date: day, item: 'hifz', value: 1, kind: v })))} />
    <p class="muted">${data.pages.length ? 'Nothing is due from your map. Either one counts.' : 'Either one counts. Add your page numbers and the app works out what’s due each day.'}</p>
    <${ErrorNote} error=${error} /><a class="btn" href="#/deen/hifz">${data.pages.length ? 'Open hifz' : 'Add your pages'}</a></${Card}>`;
  const has = logged(data, day), all = p.sections.flatMap(([, l]) => l), n = all.filter(x => has.has(x.id)).length;
  return html`<${Card}>${head}${p.why && html`<p>${WHY[p.why](p)}</p>`}
    ${p.sections.map(([title, l]) => html`<p class="muted" key=${title}>${title}: ${numbers(l)}</p>`)}
    <div class="bar"><div style=${{ width: `${n / all.length * 100}%` }}></div></div>
    <a class=${`btn ${done ? '' : 'main'}`} href=${`#/deen/hifz${day === today ? '' : `/${day}`}`}>${n ? `${n} of ${all.length} recited` : 'Recite and log'}</a></${Card}>`;
}

export function Hifz({ sub, today }) {
  const data = useHifz(), para = /^para-(\d+)$/.exec(sub ?? '')?.[1], past = isDay(sub) && sub < today ? sub : null;
  if (para && !readHifz().order.includes(Number(para))) { location.hash = '#/deen/hifz'; return null; }
  const title = para ? `Para ${para}` : sub === 'teacher' ? 'Teacher log' : sub === 'order' ? 'Order to learn in' : past ? formatDay(past) : 'Hifz';
  return html`<${Page} title=${title} back=${past ? { to: `deen/${past}`, label: formatDay(past, short) } : sub ? back : { to: 'deen', label: 'Deen' }}>${data && (
    para ? html`<${Para} para=${Number(para)} data=${data} today=${today} />` : sub === 'teacher' ? html`<${Teacher} today=${today} />` : sub === 'order' ? html`<${Order} order=${data.order} />`
    : html`${data.pages.length > 0 && html`<${Recite} key=${past ?? today} data=${data} day=${past ?? today} past=${!!past} />`}${!past && html`<${PageMap} data=${data} today=${today} />`}`)}</${Page}>`;
}

const COUNTS = n => n ? ` The new page and the last ${n === 1 ? 'page' : `${n} pages`} count for your streak. Older pages are optional.` : ' The new page counts for your streak.';

// The day's list. One row is open at a time; choosing a number moves to the next.
function Recite({ data, day, past }) {
  const [pick, setPick] = useState(null), { go, error } = useWrites();
  const p = planFor(data, day), has = logged(data, day), all = p.sections.flatMap(([, l]) => l), open = pick ?? all.find(x => !has.has(x.id))?.id;
  if (!all.length) return html`<${Card}><p class="muted">Nothing is due on this day.</p></${Card}>`;
  const row = x => { const r = has.get(x.id); return html`<div class="recite" key=${x.id}>
    <button type="button" class="row" aria-expanded=${open === x.id ? 'true' : 'false'} onClick=${() => setPick(open === x.id ? '' : x.id)}><span class="row-text"><b>Page ${x.page}</b><small>Para ${x.para}${x.s ? `. Last: ${plural(x.s.mistakes, 'mistake')}, ${ago(x.s.date, day, past)}` : x.known ? '. Not recited in the app yet' : '. New'}</small></span>
      <span class=${`badge ${r ? grade(r.mistakes) : ''}`}>${r ? GRADES[grade(r.mistakes)] : 'To recite'}</span></button>
    ${open === x.id && html`<${Mistakes} page=${x.page} value=${r?.mistakes} onPick=${n => { setPick(null); go(logRecital(day, x.id, n)); }} onClear=${r && (() => go(logRecital(day, x.id, null)))} />`}</div>`; };
  return html`${p.why && html`<${Note} title="Revision day">${WHY[p.why](p)}</${Note}>`}
    ${planDone(p, has) ? html`<p class="good-text">Hifz is done for ${all.every(x => has.has(x.id)) ? 'this day' : 'this day. The rest keeps your older pages strong'}.</p>` : html`<p class="muted">Recite in salah, then tap how many mistakes you made.${p.type === 'new' ? COUNTS(p.needs.length - 1) : ' The whole list counts for your streak.'}</p>`}
    <${ErrorNote} error=${error} />
    ${p.sections.map(([title, l]) => html`<${Card} key=${title}><div class="between"><h2>${title}</h2><small>${l.filter(x => has.has(x.id)).length} of ${l.length}</small></div><div>${l.map(row)}</div></${Card}>`)}
    ${p.waiting > 0 && html`<p class="muted">${plural(p.waiting, 'more older page')} ${p.waiting === 1 ? 'is' : 'are'} due and will come up over the next days.</p>`}`;
}
const ago = (d, day, past) => { const n = daysBetween(d, day); return n === 1 ? past ? 'the day before' : 'yesterday' : `${n} days ${past ? 'before' : 'ago'}`; };

const Mistakes = ({ page, value, onPick, onClear }) => html`<div class="picker mistakes"><div class="scale seven" role="group" aria-label=${`Mistakes on page ${page}`}>${SCALE.map(n => html`
  <button type="button" key=${n} aria-pressed=${n === value ? 'true' : 'false'} aria-label=${`${n === 6 ? '6 or more' : n} ${n === 1 ? 'mistake' : 'mistakes'} on page ${page}`} onClick=${() => onPick(n)}>${n === 6 ? '6+' : n}</button>`)}</div>
  <div class="between scale-key"><small>Strong 0 to 2</small><small>Okay 3 to 5</small><small>Weak 6+</small></div>${onClear && html`<${Button} kind="small" onClick=${onClear}>Clear this result</${Button}>`}</div>`;

// ---- the map ----
function PageMap({ data, today }) {
  const all = map(data, today), learnt = all.filter(p => p.state !== 'new').length;
  const today1 = logged(data, today), start = all.some(p => today1.has(p.id) && p.first === today) ? addDays(today, 1) : today;
  return html`${!data.pages.length && html`<${Note} title="Add your page numbers">Open a para and type the first and last page number from your own mushaf. Once the first one is in, the app plans each day.</${Note}>`}
    <div class="between"><h2>Map</h2><a class="link" href="#/deen/hifz/order">Change order</a></div>
    <${Card} class="rows">${data.order.map(para => { const l = all.filter(p => p.para === para), k = l.filter(p => p.state !== 'new').length, t = data.targets[para], by = t && finishBy(all, para, start);
      return html`<a class="row" key=${para} href=${`#/deen/hifz/para-${para}`}><span class="row-text"><b>Para ${para}</b><small>${l.length ? `Pages ${l[0].page} to ${l.at(-1).page}. ${k} of ${l.length} learnt` : 'Add page numbers'}</small>
        ${t && l.length > 0 && html`<small class=${by > t ? 'warn-text' : ''}>${by ? `Target ${formatDay(t, dm)}. At a page a day: about ${formatDay(by, dm)}` : `Target ${formatDay(t, dm)}. Done`}</small>`}
        ${l.length > 0 && html`<span class="bar"><span style=${{ width: `${k / l.length * 100}%` }}></span></span>`}</span><${Icon} name="chevron" /></a>`; })}</${Card}>
    ${all.length > 0 && html`<${Summary} all=${all} learnt=${learnt} />`}
    <${Card} class="rows"><${LinkRow} to="deen/hifz/teacher" title="Teacher log" detail="What your teacher heard each week" /></${Card}>`;
}
const Summary = ({ all, learnt }) => html`<${Card}><div class="between"><h2>${plural(learnt, 'page')} learnt</h2></div><p class="muted">${[['strong', 'strong'], ['okay', 'okay'], ['weak', 'weak'], ['known', 'not recited yet']].map(([s, n]) => [all.filter(p => p.state === s).length, n]).filter(([n]) => n).map(([n, t]) => `${n} ${t}`).join(', ') || 'Your first page is waiting.'}</p></${Card}>`;
const STATE = { ...GRADES, known: 'Learnt, not recited yet', new: 'Not learnt' };

function Para({ para, data, today }) {
  const all = map(data, today).filter(p => p.para === para), [edit, setEdit] = useState(false), [pick, setPick] = useState(null);
  return html`${all.length ? html`<${Card}><div class="between"><h2>Pages ${all[0].page} to ${all.at(-1).page}</h2><small>${all.filter(p => p.state !== 'new').length} of ${all.length} learnt</small></div>
      <div class="pages">${all.map(p => html`<button type="button" key=${p.id} class=${p.state} aria-label=${`Page ${p.page}, ${STATE[p.state]}`} onClick=${() => setPick(p.id)}>${p.page}</button>`)}</div>
      <div class="key">${Object.entries({ strong: 'Strong', okay: 'Okay', weak: 'Weak', known: 'Learnt, not recited', new: 'Not learnt' }).map(([s, t]) => html`<span key=${s}><i class=${s}></i>${t}</span>`)}</div></${Card}>`
    : html`<p class="muted">Look up the first and last page of para ${para} in your own mushaf. Editions differ, so the app won’t guess.</p>`}
    <${Button} kind=${all.length ? '' : 'main'} onClick=${() => setEdit(true)}>${all.length ? 'Edit page numbers and target' : 'Add page numbers'}</${Button}>
    ${edit && html`<${ParaSheet} para=${para} pages=${all} data=${data} onClose=${() => setEdit(false)} />`}
    ${pick && html`<${PageSheet} key=${pick} p=${all.find(p => p.id === pick)} today=${today} onClose=${() => setPick(null)} />`}`;
}

const whole = (v, what) => { const n = Number(v); if (!v.trim() || !Number.isInteger(n) || n < 1 || n > 2000) throw new UserError(`Type ${what} as a whole number.`); return n; };
function ParaSheet({ para, pages, data, onClose }) {
  const target = data.targets[para] ?? '', draft = useDraft(`para.${para}`, { first: pages.length ? String(pages[0].page) : '', last: pages.length ? String(pages.at(-1).page) : '', known: '', target });
  const f = draft.form;
  const save = useAction(async () => {
    const first = whole(f.first, 'the first page'), last = whole(f.last, 'the last page'), known = f.known.trim() ? whole(f.known, 'the page you know up to') : 0;
    if (last < first) throw new UserError('The last page is before the first page.');
    if (last - first >= 100) throw new UserError('That’s more than 100 pages for one para. Check the two numbers.');
    if (known && (known < first || known > last)) throw new UserError(`The page you know up to should be from ${first} to ${last}.`);
    if (f.target && !isDay(f.target)) throw new UserError('Choose a real target date.');
    await db.tx(['hifzPages', 'hifzReviews', 'settings'], 'readwrite', async t => {
      const old = await req(t.objectStore('hifzPages').getAll()), used = new Set((await req(t.objectStore('hifzReviews').getAll())).map(r => r.pageId));
      // Neighbouring paras can share one page, but no more.
      for (const q of data.order) { const o = old.filter(p => p.para === q).map(p => p.page); if (q !== para && o.filter(n => n >= first && n <= last).length > 1) throw new UserError(`Para ${q} already has some of those pages. Check the numbers.`); }
      const { keep, cut } = setPages(old, para, first, last), lost = cut.filter(p => p.known || used.has(p.id));
      if (lost.length) throw new UserError(`Page ${lost[0].page} is already learnt, so it can’t be taken out. Clear it first, or use a later last page.`);
      for (const p of cut) await req(t.objectStore('hifzPages').delete(p.id));
      for (const p of keep) await db.change(t, 'hifzPages', p.id, was => ({ ...was, ...p, known: p.known || (known > 0 && p.page <= known) }));
      await db.change(t, 'settings', 'hifz', s => { const v = readHifz(s?.value), targets = { ...v.targets }; if (f.target) targets[para] = f.target; else delete targets[para]; return { ...s, value: { ...v, targets } }; });
    });
    await draft.clear(); onClose();
  });
  if (!f) return null;
  const on = k => e => draft.set({ [k]: e.target.value });
  return html`<${Sheet} title=${`Para ${para}`} draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <div class="pair"><${Field} label="First page" inputmode="numeric" value=${f.first} onInput=${on('first')} /><${Field} label="Last page" inputmode="numeric" value=${f.last} onInput=${on('last')} /></div>
    <p class="muted">The numbers printed in your mushaf. You can change a single page later by tapping it.</p>
    <${Field} label="I already know up to page (optional)" hint="Marks those pages as learnt, so they come up for revision" inputmode="numeric" value=${f.known} onInput=${on('known')} />
    <${Field} label="Target date (optional)" type="date" value=${f.target} onInput=${on('target')} />
    <${ErrorNote} error=${save.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}></form></${Sheet}>`;
}

function PageSheet({ p, today, onClose }) {
  const draft = useDraft(`page.${p.id}`, { page: String(p.page) }), { go, error } = useWrites(), now = p.results.find(r => r.date === today), learnt = p.state !== 'new';
  const save = useAction(async () => { const page = whole(draft.form.page, 'the page number'); await db.update('hifzPages', p.id, old => old && { ...old, page }); await draft.clear(); onClose(); });
  if (!draft.form) return null;
  return html`<${Sheet} title=${`Page ${p.page}`} draft=${draft} onClose=${onClose}><div class="stack"><p>${STATE[p.state]}${p.s ? `. Comes back ${dayName(p.s.due, today).replace(/^(Today|Tomorrow|Yesterday)$/, w => w.toLowerCase())}` : ''}</p>
    ${!p.results.length && html`<${Switch} label="I already know this page" detail="It joins your revision" on=${p.known} onChange=${v => go(db.update('hifzPages', p.id, old => old && { ...old, known: v }))} />`}
    ${learnt && html`<div class="field"><span class="label">Recited today? Mistakes</span><${Mistakes} page=${p.page} value=${now?.mistakes} onPick=${n => go(logRecital(today, p.id, n))} onClear=${now && (() => go(logRecital(today, p.id, null)))} /></div>`}
    <${ErrorNote} error=${error ?? save.error} />
    <form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}><${Field} label="Page number in your mushaf" inputmode="numeric" value=${draft.form.page} onInput=${e => draft.set({ page: e.target.value })} />
      <${Button} type="submit" busy=${save.busy}>Save page number</${Button}></form>
    ${p.results.length > 0 && html`<div><h2>Results</h2>${[...p.results].reverse().slice(0, 12).map(r => html`<div class="row" key=${r.id}><span class="row-text">${dayName(r.date, today)}</span><span class=${`badge ${grade(r.mistakes)}`}>${r.mistakes === 6 ? '6 or more' : r.mistakes}, ${GRADES[grade(r.mistakes)].toLowerCase()}</span></div>`)}</div>`}</div></${Sheet}>`;
}

function Order({ order }) {
  const { go, error } = useWrites();
  const up = para => go(db.update('settings', 'hifz', s => { const v = readHifz(s?.value), o = [...v.order], i = o.indexOf(para); if (i < 1) return null; [o[i - 1], o[i]] = [o[i], o[i - 1]]; return { ...s, value: { ...v, order: o } }; }));
  return html`<p class="muted">New pages come from the top para first. Learnt pages aren’t affected.</p><${ErrorNote} error=${error} />
    <${Card} class="rows">${order.map((para, i) => html`<div class="row" key=${para}><span class="row-text"><b>Para ${para}</b></span><button type="button" class="btn small" disabled=${!i} aria-label=${`Move para ${para} up`} onClick=${() => up(para)}>Move up</button></div>`)}</${Card}>`;
}

// ---- teacher log ----
function Teacher({ today }) {
  const logs = useLive(() => db.all('teacherLog'), ['teacherLog']), [edit, setEdit] = useState(undefined), [many, setMany] = useState(20);
  if (!logs) return null;
  const list = [...logs].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)), week = list.filter(l => mondayOf(l.date) === mondayOf(today)).length;
  return html`<p class=${week ? 'good-text' : 'muted'}>${week ? 'Logged this week.' : 'Nothing logged this week yet.'}</p><${Button} kind="main" icon="plus" onClick=${() => setEdit(null)}>Log a lesson</${Button}>
    ${list.length > 0 && html`<${Card} class="rows">${list.slice(0, many).map(l => html`<button type="button" class="row" key=${l.id} onClick=${() => setEdit(l)}><span class="row-text"><b>${l.heard}</b><small>${dayName(l.date, today)}${l.work ? `. To work on: ${l.work}` : ''}</small></span><${Icon} name="chevron" /></button>`)}</${Card}>`}
    ${list.length > many && html`<${Button} onClick=${() => setMany(many + 20)}>Show more</${Button}>`}
    ${edit !== undefined && html`<${TeacherSheet} key=${edit?.id ?? 'new'} log=${edit} today=${today} onClose=${() => setEdit(undefined)} />`}`;
}
function TeacherSheet({ log, today, onClose }) {
  const draft = useDraft(log ? `teacher.${log.id}` : 'teacher.new', log ? { id: log.id, date: log.date, heard: log.heard, said: log.said, work: log.work } : { id: uid(), date: today, heard: '', said: '', work: '' });
  const f = draft.form, close = async () => { await draft.clear(); onClose(); };
  const save = useAction(async () => {
    const r = { date: f.date, heard: f.heard.trim(), said: f.said.trim(), work: f.work.trim() };
    if (!r.heard) throw new UserError('Write what your teacher heard.');
    if (!isDay(r.date) || r.date > today) throw new UserError('Choose today or an earlier day.');
    await db.tx(['teacherLog', 'notes'], 'readwrite', async t => {
      await db.change(t, 'teacherLog', f.id, old => ({ ...old, ...r }));
      await db.change(t, 'notes', `teacher|${f.id}`, old => ({ ...old, date: r.date, section: 'Hifz teacher', text: [r.heard, r.said, r.work && `To work on: ${r.work}`].filter(Boolean).join('\n') }));
    });
    await close();
  });
  const del = useAction(async () => { await db.tx(['teacherLog', 'notes'], 'readwrite', async t => { await req(t.objectStore('teacherLog').delete(log.id)); await req(t.objectStore('notes').delete(`teacher|${log.id}`)); }); await close(); });
  if (!f) return null;
  return html`<${Sheet} title=${log ? 'Edit lesson' : 'Log a lesson'} draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="What your teacher heard" hint="Pages or surahs" maxlength="300" value=${f.heard} onInput=${e => draft.set({ heard: e.target.value })} />
    <${Area} label="What they said (optional)" value=${f.said} onValue=${v => draft.set({ said: v })} />
    <${Area} label="What to work on (optional)" value=${f.work} onValue=${v => draft.set({ work: v })} />
    <${Field} label="Day" type="date" max=${today} value=${f.date} onInput=${e => draft.set({ date: e.target.value })} />
    <${ErrorNote} error=${save.error ?? del.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>${log && html`<${Button} kind="danger" busy=${del.busy} onClick=${del.run}>Delete</${Button}>`}<p class="muted">Lessons also show in your journal on that day.</p></form></${Sheet}>`;
}
