import { html, useState, useEffect, useRef, useLive, useAction, useAutosave, useDraft, SaveState, Page, Card, Button, Field, Area, Sheet, Note, ErrorNote, Icon } from '../ui/kit.js';
import { Locked } from '../ui/locked.js';
import { useDay } from '../ui/day.js';
import { db } from '../core/db.js';
import { addDays, isDay, formatDay } from '../core/dates.js';
import { lifeDay } from '../core/prayer.js';
import { UserError, plural } from '../core/util.js';
import { FIELDS, QUESTIONS, hasContent, reflectionsFor, search, preview, planLines, AT_ONCE } from '../logic/journal.js';
import { dayName } from '../logic/tasks.js';

const long = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };

export function Journal({ page: asked }) {
  const page = isDay(asked) && asked > lifeDay() ? undefined : asked; // no entries for days that haven't come
  const back = page ? { to: 'journal', label: 'Journal' } : { to: 'more', label: 'More' };
  const title = page === 'past' ? 'Past days' : isDay(page) ? formatDay(page) : 'Journal';
  return html`<${Page} title=${title} back=${back}><${Locked} what="Journal">${page === 'past' ? html`<${Past} />` : html`<${Entry} key=${page} date=${page} />`}</${Locked}></${Page}>`;
}

function Entry({ date }) {
  const today = useDay();
  // Stays on the day it opened with, so it can't switch under you at 03:00.
  const day = useRef(isDay(date) && date <= today ? date : today).current;
  const [entry, setEntry] = useState(), [edit, setEdit] = useState(false);
  const notes = useLive(() => db.between('notes', day, day), ['notes']);
  const questions = useLive(async () => (await db.get('settings', 'reflectionQuestions'))?.value ?? QUESTIONS, ['settings']);
  const auto = useAutosave(e => db.putNow('journal', e));
  useEffect(() => { let live = true; db.get('journal', day).then(e => live && setEntry(e ?? { id: day, date: day, createdAt: new Date().toISOString() })); return () => { live = false; }; }, []);
  if (!entry || !questions) return null;
  const set = patch => setEntry(e => { const n = { ...e, ...patch }; auto.change(n); return n; });
  const refl = reflectionsFor(entry, questions);
  return html`
    ${day !== today && !date && html`<${Note} title="It’s a new day" actions=${html`<a class="btn small" href=${`#/journal/${today}`}>Open today’s</a>`}>You’re still on ${formatDay(day)}.</${Note}>`}
    <div class="between"><p class="muted">${formatDay(day, long)}</p><${SaveState} state=${auto.state} /></div>
    <${Card}>
      <${Scale} label="Mood" value=${entry.mood} low="Low" high="Great" onChange=${v => set({ mood: v })} />
      <${Scale} label="Energy" value=${entry.energy} low="Empty" high="Full" onChange=${v => set({ energy: v })} />
    </${Card}>
    <${Card}>${FIELDS.map(([k, label]) => html`<${Area} key=${k} label=${label} value=${entry[k]} onValue=${v => set({ [k]: v })} />`)}
      <${ToTasks} text=${entry.tomorrow} day=${day} /></${Card}>
    <${Card} title="Reflection">${refl.map((r, i) => html`<${Area} key=${i} label=${r.q} value=${r.a} onValue=${a => set({ reflections: refl.map((x, j) => j === i ? { ...x, a } : x) })} />`)}
      <${Button} onClick=${() => setEdit(true)}>Change the questions</${Button}></${Card}>
    ${notes?.length > 0 && html`<${Card} title="From other sections"><div>${notes.map(n => html`<div class="choose"><small>${n.section}</small><p class="pre">${n.text}</p></div>`)}</div></${Card}>`}
    <div class="pair"><a class="btn" href=${`#/journal/${addDays(day, -1)}`}><${Icon} name="back" /><span>${dayName(addDays(day, -1), today)}</span></a>
      ${day < today ? html`<a class="btn" href=${`#/journal/${addDays(day, 1)}`}><span>${dayName(addDays(day, 1), today)}</span><${Icon} name="chevron" /></a>` : html`<a class="btn" href="#/journal/past"><${Icon} name="search" /><span>Past days</span></a>`}</div>
    ${edit && html`<${Questions} now=${questions} onClose=${() => setEdit(false)} />`}`;
}

function Scale({ label, value, low, high, onChange }) {
  return html`<div class="field"><span class="label">${label}</span><div class="scale" role="group" aria-label=${label}>${[1, 2, 3, 4, 5].map(n => html`
    <button type="button" aria-pressed=${n === value ? 'true' : 'false'} aria-label=${`${label} ${n} of 5`} onClick=${() => onChange(n)}>${n}</button>`)}</div>
    <div class="between"><small>${low}</small><small>${high}</small></div></div>`;
}

function ToTasks({ text, day }) {
  const [done, setDone] = useState('');
  const lines = planLines(text), date = addDays(day, 1);
  const go = useAction(async () => {
    const { n, left } = await db.tx('tasks', 'readwrite', async t => {
      const os = t.objectStore('tasks'), now = new Date().toISOString();
      let n = 0, left = 0;
      for (const title of lines) {
        const id = `journal|${day}|${title}`;
        if (await new Promise((ok, no) => { const r = os.getKey(id); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); })) continue;
        if (n === AT_ONCE) { left++; continue; }
        os.put({ id, title, area: '', priority: 2, date, minutes: null, status: 'open', moves: 0, pinnedOn: null, createdAt: now, updatedAt: now }); n++;
      }
      return { n, left };
    });
    setDone(n ? `${plural(n, 'task')} added to ${formatDay(date, { weekday: 'long' })}.${left ? ` ${left === 1 ? '1 line is' : `${left} lines are`} left. Tap again to add ${left === 1 ? 'it' : 'them'}.` : ''}` : 'Those are already in your tasks.');
  });
  if (!lines.length) return null;
  return html`<${Button} busy=${go.busy} onClick=${go.run}>Add ${lines.length === 1 ? 'this' : 'each line'} to ${formatDay(date, { weekday: 'long' })}’s tasks</${Button}>
    ${done && html`<p class="muted" role="status">${done}</p>`}<${ErrorNote} error=${go.error} />`;
}

function Questions({ now, onClose }) {
  const draft = useDraft('questions', { q: now }), f = draft.form;
  const close = async () => { await draft.clear(); onClose(); };
  const save = useAction(async () => {
    if (f.q.some(q => !q.trim())) throw new UserError('Fill in all three questions.');
    await db.put('settings', { id: 'reflectionQuestions', value: f.q.map(q => q.trim()) }); await close();
  });
  if (!f) return null;
  return html`<${Sheet} title="Reflection questions" draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <p class="muted">Days you’ve already answered keep their old questions.</p>
    ${f.q.map((q, i) => html`<${Field} key=${i} label=${`Question ${i + 1}`} maxlength="200" value=${q} onInput=${e => draft.set({ q: f.q.map((x, j) => j === i ? e.target.value : x) })} />`)}
    <${ErrorNote} error=${save.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}></form></${Sheet}>`;
}

function Past() {
  const today = useDay(), [q, setQ] = useState(''), [go, setGo] = useState(''), [many, setMany] = useState(30);
  const all = useLive(async () => ({ entries: await db.all('journal'), notes: await db.all('notes') }), ['journal', 'notes']);
  if (!all) return null;
  const written = all.entries.filter(hasContent).sort((a, b) => b.date.localeCompare(a.date));
  const list = q.trim() ? search(all.entries, all.notes, q) : written.map(e => ({ date: e.date, text: preview(e), mood: e.mood, energy: e.energy }));
  return html`
    <${Card}><${Field} label="Search" type="search" value=${q} onInput=${e => { setQ(e.target.value); setMany(30); }} />
      <${Field} label="Go to a day" type="date" max=${today} value=${go} onInput=${e => { const v = e.target.value; setGo(v); if (isDay(v) && v <= today) location.hash = `#/journal/${v}`; }} /></${Card}>
    ${list.length ? html`<${Card} class="rows">${list.slice(0, many).map(e => html`<a class="row" key=${e.date} href=${`#/journal/${e.date}`}><span class="row-text"><b>${dayName(e.date, today)}</b>
        <small>${e.text || [e.mood && `Mood ${e.mood}`, e.energy && `Energy ${e.energy}`].filter(Boolean).join(', ')}</small></span><${Icon} name="chevron" /></a>`)}</${Card}>`
    : html`<p class="muted">${q.trim() ? `Nothing found for “${q.trim()}”.` : 'No entries yet. Days you write about show here.'}</p>`}
    ${list.length > many && html`<${Button} onClick=${() => setMany(many + 30)}>Show more</${Button}>`}`;
}
