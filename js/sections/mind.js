import { html, useState, useLive, useAutosave, useWrites, SaveState, Page, Card, Button, LinkRow, Field, Area, ErrorNote, Tick, Icon } from '../ui/kit.js';
import { Locked } from '../ui/locked.js';
import { Sources } from '../ui/text.js';
import { useDay, useNow } from '../ui/day.js';
import { db } from '../core/db.js';
import { formatDay, mondayOf } from '../core/dates.js';
import { plural } from '../core/util.js';
import { TRAITS } from '../logic/texts.js';
import { PILLARS, KIND_ACT, traitId, weekTrait, swapTrait, kindDays, mindDue, monthName, unrated, monthOf, booksIn, quarter } from '../logic/mind.js';
import { Pillars, Pillar } from './pillars.js';
import { Deep, Learning, DeepCard, LearnCard, runningText, useSessions } from './focus.js';
import { Library, Book, useLibrary } from './library.js';
import { Decisions, Decision, Setbacks } from './decisions.js';
import { Struggling, Struggles } from './struggling.js';

const home = { to: 'mind', label: 'Mind' };
// What you've written about yourself needs the passcode. "I'm struggling" never does.
const PAGES = {
  pillars: ['Seven pillars', Pillars, 'your ratings'], decisions: ['Decisions', Decisions, 'your decisions'], setbacks: ['Setbacks', Setbacks, 'your setbacks'], struggles: ['Earlier entries', Struggles, 'what you’ve written'],
  struggling: ['I’m struggling', Struggling], deep: ['Deep work', Deep], learning: ['Learning', Learning], library: ['Library', Library], trait: ['Weekly trait', Traits],
};
export const isPrivate = page => page === 'pillar' || page === 'decision' || page === 'struggling' || !!PAGES[page]?.[2];

export function Mind({ page, sub }) {
  const today = useDay(), pillar = page === 'pillar' && PILLARS.find(p => p.id === sub);
  if (pillar) return html`<${Page} title=${pillar.name} back=${{ to: 'mind/pillars', label: 'Seven pillars' }}><${Locked} what="your ratings"><${Pillar} id=${sub} today=${today} /></${Locked}></${Page}>`;
  if (page === 'book') return html`<${Book} id=${sub} today=${today} />`;
  if (page === 'decision') return html`<${Decision} id=${sub} today=${today} />`;
  if (Object.hasOwn(PAGES, page ?? '')) { const [title, View, lock] = PAGES[page], view = html`<${View} today=${today} />`; return html`<${Page} title=${title} back=${page === 'struggles' ? { to: 'mind/struggling', label: 'I’m struggling' } : home}>${lock ? html`<${Locked} what=${lock}>${view}</${Locked}>` : view}</${Page}>`; }
  return html`<${Page} title="Mind" back=${{ to: 'more', label: 'More' }}><${Home} today=${today} /></${Page}>`;
}

const useDue = today => useLive(async () => { const [ratings, decisions, sessions] = await Promise.all([db.all('pillarRatings'), db.all('decisions'), db.all('focusSessions')]); return { ratings, decisions, ...mindDue({ ratings, decisions, sessions }, today) }; }, ['pillarRatings', 'decisions', 'focusSessions'], [today]);

function Home({ today }) {
  const due = useDue(today), sessions = useSessions(), library = useLibrary(), setbacks = useLive(() => db.all('setbacks'), ['setbacks']);
  if (!due || !sessions || !library || !setbacks) return null;
  const month = due.month ?? monthOf(today), left = unrated(due.ratings, month).length, q = quarter(today), read = booksIn(library, q).length, now = library.filter(b => b.status === 'reading');
  return html`<a class="btn urge" href="#/mind/struggling"><${Icon} name="heart" /><span>I’m struggling</span></a>
    <${DeepCard} sessions=${sessions} today=${today} /><${LearnCard} sessions=${sessions} today=${today} /><${TraitCard} today=${today} /><${KindAct} key=${today} today=${today} />
    <${Card} class="rows">
      <${LinkRow} to="mind/pillars" title="Seven pillars" detail=${due.month ? html`<span class="warn-text">${left < PILLARS.length ? `${left} left to rate for ${monthName(month, false)}` : `Rate ${monthName(month, false)}`}</span>` : left ? 'Next ratings at the end of the month' : `${monthName(month, false)} is rated`} />
      <${LinkRow} to="mind/library" title="Library" detail=${now.length ? `Reading ${now[0].title}${now.length > 1 ? ` and ${now.length - 1} more` : ''}` : read ? `${plural(read, 'book')} finished this quarter` : 'One book a quarter'} />
      <${LinkRow} to="mind/decisions" title="Decisions" detail=${due.follow ? html`<span class="warn-text">${plural(due.follow, 'decision')} to follow up</span>` : due.decisions.length ? plural(due.decisions.length, 'decision') : 'What you chose, and how sure you were'} />
      <${LinkRow} to="mind/setbacks" title="Setbacks" detail=${setbacks.length ? `${setbacks.length} logged` : 'What happened, and what you’ll do next time'} /></${Card}>`;
}

