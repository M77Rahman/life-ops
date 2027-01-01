import { html, useState, useLive, useAction, useDraft, useWrites, Card, Button, Field, Sheet, Note, ErrorNote, Icon } from '../ui/kit.js';
import { db } from '../core/db.js';
import { addDays, formatDay } from '../core/dates.js';
import { UserError, plural } from '../core/util.js';
import { dayName } from '../logic/tasks.js';
import { GOAL, hm, screenPlan, onTarget } from '../logic/habits.js';

const dm = { day: 'numeric', month: 'short' }, goalText = t => t === GOAL ? 'under 2 hours' : `${hm(t)} or less`;
export function ScreenTime({ today }) {
  const rows = useLive(() => db.all('screenTime'), ['screenTime']), start = useLive(async () => (await db.get('settings', 'screenTimeStart'))?.value ?? null, ['settings']);
  const [edit, setEdit] = useState(null), [sure, setSure] = useState(false), { go, error } = useWrites();
  const again = useAction(async () => { if (!sure) { setSure(true); return; } await db.put('settings', { id: 'screenTimeStart', value: today }); setSure(false); });
  if (!rows || start === undefined) return null;
  const by = new Map(rows.map(r => [r.date, r])), p = screenPlan(rows, start, today), typed = d => Number.isFinite(by.get(d)?.minutes), yesterday = addDays(today, -1);
  const overrides = by.get(today)?.overrides ?? 0, bump = n => go(db.update('screenTime', today, old => ({ minutes: null, ...old, date: today, overrides: Math.max(0, (old?.overrides ?? 0) + n) })));
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, -i)).filter(d => !p || d >= p.start || by.has(d));
  const now = p?.weeks[0];
  return html`
    ${!p ? html`<${Card} title="Start with a normal week"><p>Type in your Screen Time each day for a week, without changing anything. That average is your starting point.</p><p class="muted">Then the target drops by 30 minutes every 2 weeks until you’re under 2 hours a day.</p></${Card}>`
      : html`<${Card}><div class="between"><small>Week ${p.week}</small><small>since ${formatDay(p.start, dm)}</small></div>
        ${p.week === 1 ? html`<p class="big">${now.average === null ? 'Baseline week' : hm(now.average)}</p><p class="muted">Baseline week, day ${p.day} of 7. Don’t change anything yet, just log it.${now.average === null ? '' : ` This is the average of ${plural(now.days, 'day')} so far.`}</p>`
          : p.baseline === null ? html`<p>Nothing was logged in your baseline week, so there’s no target. Start a new one below.</p>`
          : html`<p class="big">${p.target === GOAL ? 'Under 2 hours' : hm(p.target)}</p><p class="muted">A day, or less. You started at ${hm(p.baseline)}.${p.nextDrop ? ` Next drop ${formatDay(p.nextDrop, { weekday: 'short', ...dm })}.` : ''}</p>
            ${now.average !== null && html`<p class=${now.ok ? 'good-text' : 'warn-text'}>This week so far: ${hm(now.average)} a day, ${now.ok ? 'on target' : 'over target'}</p>`}`}</${Card}>`}
    <div class="pair">${[[yesterday, 'Log yesterday'], [today, 'Log today']].map(([d, t]) => html`<${Button} key=${d} kind=${d === yesterday && !typed(d) ? 'main' : ''} onClick=${() => setEdit(d)}>${t}</${Button}>`)}</div>
    <p class="muted">On your iPhone: Settings, then Screen Time.</p>
    <${Card}><div class="target"><div><b>Passcode overrides today</b><small class="block">Times you used the passcode to get past a limit</small></div>
      <button type="button" class="round" aria-label="One less override" disabled=${!overrides} onClick=${() => bump(-1)}>−</button><button type="button" class="round" aria-label="One more override" onClick=${() => bump(1)}>+</button></div><p class="big">${overrides}</p><${ErrorNote} error=${error} /></${Card}>
    ${p && html`<${Card} class="rows"><h2 class="row-title">Weeks</h2>${p.weeks.slice(0, 12).map(w => html`<div class="row" key=${w.week}><span class="row-text"><b>Week ${w.week}</b><small>${w.week === 1 ? 'Baseline' : w.target === null ? 'No target' : `Target ${goalText(w.target)}`}${w.overrides ? `, ${plural(w.overrides, 'override')}` : ''}</small></span><span class=${`value ${w.average === null || w.target === null ? '' : w.ok ? 'good' : 'warn'}`}>${w.average === null ? 'Not logged' : hm(w.average)}</span></div>`)}</${Card}>`}
    <${Card} class="rows"><h2 class="row-title">Days</h2>${days.map(d => { const r = by.get(d), w = p?.weeks.find(w => d >= w.from), over = typed(d) && w?.target && !onTarget(r.minutes, w.target); return html`<button type="button" class="row" key=${d} onClick=${() => setEdit(d)}><span class="row-text"><b>${dayName(d, today)}</b>${r?.overrides ? html`<small>${plural(r.overrides, 'override')}</small>` : ''}</span><span class=${`value ${over ? 'warn' : ''}`}>${typed(d) ? hm(r.minutes) : 'Add'}</span><${Icon} name="chevron" /></button>`; })}</${Card}>
    ${p && html`${sure && html`<${Note} tone="warn" title="Start a new baseline week?">Week 1 begins today and the targets are worked out again. Everything you’ve logged is kept.</${Note}>`}<${Button} busy=${again.busy} onClick=${again.run}>${sure ? 'Tap again to start over' : 'Start a new baseline week'}</${Button}><${ErrorNote} error=${again.error} />`}
    ${edit && html`<${DaySheet} key=${edit} day=${edit} row=${by.get(edit)} today=${today} onClose=${() => setEdit(null)} />`}`;
}

function DaySheet({ day, row, today, onClose }) {
  const had = Number.isFinite(row?.minutes), draft = useDraft(`screen.${day}`, { h: had ? String(Math.floor(row.minutes / 60)) : '', m: had ? String(row.minutes % 60) : '', o: String(row?.overrides ?? 0) }), f = draft.form, close = async () => { await draft.clear(); onClose(); };
  const whole = (v, max, what) => { const t = v.trim(); if (!/^\d+$/.test(t || '0') || Number(t || 0) > max) throw new UserError(`${what} should be a whole number from 0 to ${max}.`); return Number(t || 0); };
  const save = useAction(async () => {
    if (!f.h.trim() && !f.m.trim()) throw new UserError('Type the hours and minutes.');
    const minutes = whole(f.h, 24, 'Hours') * 60 + whole(f.m, 59, 'Minutes'), overrides = whole(f.o, 200, 'Overrides');
    if (minutes > 1440) throw new UserError('A day only has 24 hours.');
    await db.update('screenTime', day, old => ({ ...old, date: day, minutes, overrides })); await close();
  });
  const del = useAction(async () => { await db.delete('screenTime', day); await close(); });
  if (!f) return null;
  const field = (k, label) => html`<${Field} label=${label} inputmode="numeric" maxlength="3" value=${f[k]} onInput=${e => draft.set({ [k]: e.target.value })} />`;
  return html`<${Sheet} title=${dayName(day, today)} draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <div class="pair">${field('h', 'Hours')}${field('m', 'Minutes')}</div>${field('o', 'Passcode overrides')}<${ErrorNote} error=${save.error ?? del.error} />
    <${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>${row && html`<${Button} kind="danger" busy=${del.busy} onClick=${del.run}>Clear this day</${Button}>`}</form></${Sheet}>`;
}
