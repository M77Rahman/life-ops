import { html, useState, useEffect, useLive, useWrites, useAction, Card, Button, Choice, Note, ErrorNote, Tick } from '../ui/kit.js';
import { useNow } from '../ui/day.js';
import { db } from '../core/db.js';
import { lifeDay } from '../core/prayer.js';
import { plural } from '../core/util.js';
import { formatMoment } from '../core/dates.js';
import { clock } from '../logic/habits.js';
import { STRETCH, STRETCHES, STRETCH_ITEM, OLD_STRETCH, stretchDays, stretchGone, stretchAt, streak } from '../logic/body.js';
import { useAwake } from './gym.js';

// One tick, wherever you tap it: here, on Body or in the night checklist.
export const setStretch = (day, on) => db.tx('ticks', 'readwrite', async t => {
  await db.change(t, 'ticks', `${day}|${STRETCH_ITEM}`, old => ({ ...old, date: day, item: STRETCH_ITEM, value: on ? 1 : 0 }));
  if (!on) await db.change(t, 'ticks', `${day}|${OLD_STRETCH}`, old => old && { ...old, value: 0 });
});
// 'night' (before sleep, in the night checklist) or 'morning' (on Today).
export const useStretch = today => useLive(async () => {
  const [ticks, when, run] = await Promise.all([db.all('ticks'), db.get('settings', 'stretchTime'), db.get('meta', 'stretch')]);
  const days = stretchDays(ticks);
  return { ...streak(days, today), when: when?.value ?? 'night', run: run ? { ...run, ticked: days.has(run.day) } : null };
}, ['ticks', 'settings', 'meta'], [today]);
const words = x => x.current ? `${plural(x.current, 'day')} in a row${x.best > x.current ? `, best ${x.best}` : ''}` : x.best ? `Best ${plural(x.best, 'day')}. Start again today` : 'A few minutes a day adds up';

export function StretchCard({ today }) {
  const x = useStretch(today), { go, error } = useWrites();
  return x && html`<${Card}><div class="between"><h2>Stretch</h2><small>${x.when === 'night' ? 'Before sleep' : 'In the morning'}</small></div>
    <${Tick} label="10-minute stretch" detail=${words(x)} on=${x.today} onChange=${on => go(setStretch(today, on))} /><a class="btn" href="#/body/stretch">${x.run ? 'Carry on stretching' : 'Start the 10 minutes'}</a><${ErrorNote} error=${error} /></${Card}>`;
}
// On Today, in the morning, if that's when you stretch.
export function MorningStretch({ today }) {
  const x = useStretch(today), now = useNow();
  return x && x.when === 'morning' && !x.today && now.getHours() >= 3 && now.getHours() < 12 ? html`<${StretchCard} today=${today} />` : null;
}

export function Stretch({ today }) {
  const x = useStretch(today), { go, error } = useWrites();
  const start = useAction(() => db.put('meta', { id: 'stretch', day: lifeDay(), startedAt: new Date().toISOString(), gone: 0 }));
  if (!x) return null;
  return html`${x.run ? html`<${Running} key=${x.run.day} run=${x.run} />` : html`<${Card}><div class="week three">${[['In a row', x.current], ['Best', x.best], ['Today', x.today ? 'Done' : 'Not yet']].map(([t, n]) => html`<div key=${t}><b>${n}</b><small>${t}</small></div>`)}</div><p class="muted">Its own streak. Missing a day ends it, and today isn’t missed until it’s over.</p></${Card}>
      <${Button} kind="main" busy=${start.busy} onClick=${start.run}>${x.today ? 'Do it again' : 'Start the 10 minutes'}</${Button}><${ErrorNote} error=${start.error} />`}
    <${Card}><${Tick} label="Stretched today" on=${x.today} onChange=${on => go(setStretch(today, on))} /><${ErrorNote} error=${error} /></${Card}>
    <${Card} title="When"><${Choice} label="When" value=${x.when} options=${[['night', 'Before sleep'], ['morning', 'Morning']]} onChange=${v => go(db.put('settings', { id: 'stretchTime', value: v }))} /><p class="muted">${x.when === 'night' ? 'It’s a step in your night checklist.' : 'It shows on Today until noon, and your night checklist leaves it out.'}</p></${Card}>
    <${Card} class="rows"><h2 class="row-title">The seven</h2>${STRETCHES.map(s => html`<div class="row" key=${s.name}><span class="row-text">${s.name}</span><span class="value">${s.sides === 2 ? 'Both sides' : ''}</span></div>`)}</${Card}>`;
}

// Counts from when you started, so putting the phone away doesn't stop it. It ticks itself when the time
// is up. Come back later than this and it asks, because you may have stopped halfway.
const LATE = 5 * 60000;
function Running({ run }) {
  const now = useNow(250), gone = stretchGone(run, now), at = stretchAt(gone), [done, setDone] = useState(null), stop = useAction(() => db.delete('meta', 'stretch'));
  const pause = useAction(() => db.update('meta', 'stretch', r => r && (r.startedAt ? { ...r, gone: stretchGone(r, new Date()), startedAt: null } : { ...r, startedAt: new Date().toISOString() })));
  useAwake(!!run.startedAt && !at.done);
  const yes = useAction(async () => { await setStretch(run.day, true); await db.delete('meta', 'stretch'); });
  useEffect(() => { if (!at.done || done) return; if (!run.ticked && gone - STRETCH > LATE) { setDone('ask'); return; } setDone('ticked'); if (!run.ticked) setStretch(run.day, true).catch(console.error); }, [at.done]);
  if (at.done && !done) return null;
  if (done === 'ask') return html`<${Note} tone="warn" title="Did you finish it?" actions=${html`<${Button} kind="small main" busy=${yes.busy} onClick=${yes.run}>Yes, I did</${Button}><${Button} kind="small" busy=${stop.busy} onClick=${stop.run}>No</${Button}>`}>The 10 minutes ran out on ${formatMoment(now.getTime() - (gone - STRETCH))}.<${ErrorNote} error=${yes.error ?? stop.error} /></${Note}>`;
  if (at.done) return html`<${Note} tone="good" title="All seven done" actions=${html`<${Button} kind="small main" busy=${stop.busy} onClick=${stop.run}>Close</${Button}>`}>That’s ticked for you.</${Note}>`;
  return html`<section class="timer" role="timer" aria-label=${`${at.name}, ${clock(at.left)} left`}><span>${at.i + 1} of ${STRETCHES.length}</span><strong>${at.name}</strong><b>${clock(at.left)}</b><span>${at.side ?? 'Hold and breathe'}</span><div class="bar"><div style=${{ width: `${(1 - at.total / STRETCH) * 100}%` }}></div></div><span>${at.next ? `Next: ${at.next}` : 'Last one'}</span></section>
    <div class="pair"><${Button} kind="main" busy=${pause.busy} onClick=${pause.run}>${run.startedAt ? 'Pause' : 'Carry on'}</${Button}><${Button} busy=${stop.busy} onClick=${stop.run}>Stop</${Button}></div><${ErrorNote} error=${pause.error ?? stop.error} />`;
}