// On Today, only when something is running or due. It gives counts, never what you wrote.
export function MindNow({ today }) {
  const due = useDue(today), now = useNow(due?.deep?.runFrom ? 1000 : 15000);
  if (!due) return null;
  const rate = due.month && due.ratings.length > 0; // the first ratings wait on Mind until you start
  return (due.deep || rate || due.follow > 0) && html`<${Card} class="rows">${due.deep && html`<${LinkRow} to="mind/deep" icon="mind" title="Deep work" detail=${runningText(due.deep, now)} />`}
    ${rate && html`<${LinkRow} to="mind/pillars" icon="review" title=${`Rate ${monthName(due.month, false)}`} detail=${`${plural(unrated(due.ratings, due.month).length, 'pillar')} left to rate`} />`}
    ${due.follow > 0 && html`<${LinkRow} to="mind/decisions" icon="mind" title=${`${plural(due.follow, 'decision')} to follow up`} detail="How did it go?" />`}</${Card}>`;
}

// ---- the week's trait, from the Prophet's life ----
const useWeeks = () => useLive(() => db.all('weeklyFocus'), ['weeklyFocus']);
const Report = ({ t }) => html`${t.lead && html`<p><span class="muted">In this app’s words:</span> ${t.lead}</p>`}<blockquote>${t.text}</blockquote><${Sources} refs=${[t.from]} label=${`Told by ${t.by}`} />`;
function TraitCard({ today }) {
  const weeks = useWeeks(), monday = mondayOf(today), t = weeks && weekTrait(TRAITS, weeks, monday);
  return t && html`<${Card}><div class="between"><small>This week, from the Prophet’s life</small><a class="link" href="#/mind/trait">Change</a></div><h2>${t.name}</h2><${Report} t=${t} /><${LiveIt} key=${`${monday}|${t.id}`} monday=${monday} t=${t} /></${Card}>`;
}
function LiveIt({ monday, t }) {
  const [note, setNote] = useState(t.note), auto = useAutosave(v => db.putNow('weeklyFocus', { id: traitId(monday), date: monday, focusId: t.id, note: v, ...(t.notes && { notes: t.notes }) }));
  return html`<${Area} label="How I’ll live it" hint=${`An idea: ${t.idea}`} value=${note} onValue=${v => { setNote(v); auto.change(v); }} /><${SaveState} state=${auto.state} />`;
}
function Traits({ today }) {
  const weeks = useWeeks(), { go, error } = useWrites(), monday = mondayOf(today);
  if (!weeks) return null;
  const now = weekTrait(TRAITS, weeks, monday), past = weeks.filter(w => w.id === traitId(w.date) && w.date < monday).flatMap(w => [[w.focusId, w.note], ...Object.entries(w.notes ?? {}).filter(([id]) => id !== w.focusId)].filter(([, note]) => note?.trim()).map(([id, note]) => ({ date: w.date, id, note }))).sort((a, b) => b.date.localeCompare(a.date));
  return html`<p class="muted">A new one each Monday. Choose another for this week if you need it more.</p><${ErrorNote} error=${error} />
    ${TRAITS.map(t => html`<${Card} key=${t.id}><div class="between"><h2>${t.name}</h2>${t.id === now.id && html`<span class="badge strong">This week</span>`}</div><${Report} t=${t} />
      ${t.id !== now.id && html`<${Button} onClick=${() => go(db.update('weeklyFocus', traitId(monday), old => swapTrait(old, monday, t.id)))}>Use it this week</${Button}>`}</${Card}>`)}
    ${past.length > 0 && html`<${Card} class="rows"><h2 class="row-title">Earlier weeks</h2>${past.slice(0, 30).map(w => html`<div class="row" key=${w.date + w.id}><span class="row-text"><b>${TRAITS.find(t => t.id === w.id)?.name ?? 'Trait'}</b><small class="pre">Week of ${formatDay(w.date, { day: 'numeric', month: 'short' })}: ${w.note}</small></span></div>`)}</${Card}>`}`;
}

// ---- one kind act a day ----
function KindAct({ today }) {
  const ticks = useLive(() => db.between('ticks', mondayOf(today), today), ['ticks'], [today]), id = `${today}|${KIND_ACT}`, old = ticks?.find(t => t.id === id) ?? null;
  return ticks && html`<${KindForm} id=${id} day=${today} old=${old} week=${kindDays(ticks, today)} />`;
}
// The tick and its words are one record, so they're saved together.
function KindForm({ id, day, old, week }) {
  const [t, setT] = useState(old ?? { id, date: day, item: KIND_ACT, value: 0, text: '', createdAt: new Date().toISOString() }), auto = useAutosave(v => db.putNow('ticks', v));
  const set = patch => setT(x => { const n = { ...x, ...patch }; auto.change(n); return n; });
  return html`<${Card}><div class="between"><h2>One kind act</h2><small>${plural(week, 'day')} this week</small></div><${Tick} label="Did something kind today" on=${!!t.value} onChange=${on => { set({ value: on ? 1 : 0 }); auto.flush(); }} />
    ${t.value > 0 && html`<${Field} label="What was it? (optional)" maxlength="300" value=${t.text} onInput=${e => set({ text: e.target.value })} />`}<${SaveState} state=${auto.state} /></${Card}>`;
}
