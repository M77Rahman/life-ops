import { html, useState, Page, Card, Button, LinkRow, Icon } from '../ui/kit.js';
import { useDay } from '../ui/day.js';
import { plural } from '../core/util.js';
import { countdown } from '../logic/day.js';
import { addMonths, monthOf, lastOf } from '../logic/mind.js';
import { pounds } from '../logic/money.js';
import { nextUp, toDo, stepsDue, catchUp, yearList, statusName, planWhen, isOpen, isPast, timeline, firstDay } from '../logic/life.js';
import { useLife, usePlanMoney, Warnings, ToDo, Person, dayText } from './life-ui.js';
import { Dates, Islamic, DayRow, DaySheet } from './life-dates.js';
import { PlanPage, PlanSheet } from './life-plan.js';
import { People, PersonSheet } from './people.js';
import { Memories } from './memories.js';

const VIEWS = { '': ['Next up', NextUp], year: ['Year', YearList], timeline: ['Timeline', Timeline], memories: ['Memories', Memories] };
const PAGES = { dates: ['Dates', Dates], islamic: ['Islamic dates', Islamic], people: ['People', People] };
export function Life({ page, sub }) {
  const today = useDay(), d = useLife(), more = { to: 'more', label: 'More' }, back = { to: page === 'islamic' ? 'life/dates' : 'life', label: page === 'islamic' ? 'Dates' : 'Life' };
  if (page === 'plan') return d ? html`<${PlanPage} id=${sub} d=${d} today=${today} />` : html`<${Page} title="Plan" back=${{ to: 'life/year', label: 'Plans' }} />`;
  const [title, View] = PAGES[page] ?? [];
  if (View) return html`<${Page} title=${title} back=${back}>${d && html`<${View} d=${d} today=${today} />`}</${Page}>`;
  const at = VIEWS[page] ? page : '', Shown = VIEWS[at][1];
  return html`<${Page} title="Life" back=${more}><nav class="choice" aria-label="Views">${Object.entries(VIEWS).map(([k, [t]]) => html`<a key=${k} href=${`#/life${k && `/${k}`}`} aria-current=${k === at ? 'page' : undefined}>${t}</a>`)}</nav>
    ${d && html`<${Shown} d=${d} today=${today} sub=${sub} />`}</${Page}>`;
}

