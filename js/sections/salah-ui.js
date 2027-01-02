import { html, useState, useLive, useStore, useAction, useDraft, useWrites, Card, Button, Chips, Switch, Sheet, Field, ErrorNote, Icon, Remove } from '../ui/kit.js';
import { useNow } from '../ui/day.js';
import { db, req } from '../core/db.js';
import { addDays, formatDay } from '../core/dates.js';
import { prayer, timesFor, nextPrayer, showTime } from '../core/prayer.js';
import { UserError } from '../core/util.js';
import { PRAYERS, lasts } from '../logic/day.js';
import { STATUS, WITR, prayed, broke, setStatus, tickWitr, prayerName } from '../logic/deen.js';

const REASONS = ['Asleep', 'Busy', 'Forgot', 'Travelling', 'Unwell'];

// Back and forward a day. `base` is the section, `to(day)` its address for a past day.
export const DayBar = ({ day, today, base }) => html`<div class="between day-bar"><a class="btn small" aria-label="The day before" href=${`#/${base}/${addDays(day, -1)}`}><${Icon} name="back" /></a><span>${formatDay(day)}</span>
  ${day === today ? html`<span class="gap"></span>` : html`<a class="btn small" aria-label="The day after" href=${addDays(day, 1) === today ? `#/${base}` : `#/${base}/${addDays(day, 1)}`}><${Icon} name="chevron" /></a>`}</div>`;

export const logStatus = (day, today, id, status) => db.update('salah', `${day}|${id}`, old => setStatus(old, { date: day, prayer: id, status, today }));

// The witr tick, decided on what's saved, not what's showing: a missed one is made
// up, never marked prayed or removed.
export const tapWitr = (day, today, on) => db.tx('salah', 'readwrite', async t => {
  let gone = false; const id = `${day}|witr`;
  await db.change(t, 'salah', id, old => { const n = tickWitr(old, on, { date: day, today }); gone = !n; return n; });
  if (gone) await req(t.objectStore('salah').delete(id));
});

// Choosing a status, plus the reason if missed. Works for the five and for witr.
export function StatusPicker({ id, day, today, log, go }) {
  const [why, setWhy] = useState(false), name = prayerName(id), key = `${day}|${id}`;
  const patch = p => go(db.update('salah', key, old => old && { ...old, ...p }));
  return html`<div class="picker"><${Chips} label=${name} value=${log?.status} options=${id === 'witr' ? WITR : STATUS} onChange=${v => go(logStatus(day, today, id, v))} />
    ${prayed(log) && id !== 'witr' && html`<${Switch} label="At the mosque" detail="A bonus. It never affects your streak" on=${!!log.mosque} onChange=${v => patch({ mosque: v })} />`}
    ${broke(log) && html`<${Chips} label="Why was it missed?" value=${log.reason} options=${[...REASONS.map(r => [r, r]), ...(log.reason && !REASONS.includes(log.reason) ? [[log.reason, log.reason]] : [])]} onChange=${v => patch({ reason: v === log.reason ? '' : v })} />
      <div class="pair"><${Button} kind="small" onClick=${() => setWhy(true)}>Other reason</${Button}>${log.status === 'missed' ? html`<a class="btn small" href="#/deen/makeup">Make-up list</a>` : html`<span></span>`}</div>`}
    ${prayed(log) && id !== 'witr' && day === today && html`<a class="btn small" href=${`#/deen/dhikr/${id}`}>Dhikr after ${name}</a>`}
    ${log && html`<${Remove} key=${key} kind="small" sure="Tap again to clear it" run=${() => db.delete('salah', key)}>Clear ${name}</${Remove}>`}
    ${why && html`<${ReasonSheet} log=${log} onClose=${() => setWhy(false)} />`}</div>`;
}

export function ReasonSheet({ log, onClose }) {
  const draft = useDraft(`reason.${log.id}`, { reason: log.reason ?? '' });
  const save = useAction(async () => {
    const reason = draft.form.reason.trim();
    if (!reason) throw new UserError('Write a reason first.');
    await db.update('salah', log.id, old => old && { ...old, reason }); await draft.clear(); onClose();
  });
  if (!draft.form) return null;
  return html`<${Sheet} title=${`Why was ${prayerName(log.prayer)} missed?`} draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="Reason" maxlength="200" value=${draft.form.reason} onInput=${e => draft.set({ reason: e.target.value })} />
    <${ErrorNote} error=${save.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}></form></${Sheet}>`;
}

// The five prayers for one day, with their times.
export function Salah({ day, today, more }) {
  const { settings } = useStore(prayer), now = useNow(), times = timesFor(day, settings), next = day === today && nextPrayer(now, settings);
  const logs = useLive(async () => Object.fromEntries((await db.between('salah', day, day)).map(s => [s.prayer, s])), ['salah'], [day]);
  const [pick, setPick] = useState(null), { go, error } = useWrites();
  if (!logs) return null;
  return html`<${Card}><div class="between"><h2>Salah</h2><span class="side"><small>${PRAYERS.filter(([id]) => prayed(logs[id])).length} of 5</small>${more}</span></div>
    <div class="salah">${PRAYERS.map(([id, label]) => { const s = logs[id]?.status; return html`
      <button type="button" class=${s ?? ''} aria-expanded=${pick === id ? 'true' : 'false'} onClick=${() => setPick(pick === id ? null : id)}><span class="dot"><${Icon} name=${s === 'missed' ? 'cross' : s ? 'tick' : ''} /></span>${label}
        <small class="time">${showTime(times[id])}</small><small>${STATUS.find(([v]) => v === s)?.[1] ?? '–'}</small></button>`; })}</div>
    <p class="muted small-text">Sunrise ${showTime(times.sunrise)}${next ? `. Next: ${next.name} ${showTime(next.at)}, in ${lasts(next.at - now)}` : ''}</p>
    ${pick && html`<${StatusPicker} key=${pick} id=${pick} day=${day} today=${today} log=${logs[pick]} go=${go} />`}
    <${ErrorNote} error=${error} /></${Card}>`;
}
