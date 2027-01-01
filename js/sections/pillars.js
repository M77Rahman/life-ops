import { html, useState, useLive, useAction, useDraft, Card, Button, Area, Sheet, ErrorNote, Icon } from '../ui/kit.js';
import { LineChart, Spark } from '../ui/chart.js';
import { db } from '../core/db.js';
import { UserError } from '../core/util.js';
import { doneDays } from '../logic/habits.js';
import { PILLARS, ANCHORS, ratingId, ratingProblem, monthOf, addMonths, monthName, unrated, nextPillar, history, before, monthDue, promisesIn } from '../logic/mind.js';

const useRatings = () => useLive(() => db.all('pillarRatings'), ['pillarRatings']);
const nameOf = id => PILLARS.find(p => p.id === id).name, MONTH = { month: 'short', year: 'numeric' };

// The only place in the app that writes a rating.
const saveRating = ({ month, pillar, rating, evidence }) => db.update('pillarRatings', ratingId(month, pillar), old => ({ ...old, month, pillar, rating, evidence: evidence.trim() }));
const clearRating = ({ month, pillar }) => db.delete('pillarRatings', ratingId(month, pillar));

// Shown beside Discipline, never turned into a number out of 10.
function Promises({ month, today }) {
  // Every tick, not just this month's: an older habit's start is worked out from its first one.
  const d = useLive(async () => { const [habits, ticks] = await Promise.all([db.all('habits'), db.all('ticks')]); return promisesIn(habits, doneDays(ticks), month, today); }, ['habits', 'ticks'], [month, today]);
  if (!d) return null;
  return html`<div class="tip"><b>${d.percent === null ? 'Nothing due yet' : `${d.percent}%`}</b><p>${d.percent === null ? `No finished days with a habit on in ${monthName(month)}.` : `of promises kept in ${monthName(month, false)}: ${d.kept} of ${d.due} habits done on the days they were due.`}</p><p class="muted small-text">From Habits. It’s here to help you judge. It never sets the rating.</p></div>`;
}
const Anchors = () => html`<div class="key anchors">${ANCHORS.map(([n, t]) => html`<span key=${n}><b>${n}</b>${t}</span>`)}</div>`;

export function Pillars({ today }) {
  const ratings = useRatings(), [picked, setPicked] = useState(null), [open, setOpen] = useState(null);
  if (!ratings) return null;
  const now = monthOf(today), due = monthDue(ratings, today), month = picked ?? due ?? now, left = unrated(ratings, month), at = m => () => setPicked(m), first = left[0];
  return html`<${Card}><div class="between day-bar"><button type="button" class="btn small" aria-label="The month before" onClick=${at(addMonths(month, -1))}><${Icon} name="back" /></button><b>${monthName(month)}</b>${month < now ? html`<button type="button" class="btn small" aria-label="The month after" onClick=${at(addMonths(month, 1))}><${Icon} name="chevron" /></button>` : html`<span class="gap"></span>`}</div>
      <div class="between"><small>${PILLARS.length - left.length} of ${PILLARS.length} rated</small></div><div class="bar"><div style=${{ width: `${(1 - left.length / PILLARS.length) * 100}%` }}></div></div>
      ${first && html`<${Button} kind=${month === due ? 'main' : ''} onClick=${() => setOpen(first.id)}>${left.length === PILLARS.length ? `Rate ${monthName(month, false)}` : `Carry on: ${first.name}`}</${Button}>`}<${Anchors} /></${Card}>
    <${Card} class="rows">${PILLARS.map(p => { const all = history(ratings, p.id).filter(r => r.month <= month), r = all.find(x => x.month === month), last = before(ratings, p.id, month), by = r && last ? r.rating - last.rating : 0;
      return html`<a class="row" key=${p.id} href=${`#/mind/pillar/${p.id}`}><span class="row-text"><b>${p.name}</b><small>${r ? last ? by ? `${by > 0 ? 'Up' : 'Down'} ${Math.abs(by)} from ${monthName(last.month, false)}` : `Same as ${monthName(last.month, false)}` : 'First rating' : last ? `Not rated yet. ${monthName(last.month, false)}: ${last.rating}` : 'Not rated yet'}</small></span>
        ${all.length > 1 && html`<${Spark} values=${all.slice(-12).map(x => x.rating)} range=${[1, 10]} />`}<span class="score">${r?.rating ?? '–'}</span><${Icon} name="chevron" /></a>`; })}</${Card}>
    <p class="muted">Rate each one at the end of the month, with something that shows it. Ticks and timers never change a rating.</p>
    ${open && html`<${RateSheet} key=${`${month}|${open}`} month=${month} pillar=${open} ratings=${ratings} today=${today} onNext=${setOpen} />`}`;
}

