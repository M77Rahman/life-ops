import { html, useLive, useRef, useWrites, useStore, Card, Tick, ErrorNote, Icon } from '../ui/kit.js';
import { db, req } from '../core/db.js';
import { lock } from '../core/lock.js';
import { formatDay } from '../core/dates.js';
import { uid } from '../core/util.js';
import { countdown } from '../logic/day.js';
import { dayName } from '../logic/tasks.js';
import { potNow } from '../logic/money.js';
import { warnings, markSeen, potShares, needOf, range, HOW, contactId, nudge, agoText, docCheck } from '../logic/life.js';

const STORES = ['plans', 'lifeDates', 'people', 'contactLog', 'memories', 'seasons', 'pots', 'potBalances', 'investments', 'settings'];
// Everything Life shows, read together. `data` is what the sums in logic/life.js take.
export const useLife = () => useLive(async () => {
  const d = Object.fromEntries(await db.tx(STORES, 'readonly', t => Promise.all(STORES.map(async s => [s, await req(t.objectStore(s).getAll())])))), set = id => d.settings.find(s => s.id === id)?.value;
  const on = set('islamicDates') ?? {}, pots = d.pots.map(p => potNow(p, d));
  return { ...d, dates: d.lifeDates, log: d.contactLog, on, pots, seen: set('lifeSeen') ?? {}, data: { dates: d.lifeDates, plans: d.plans, seasons: d.seasons, on } };
}, STORES);

const short = { weekday: 'short', day: 'numeric', month: 'short' };
// How sure the day is. An Islamic date stays an estimate until you confirm it.
export const sure = x => !x.expected ? '' : x.type === 'islamic' ? ', estimate' : ', expected';
export const dayText = (x, today) => `${x.endDate ? range(x.date, x.endDate) : formatDay(x.date, { ...short, ...(x.date.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) })}${sure(x)}`;
export const inText = (x, today) => { const c = countdown(x, today); return /^\d/.test(c) ? `In ${c}` : c; };

// Ignores the second half of a double tap, which could land on the row that has just moved up.
export function useOnce(ms = 400) { const last = useRef(0); return f => { if (Date.now() - last.current < ms) return; last.current = Date.now(); f(); }; }

// The plan money, only ever worked out while it's unlocked: it shows what your pots hold.
export function usePlanMoney(d, today) { useStore(lock); if (lock.locked) return null; const shares = potShares(d.plans, d.pots, today); return { shares, need: p => needOf(p, shares, today) }; }

// ---- 30, 7 and 1 day warnings, shared with Today ----
export function Warnings({ d, today, most = 99 }) {
  const { go, error } = useWrites(), once = useOnce(), list = warnings(d.data, d.seen, today);
  if (!list.length) return null;
  const seen = x => once(() => go(db.update('settings', 'lifeSeen', old => ({ ...old, value: markSeen(old?.value ?? {}, x, today) }))));
  return html`<${Card} class="rows"><h2 class="row-title">Heads up</h2>${list.slice(0, most).map(x => html`<div class="row" key=${x.key}><a class="row-text link-row" href=${`#/${x.to}`}><b>${x.title}</b><small class=${x.stage <= 1 ? 'warn-text' : ''}>${inText(x, today)}, ${dayText(x, today)}</small></a><button type="button" class="btn small" aria-label=${`Got it: ${x.title}`} onClick=${() => seen(x)}>Got it</button></div>`)}
    ${list.length > most && html`<a class="link-text" href="#/life">${list.length - most} more in Life</a>`}<${ErrorNote} error=${error} /></${Card}>`;
}

// ---- next steps and anything a plan is waiting for ----
export const finishStep = (p, today) => db.update('plans', p.id, old => old?.step && old.step.text === p.step.text ? { ...old, step: null, steps: [...(old.steps ?? []), { id: uid(), text: old.step.text, on: today }] } : old);
const LEFT = { book: () => 'The book-by date has passed', leave: x => `Request ${x.plan.leaveDays ? `${x.plan.leaveDays} ${x.plan.leaveDays === 1 ? 'day' : 'days'} of ` : ''}leave`, doc: x => `${x.doc.title}: ${docText(x.doc, x.plan)}` };
export function docText(doc, plan) { const c = docCheck(doc, plan), n = plan.spare ?? 6; return c === 'bad' ? 'runs out before this is over' : c === 'short' ? `less than ${n} months left after this` : ''; }
export function ToDo({ list, today, title }) {
  const { go, error } = useWrites();
  if (!list.length) return null;
  return html`<${Card} class="rows"><h2 class="row-title">${title}</h2>${list.map(x => x.kind === 'step'
    ? html`<${Tick} key=${`${x.plan.id}|step`} on=${false} label=${x.plan.step.text} detail=${html`<span class=${x.late ? 'warn-text' : ''}>${[x.plan.title, x.date && dayName(x.date, today)].filter(Boolean).join(', ')}</span>`} onChange=${() => go(finishStep(x.plan, today))} onOpen=${() => { location.hash = `#/life/plan/${x.plan.id}`; }} />`
    : html`<a class="row" key=${`${x.plan.id}|${x.kind}|${x.doc?.id ?? ''}`} href=${`#/life/plan/${x.plan.id}`}><span class="row-text"><b class=${x.late ? 'warn-text' : ''}>${LEFT[x.kind](x)}</b><small>${x.plan.title}</small></span><${Icon} name="chevron" /></a>`)}<${ErrorNote} error=${error} /></${Card}>`;
}

// ---- people ----
const logContact = (id, how, today, on) => on ? db.put('contactLog', { id: contactId(today, id, how), date: today, personId: id, how }) : db.delete('contactLog', contactId(today, id, how));
export const lastText = (last, today) => last ? `${last.how === 'called' ? 'Called' : 'Saw them'} ${agoText(last.date, today)}` : 'Nothing logged yet';
// One tap says you called or saw them. A second, later tap takes it back.
export function Person({ p, d, today, onOpen }) {
  const { go, error } = useWrites(), once = useOnce(500), { last, due } = nudge(p, d.log, today);
  return html`<div class="person"><button type="button" class="row" onClick=${() => onOpen(p)}><span class="row-text"><b>${p.name}</b><small class=${due ? 'warn-text' : ''}>${lastText(last, today)}${due ? '. Time to catch up' : ''}</small></span><${Icon} name="chevron" /></button>
    <div class="pair">${HOW.map(([how, t]) => { const on = d.log.some(c => c.id === contactId(today, p.id, how)); return html`<button type="button" key=${how} class="btn toggle" aria-pressed=${on ? 'true' : 'false'} aria-label=${`${t}: ${p.name}`} onClick=${() => once(() => go(logContact(p.id, how, today, !on)))}>${on && html`<${Icon} name="tick" />`}<span>${t}</span></button>`; })}</div><${ErrorNote} error=${error} /></div>`;
}