// ---- next up: three countdowns, then what needs doing ----
function NextUp({ d, today }) {
  const next = nextUp(d.data, today), [open, setOpen] = useState(null), [add, setAdd] = useState(false), [person, setPerson] = useState(null), due = catchUp(d.people, d.log, today);
  const count = (x, first) => { const inside = html`<small>${x.title}</small><b>${countdown(x, today)}</b><small>${dayText(x, today)}</small>`, c = `card stat ${first ? 'first' : ''}`; return x.type === 'date' || (x.type === 'islamic' && x.item.by !== 'deen') ? html`<button type="button" class=${c} key=${x.key} onClick=${() => setOpen(x)}>${inside}</button>` : html`<a class=${c} key=${x.key} href=${`#/${x.type === 'islamic' ? 'deen/ramadan' : x.to}`}>${inside}</a>`; };
  return html`${next.length ? html`${count(next[0], true)}${next.length > 1 && html`<div class="pair">${next.slice(1).map(x => count(x))}</div>`}` : html`<p class="muted">Nothing to count down to yet. Add a plan or a date.</p>`}
    <${Warnings} d=${d} today=${today} /><${ToDo} list=${toDo(d.plans, d.dates, today)} today=${today} title="For your plans" />
    ${due.length > 0 && html`<${Card}><h2>Time to catch up</h2>${due.map(p => html`<${Person} key=${p.id} p=${p} d=${d} today=${today} onOpen=${setPerson} />`)}</${Card}>`}
    <${Button} kind="main" icon="plus" onClick=${() => setAdd(true)}>Add a plan</${Button}>
    <${Card} class="rows"><${LinkRow} to="life/dates" title="Dates" detail="Birthdays, deadlines, passports" /><${LinkRow} to="life/islamic" title="Islamic dates" detail="Estimates you can change" /><${LinkRow} to="life/people" title="People" detail=${d.people.length ? plural(d.people.length, 'person', 'people') : 'Keep in touch'} /></${Card}>
    ${add && html`<${PlanSheet} people=${d.people} today=${today} onClose=${() => setAdd(false)} />`}${open && html`<${DaySheet} key=${open.key} x=${open} today=${today} onClose=${() => setOpen(null)} />`}${person && html`<${PersonSheet} p=${person} d=${d} today=${today} onClose=${() => setPerson(null)} />`}`;
}

// ---- the year list ----
const BADGE = { booked: 'strong', planned: 'okay', idea: '', done: 'strong' };
function PlanRow({ p, today, money }) {
  const n = money && isOpen(p) ? money.need(p) : null, late = isOpen(p) && isPast(p, today);
  return html`<a class="row" href=${`#/life/plan/${p.id}`}><span class="row-text"><b>${p.title}</b><small class=${late ? 'warn-text' : ''}>${[p.start ? planWhen(p) : null, late && 'date passed', p.who && `with ${p.who}`, n?.state === 'saving' && `${pounds(n.monthly)} a month`].filter(Boolean).join(', ')}</small></span><span class=${`badge ${BADGE[p.status] ?? ''}`}>${statusName(p)}</span></a>`;
}
function YearList({ d, today, sub }) {
  const now = today.slice(0, 4), year = /^\d{4}$/.test(sub ?? '') ? sub : now, l = yearList(d.plans, year), money = usePlanMoney(d, today), [add, setAdd] = useState(false), to = n => () => { location.hash = `#/life/year/${Number(year) + n}`; };
  const sum = is => money ? d.plans.filter(p => isOpen(p) && (p.status === 'idea') === is).reduce((n, p) => n + (money.need(p).monthly ?? 0), 0) : 0, each = sum(false), ideas = sum(true), rows = list => list.map(p => html`<${PlanRow} key=${p.id} p=${p} today=${today} money=${money} />`);
  return html`<div class="between day-bar"><button type="button" class="btn small" aria-label="The year before" onClick=${to(-1)}><${Icon} name="back" /></button><b>${year}</b><button type="button" class="btn small" aria-label="The year after" onClick=${to(1)}><${Icon} name="chevron" /></button></div>
    ${l.total > 0 && html`<${Card}><div class="between"><h2>${l.done} of ${l.total} done</h2></div><span class="bar"><span style=${{ width: `${l.done / l.total * 100}%` }}></span></span>${each + ideas > 0 && html`<p class="muted">${[each > 0 && `All your plans together need ${pounds(each)} a month.`, ideas > 0 && `Your ideas would need ${pounds(ideas)}${each ? ' more' : ' a month'}.`].filter(Boolean).join(' ')}</p>`}</${Card}>`}
    <${Button} kind="main" icon="plus" onClick=${() => setAdd(true)}>Add a plan</${Button}>
    ${!l.total && html`<p class="muted">Nothing planned for ${year} yet. What would make it a year to remember?</p>`}
    ${l.groups.map(g => html`<${Card} class="rows" key=${g.month}><h2 class="row-title">${g.month.length === 4 ? `Some time in ${g.month}` : planWhen({ month: g.month })}</h2>${rows(g.plans)}</${Card}>`)}
    ${l.loose.length > 0 && html`<${Card} class="rows"><h2 class="row-title">No date yet</h2>${rows(l.loose)}</${Card}>`}
    ${add && html`<${PlanSheet} preset=${{ month: year }} people=${d.people} today=${today} onClose=${() => setAdd(false)} />`}`;
}

// ---- the timeline: what's been, today, and what's ahead ----
function Timeline({ d, today }) {
  const [back, setBack] = useState(0), [ahead, setAhead] = useState(12), [open, setOpen] = useState(null), first = firstDay(d.data, d.memories);
  const from = back ? `${addMonths(monthOf(today), -back)}-01` : today, months = timeline(d.data, d.memories, today, from, lastOf(addMonths(monthOf(today), ahead)));
  const what = x => x.type === 'memory' ? 'Memory' : x.type === 'plan' ? statusName(x.item) : null, now = monthOf(today);
  const line = html`<p class="today-line" key="today"><span>Today</span></p>`;
  let marked = !back;
  return html`${first && first < from && html`<${Button} onClick=${() => setBack(back + 12)}>Show earlier</${Button}>`}${!back && line}
    ${months.map(m => { const at = marked ? -1 : m.month > now ? 0 : m.month === now ? (i => i < 0 ? m.rows.length : i)(m.rows.findIndex(x => !x.date || x.date >= today)) : -1; if (at >= 0) marked = true;
      const row = x => html`<${DayRow} key=${x.key} x=${x} today=${today} onOpen=${setOpen} detail=${what(x)} />`, part = (rows, k) => rows.length > 0 && html`<${Card} class="rows" key=${k}>${rows.map(row)}</${Card}>`;
      return html`<section class="stack" key=${m.month}>${at === 0 && line}<h2>${m.name}</h2>${at > 0 ? html`${part(m.rows.slice(0, at), 'a')}${line}${part(m.rows.slice(at), 'b')}` : part(m.rows, 'a')}</section>`; })}
    ${!marked && line}${!months.length && html`<p class="muted">Nothing here yet. Plans, dates and memories all show on this line.</p>`}
    ${ahead < 60 && html`<${Button} onClick=${() => setAhead(ahead + 12)}>Show later</${Button}>`}
    ${open && html`<${DaySheet} key=${open.key} x=${open} today=${today} onClose=${() => setOpen(null)} />`}`;
}

// ---- on Today ----
// Warnings, next steps that are due, and who to catch up with. Nothing shows when there's nothing to do.
export function LifeNow({ today }) {
  const d = useLife();
  if (!d) return null;
  const due = catchUp(d.people, d.log, today);
  return html`<${Warnings} d=${d} today=${today} most=${3} /><${ToDo} list=${stepsDue(d.plans, today)} today=${today} title="Next steps" />
    ${due.length > 0 && html`<${Card} class="rows"><${LinkRow} to="life/people" title=${due.length === 1 ? `Catch up with ${due[0].name}` : `${due.length} people to catch up with`} detail="One tap when you’ve called or seen them" /></${Card}>`}`;
}
// The next big date and the one after.
export function ComingUp({ day }) {
  const d = useLife();
  if (!d) return null;
  const two = nextUp(d.data, day, 2);
  return html`<${Card}><div class="between"><h2>Coming up</h2><a class="link" href="#/today/dates">${two.length ? 'All dates' : 'Add date'}</a></div>
    ${two.length ? html`<div class="pair counts">${two.map(x => html`<div key=${x.key}><b>${countdown(x, day)}</b><span>${x.title}</span><small>${dayText({ ...x, endDate: null }, day)}</small></div>`)}</div>` : html`<p class="muted">Add a big date to count down to.</p>`}</${Card}>`;
}
export function BigDates({ today }) { const d = useLife(); return d ? html`<${Dates} d=${d} today=${today} />` : null; }