// One pillar at a time. Saving moves on to the next one that isn't rated yet.
function RateSheet({ month, pillar, ratings, today, onNext, alone }) {
  const p = PILLARS.find(x => x.id === pillar), old = ratings.find(r => r.id === ratingId(month, pillar)), last = before(ratings, pillar, month), next = alone ? null : nextPillar(ratings, month, pillar);
  const draft = useDraft(`pillar.${ratingId(month, pillar)}`, { rating: old?.rating ?? null, evidence: old?.evidence ?? '' }), f = draft.form, [sure, setSure] = useState(false);
  const save = useAction(async () => { const bad = ratingProblem(f); if (bad) throw new UserError(bad); await saveRating({ month, pillar, ...f }); await draft.clear(); onNext(next?.id ?? null); });
  const del = useAction(async () => { if (!sure) { setSure(true); return; } await clearRating({ month, pillar }); await draft.clear(); onNext(null); });
  if (!f) return null;
  return html`<${Sheet} title=${`${p.name}, ${monthName(month, false)}`} draft=${draft} onClose=${() => onNext(null)}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <p>“${p.ask}” How often was that true?</p>
    ${pillar === 'discipline' && html`<${Promises} month=${month} today=${today} />`}
    ${last && html`<div class="tip"><b>${last.rating}</b><p class="pre">${last.evidence}</p><p class="muted small-text">${monthName(last.month)}</p></div>`}
    <div class="field"><span class="label">Rating</span><div class="scale" role="group" aria-label="Rating">${Array.from({ length: 10 }, (_, i) => i + 1).map(n => html`<button type="button" key=${n} aria-pressed=${n === f.rating ? 'true' : 'false'} aria-label=${`${n} of 10`} onClick=${() => draft.set({ rating: n })}>${n}</button>`)}</div><${Anchors} /></div>
    <${Area} label="What shows it?" hint="Something that happened this month. One line is enough." rows=${3} value=${f.evidence} onValue=${v => draft.set({ evidence: v })} />
    <${ErrorNote} error=${save.error ?? del.error} /><${Button} type="submit" kind="main" busy=${save.busy}>${next ? `Save, then ${next.name}` : 'Save'}</${Button}>
    ${old && html`<${Button} kind="danger" busy=${del.busy} onClick=${del.run}>${sure ? 'Tap again to clear it' : 'Clear this rating'}</${Button}>`}</form></${Sheet}>`;
}

export function Pillar({ id, today }) {
  const ratings = useRatings(), [open, setOpen] = useState(null);
  if (!ratings) return null;
  const all = history(ratings, id), now = monthOf(today), due = monthDue(ratings, today), ask = due && !all.some(r => r.month === due) ? due : all.some(r => r.month === now) ? null : now, list = [...all].reverse(), last = before(ratings, id, now);
  return html`<p class="muted">${PILLARS.find(p => p.id === id).ask}</p>${id === 'discipline' && html`<${Card}><${Promises} month=${now} today=${today} /></${Card}>`}
    ${all.length ? html`<${Card}><${LineChart} points=${all.map(r => ({ date: `${r.month}-01`, value: r.rating }))} label=${`${nameOf(id)} each month, out of 10`} format=${v => `${v} of 10`} range=${[1, 10]} ticks=${ANCHORS.map(([n]) => n)} when=${MONTH} /><${Anchors} />
        ${last && html`<div class="tip"><small>What showed it in ${monthName(last.month)}</small><p class="pre">${last.evidence}</p></div>`}</${Card}>` : html`<p class="muted">No ratings yet. Your chart starts with the first one.</p>`}
    ${ask && html`<${Button} kind="main" onClick=${() => setOpen(ask)}>Rate ${monthName(ask, false)}</${Button}>`}
    ${list.length > 0 && html`<${Card} class="rows"><h2 class="row-title">Every month</h2>${list.map(r => html`<button type="button" class="row" key=${r.id} onClick=${() => setOpen(r.month)}><span class="row-text"><b>${monthName(r.month)}</b><small class="pre">${r.evidence}</small></span><span class="score">${r.rating}</span><${Icon} name="chevron" /></button>`)}</${Card}>`}
    ${open && html`<${RateSheet} key=${`${open}|${id}`} month=${open} pillar=${id} ratings=${ratings} today=${today} alone onNext=${() => setOpen(null)} />`}`;
}
