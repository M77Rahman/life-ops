import { html, useState, useEffect, useMemo, useRef, useLive, useAction, useAutosave, useDraft, useTyping, Page, Card, Button, LinkRow, Field, Area, Choice, Chips, Switch, Sheet, Note, ErrorNote, SaveState, Icon, intoView } from '../ui/kit.js';
import { useNow } from '../ui/day.js';
import { LineChart } from '../ui/chart.js';
import { db, req } from '../core/db.js';
import { addDays, isDay, localTime, formatDay, mondayOf } from '../core/dates.js';
import { lifeDay } from '../core/prayer.js';
import { UserError, uid, plural, sameValue } from '../core/util.js';
import { clock } from '../logic/habits.js';
import { PLAN, warmUp } from '../logic/gym-plan.js';
import { WEEKS, FINDS, MAIN, blockAt, currentBlock, planOn, inRamadan, part, phaseOf, weekTarget, nextSession, finished, thisWeek, countSets, build, slots, setName, targetText, restText, restAfter, kg, past, best, bestOf, nameOf, lift, lastText, suggest, judge, prefill, restLeft, showing, isWarm, setProblem, started, linesOf, nameOfSet } from '../logic/gym.js';

const short = { weekday: 'short', day: 'numeric', month: 'short' }, full = { ...short, year: 'numeric' };
const byStart = (a, b) => b.date.localeCompare(a.date) || (b.startedAt ?? '').localeCompare(a.startedAt ?? '');
export const number = text => { const t = String(text ?? '').trim().replace(',', '.'); return /^\d+(\.\d*)?$/.test(t) ? Number(t) : null; };

export function useGym(today) {
  const d = useLive(async () => {
    const [plans, blocks, sessions, sets, seasons, old] = await Promise.all([...['gymPlans', 'gymBlocks', 'gymSessions', 'gymSets', 'seasons'].map(s => db.all(s)), db.get('settings', 'gymOld')]);
    return { plans, blocks, sessions: sessions.sort(byStart), sets, seasons, old: old?.value ?? {} };
  }, ['gymPlans', 'gymBlocks', 'gymSessions', 'gymSets', 'seasons', 'settings']);
  return useMemo(() => {
    if (!d) return null;
    const block = currentBlock(d.blocks, d.seasons, today), plan = planOn(d.plans, d.blocks, d.seasons, today), at = blockAt(block, d.seasons, today), ramadan = inRamadan(d.seasons, today);
    const blockId = ['on', 'ramadan', 'after'].includes(at.state) ? block.id : null, done = d.sessions.filter(finished), inBlock = done.filter(s => (s.blockId ?? null) === blockId);
    return { ...d, block, plan, at, ramadan, blockId, done, phase: plan && phaseOf(plan, at, ramadan), open: d.sessions.find(s => !finished(s)) ?? null, next: plan && nextSession(plan, inBlock), week: thisWeek(d.sessions, today), target: plan && weekTarget(plan, ramadan) };
  }, [d, today]);
}

// Only one session can be open, so a double tap opens the same one.
const begin = async (g, id, isShort) => {
  const now = new Date(), made = uid(), b = build(g.plan, id, { week: g.at.week, phase: g.phase });
  const open = await db.tx('gymSessions', 'readwrite', async t => {
    const o = (await req(t.objectStore('gymSessions').getAll())).find(s => !finished(s)); if (o) return o.id;
    await db.change(t, 'gymSessions', made, () => ({ date: lifeDay(now), planId: g.plan.id, blockId: g.blockId, sessionId: id, name: b.name, minutes: b.minutes, minimumMinutes: b.minimumMinutes, week: g.at.week, phase: g.phase, short: isShort, startedAt: now.toISOString(), endedAt: null, notes: '', exercises: b.exercises, minimum: b.minimum }));
    return made;
  });
  location.hash = `#/body/gym/${open}`;
};

const where = (g, today) => {
  const { state, week, days, back, resume } = g.at, p = part(g.plan, week);
  if (g.ramadan && state !== 'ramadan') return 'Ramadan. Hold your weights.';
  return {
    none: () => 'No 12-week block yet.', before: () => `Week 1 starts in ${plural(days, 'day')}, on ${formatDay(addDays(today, days), short)}.`, on: () => `Week ${week} of ${WEEKS}${p ? `, ${p.name}` : ''}`,
    ramadan: () => `Ramadan. The 12 weeks are paused${week ? ` at week ${week}` : ''} and ${week ? `pick up at week ${resume}` : 'start at week 1'} on ${formatDay(back, short)}.`, after: () => 'You’ve finished the 12 weeks.',
  }[state]();
};
const PHASE = { reset: ['Weeks 1 and 2', 'Start at 85 to 90% of your old weights and log every set.'], deload: ['Deload week', 'Same exercises and weights, half the sets, nothing to failure. It protects your joints.'], test: ['Deload and test week', 'One clean set of 8 on bench, squat and weighted pull-up. Half of everything else, nothing to failure.'], ramadan: ['Ramadan', 'About 45 minutes. Hold your weights, don’t add any.'] };

export function GymCard({ g, today }) {
  const [other, setOther] = useState(false), [pick, setPick] = useState(null), [block, setBlock] = useState(false);
  const start = useAction((id, s) => begin(g, id, s)), add = useAction(() => db.put('gymPlans', structuredClone(PLAN)));
  if (!g.plan) return html`<${Card} title="Gym"><p class="muted">Add your plan to start: Push, Pull, Legs and Upper B, with every exercise, set and target.</p><${Button} kind="main" busy=${add.busy} onClick=${add.run}>Add the 4-day plan</${Button}><${ErrorNote} error=${add.error} /></${Card}>`;
  const id = pick ?? g.next.id, s = g.plan.sessions.find(x => x.id === id) ?? g.next, trained = g.done.filter(x => x.date === today), monday = mondayOf(today), last = thisWeek(g.sessions, addDays(monday, -1)), p = PHASE[g.phase];
  const open = g.open, late = open && open.date !== today, slipped = g.at.state === 'on' && g.at.week > 1 && !g.ramadan && today < addDays(monday, 3) && last < Math.min(3, g.target);
  return html`<${Card}><div class="between"><h2>Gym</h2><small>${g.week} of ${g.target} this week</small></div><p class="muted">${where(g, today)}</p>
    ${open ? html`<p>${late ? html`You didn’t finish <b>${open.name}</b> from ${formatDay(open.date, short)}.` : html`<b>${open.name}</b> started at ${localTime(new Date(open.startedAt))}.`}</p><a class="btn main" href=${`#/body/gym/${open.id}`}>${late ? 'Finish it' : 'Carry on'}</a>`
      : html`${g.at.state === 'none' && html`<${Button} onClick=${() => setBlock(true)}>Choose when week 1 starts</${Button}>`}${g.at.state === 'after' && html`<${Button} kind="main" onClick=${() => setBlock(true)}>Start the next 12 weeks</${Button}>`}
        ${trained.length > 0 && html`<p class="good-text">Done today: ${trained.map(x => x.name).join(', ')}. Never two in one day, so the next one is for another day.</p>`}
        ${slipped && html`<p class="warn-text">${plural(last, 'session')} last week. Below 3 means fix the schedule first: put the sessions in your day templates.</p>`}
        <div><p class="label">${pick && pick !== g.next.id ? 'You chose' : trained.length ? 'Next time' : 'Next'}</p><p class="big">${s.name}</p>${s.focus && html`<p class="muted">${s.focus}</p>`}</div>
        ${p && html`<p><b>${p[0]}.</b> ${p[1]}</p>`}
        ${g.ramadan ? html`<${Button} kind=${trained.length ? '' : 'main'} busy=${start.busy} onClick=${() => start.run(s.id, true)}>Start, about 45 min</${Button}>` : html`<div class="pair"><${Button} kind=${trained.length ? '' : 'main'} busy=${start.busy} onClick=${() => start.run(s.id, false)}>Start, ${s.minutes} min</${Button}><${Button} busy=${start.busy} onClick=${() => start.run(s.id, true)}>Short, ${s.minimumMinutes ?? 40} min</${Button}></div>`}
        ${other ? html`<${Chips} label="Which one?" value=${s.id} options=${g.plan.sessions.map(x => [x.id, x.name])} onChange=${setPick} />` : html`<button type="button" class="link" onClick=${() => setOther(true)}>Do another one instead</button>`}`}
    <${ErrorNote} error=${start.error} />${block && html`<${BlockSheet} g=${g} today=${today} fresh onClose=${() => setBlock(false)} />`}</${Card}>`;
}

// ---- a session ----
// Keeps the screen on while you train, where the phone allows it.
export function useAwake(on = true) {
  useEffect(() => {
    if (!on || !navigator.wakeLock) return;
    let lock = null, live = true;
    const ask = async () => { if (document.visibilityState !== 'visible') return; try { const l = await navigator.wakeLock.request('screen'); if (live) lock = l; else l.release(); } catch { /* low battery, or not allowed: the timer still works */ } };
    ask(); document.addEventListener('visibilitychange', ask);
    return () => { live = false; document.removeEventListener('visibilitychange', ask); lock?.release().catch(() => {}); };
  }, [on]);
}

export function SessionPage({ id, g, today }) {
  const s = g.sessions.find(x => x.id === id), back = { to: 'body', label: 'Body' };
  return html`<${Page} title=${s?.name ?? 'Session'} back=${back}>${s ? html`<${Session} key=${s.id} s=${s} g=${g} today=${today} />` : html`<p class="muted">That session isn’t here any more.</p>`}</${Page}>`;
}
function Session({ s, g, today }) {
  const sets = useMemo(() => g.sets.filter(x => x.session === s.id).sort((a, b) => a.n - b.n), [g.sets, s.id]), open = !finished(s), list = showing(s, sets), before = useMemo(() => g.sessions.filter(x => x.id !== s.id && finished(x) && (x.date < s.date || x.date === s.date && (x.startedAt ?? '') < (s.startedAt ?? ''))), [g.sessions, s]);
  const [sure, setSure] = useState(false), [day, setDay] = useState(false), work = sets.filter(x => x.done && !isWarm(x) && x.kind !== 'find').length, want = countSets(list.flatMap(e => e.sets)), p = PHASE[s.phase], spent = finished(s) && Math.round((new Date(s.endedAt) - new Date(s.startedAt)) / 60000);
  const notes = useAutosave(v => db.putNow('gymSessions', { ...s, notes: v })), [text, setText] = useState(s.notes ?? '');
  useAwake(open);
  // Half-filled or mistyped sets are named before anything is saved, and left out only if you say so.
  const [ask, setAsk] = useState(false), wrong = sets.filter(x => started(x) && setProblem(x)), names = [...s.exercises, ...s.minimum];
  const called = x => { const ex = names.find(e => e.id === x.exerciseId); return ex ? `${ex.name}, ${nameOfSet(ex, x, sets.filter(y => y.exerciseId === ex.id))}` : 'A set'; };
  const finish = useAction(async (without = []) => {
    for (const save of [...db.beforeLeave]) save(); // anything typed a moment ago goes in first
    const ended = await db.tx(['gymSessions', 'gymSets'], 'readwrite', async t => {
      const os = t.objectStore('gymSets'), mine = (await req(os.getAll())).filter(x => x.session === s.id); let last = null, any = false;
      if (mine.some(x => started(x) && setProblem(x) && !without.includes(x.id))) return false;
      for (const x of mine) {
        if (setProblem(x) || !x.done && !started(x)) { await req(os.delete(x.id)); continue; }
        if (!x.done) await db.change(t, 'gymSets', x.id, y => ({ ...y, done: true }));
        any = true; if (x.at && (!last || x.at > last)) last = x.at;
      }
      if (!any) throw new UserError('Nothing is logged yet. Log a set first, or delete this session.');
      // Left open for hours: it ended when you logged the last set.
      const now = new Date().toISOString(), long = Date.now() - new Date(s.startedAt) > 4 * 3600e3;
      await db.change(t, 'gymSessions', s.id, x => x.endedAt ? null : { ...x, endedAt: long ? last ?? x.startedAt : now }); return true;
    });
    setAsk(!ended); if (!ended) return;
    await db.delete('meta', 'rest'); window.scrollTo(0, 0);
  });
  const del = useAction(async () => {
    if (!sure) { setSure(true); return; }
    await db.tx(['gymSessions', 'gymSets'], 'readwrite', async t => { const os = t.objectStore('gymSets'); for (const x of await req(os.getAll())) if (x.session === s.id) await req(os.delete(x.id)); await req(t.objectStore('gymSessions').delete(s.id)); });
    await db.delete('meta', 'rest'); location.hash = '#/body';
  });
  return html`<p class="muted">${formatDay(s.date, full)}${s.week ? `, week ${s.week}` : ''}. ${open ? `Started at ${localTime(new Date(s.startedAt))}` : `${spent ? `${spent} min, ` : ''}${s.short ? 'short version' : 'full session'}`}. ${work} of ${plural(want, 'set')} done.</p>
    ${!open && s.date === today && html`<${Note} tone="good" title=${`${s.name} done`}>${g.week} of ${g.target} this week. Next time: ${g.next?.name}.</${Note}>`}
    ${open && html`${s.phase !== 'ramadan' && html`<${Choice} label="Version" value=${!!s.short} options=${[[false, `Full, ${s.minutes} min`], [true, `Short, ${s.minimumMinutes} min`]]} onChange=${v => db.update('gymSessions', s.id, x => x && { ...x, short: v })} />`}
      ${p && html`<${Note} title=${p[0]}>${p[1]}</${Note}>`}<${Card} title="Warm up, 10 min"><p>${warmUp(s.sessionId)}</p><p class="muted">Ramp sets on the first lift: 50, 70, then 85% of your working weight for 5, 3 and 1.</p></${Card}>`}
    ${list.map(ex => html`<${Exercise} key=${ex.id} s=${s} ex=${ex} list=${list} sets=${sets} before=${before} g=${g} open=${open} />`)}
    <${Card}><${Area} label="Notes" maxlength="2000" value=${text} onValue=${v => { setText(v); notes.change(v); }} /><${SaveState} state=${notes.state} /></${Card}>
    <${ErrorNote} error=${finish.error ?? del.error} />
    ${open ? ask && wrong.length ? html`<div ref=${intoView}><${Note} tone="warn" title=${`${plural(wrong.length, 'set')} ${wrong.length === 1 ? 'isn’t' : 'aren’t'} finished`} actions=${html`<${Button} kind="small main" onClick=${() => { setAsk(false); document.querySelector(`.set input[aria-label^="${CSS.escape(called(wrong[0]))}"]`)?.focus(); }}>Go back to ${wrong.length === 1 ? 'it' : 'them'}</${Button}><${Button} kind="small" busy=${finish.busy} onClick=${() => finish.run(wrong.map(x => x.id))}>Finish without ${wrong.length === 1 ? 'it' : 'them'}</${Button}>`}><ul>${wrong.map(x => html`<li key=${x.id}>${called(x)}. ${setProblem(x)}</li>`)}</ul></${Note}></div>` : html`<${Button} kind="main" busy=${finish.busy} onClick=${() => finish.run()}>Finish session</${Button}>` : html`<${Button} onClick=${() => setDay(true)}>Change the day</${Button}>`}
    <${Button} kind="danger" busy=${del.busy} onClick=${del.run}>${sure ? 'Tap again to delete it and its sets' : 'Delete session'}</${Button}>
    ${open && html`<${RestBar} />`}${day && html`<${DaySheet} s=${s} onClose=${() => setDay(false)} />`}`;
}
function DaySheet({ s, onClose }) {
  const [date, setDate] = useState(s.date); useTyping(date !== s.date);
  const save = useAction(async () => {
    if (!isDay(date) || date > lifeDay()) throw new UserError('Choose today or an earlier day.');
    await db.tx(['gymSessions', 'gymSets'], 'readwrite', async t => { for (const x of await req(t.objectStore('gymSets').getAll())) if (x.session === s.id) await db.change(t, 'gymSets', x.id, y => ({ ...y, date })); await db.change(t, 'gymSessions', s.id, x => x && { ...x, date }); }); onClose();
  });
  return html`<${Sheet} title="Change the day" dirty=${date !== s.date} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}><${Field} label="Day" type="date" value=${date} onInput=${e => setDate(e.target.value)} /><${ErrorNote} error=${save.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}></form></${Sheet}>`;
}

function Exercise({ s, ex, list, sets, before, g, open }) {
  const mine = sets.filter(x => x.exerciseId === ex.id), history = useMemo(() => past(before, g.sets, ex.id), [before, g.sets, ex.id]), first = suggest(ex, history, { phase: s.phase, blockId: s.blockId, old: g.old[ex.id] ?? null }), low = Math.min(8, ...slots(ex).filter(x => x.reps).map(x => x.reps[0]));
  const tries = mine.filter(x => x.kind === 'find'), found = tries.filter(x => x.done && judge(x, low) === 'found').at(-1), tip = found && first.kind === 'find' ? { ...first, weight: found.weight } : first;
  const lines = slots(ex), all = linesOf(ex, mine), [next, setNext] = useState(null);
  const more = useAction(() => { const n = Math.max(all.length, ...all.map(x => x.n + 1)), kind = lines.findLast?.(x => !isWarm(x))?.kind ?? 'work'; return db.update('gymSets', `${s.id}|${ex.id}|${n}`, old => old ?? { date: s.date, session: s.id, exerciseId: ex.id, n, kind, weight: null, reps: null, left: null, failure: false, done: false, at: null }); });
  const logged = (x, now) => {
    setNext(null); if (!open) return;
    const rest = restAfter(list, ex, x.n, sets.filter(y => y.id !== x.id).concat(x)); if (!rest) return;
    if (rest.next) setNext(rest.next); else db.put('meta', { id: 'rest', startedAt: now, seconds: rest.seconds, upTo: rest.upTo, set: x.id }).catch(console.error);
  };
  const undone = async id => { if ((await db.get('meta', 'rest'))?.set === id) await db.delete('meta', 'rest'); };
  const row = (line, extra = {}) => html`<${SetRow} key=${`${ex.id}|${line.n}|${open}`} s=${s} ex=${ex} line=${line} set=${mine.find(x => x.n === line.n)} onDone=${logged} onUndo=${undone} ...${extra} />`;
  return html`<${Card} class="lift"><div><h2>${ex.name}</h2><p class="target-text">${targetText(ex)}</p>${ex.notes && html`<p class="muted small-text">${ex.notes}</p>`}</div>
    <div class=${`tip ${first.kind}`}>${tip.weight != null && first.kind !== 'find' && html`<b>${tip.weight ? kg(tip.weight) : 'Bodyweight'}</b>`}<p>${first.why}</p>${first.lighter && html`<p>10% less is ${kg(first.lighter)}.</p>`}</div>
    ${history[0] && html`<p class="muted small-text">Last time, ${formatDay(history[0].date, short)}: ${lastText(history[0])}.</p>`}
    ${first.kind === 'first' && s.phase === 'reset' && !FINDS.includes(ex.id) && ex.step !== 'none' && html`<a class="link left" href="#/body/old">Know your old weight? Add it</a>`}
    <div class="sets"><div class="set head" aria-hidden="true"><span></span><span>kg</span><span>Reps</span><span>Left</span><span></span></div>
      ${first.kind === 'find' && html`${(tries.length ? tries : []).map((x, i) => html`${row({ n: x.n, kind: 'find', reps: [low, low], want: 2 }, { name: `Try ${i + 1}`, fill: {} })}${x.done && html`<p class=${`advice ${judge(x, low) === 'found' ? 'good-text' : 'warn-text'}`}>${{ found: `That’s your weight: ${kg(x.weight)}.`, light: 'Too light. Add weight and try again.', heavy: 'Too heavy for now. Go lighter and try again.' }[judge(x, low)]}</p>`}`)}
        ${open && !found && (!tries.length || tries.at(-1).done) && row({ n: 100 + tries.length, kind: 'find', reps: [low, low], want: 2 }, { name: `Try ${tries.length + 1}`, fill: {} })}`}
      ${all.map(l => row(l, { name: setName(l, all), fill: prefill(ex, l, all, mine, tip) }))}</div>
    ${next && html`<p class="good-text" role="status">Now ${next}. Rest after the pair.</p>`}<${ErrorNote} error=${more.error} />
    <button type="button" class="link left" disabled=${more.busy} onClick=${more.run}>Add a set</button></${Card}>`;
}

// One set. What you type saves by itself; the tick says it's done and starts the rest.
function SetRow({ s, ex, line, set, name, fill, onDone, onUndo }) {
  const show = v => v == null ? '' : String(v), warm = isWarm(line), id = `${s.id}|${ex.id}|${line.n}`;
  const [f, setF] = useState(() => ({ weight: show(set?.weight), reps: show(set?.reps), left: show(set?.left), done: !!set?.done, at: set?.at ?? null })), [error, setError] = useState(null), last = useRef(0), now = useRef(f); now.current = f;
  const auto = useAutosave(v => db.putNow('gymSets', v)), record = x => { const r = { id, createdAt: set?.createdAt, date: s.date, session: s.id, exerciseId: ex.id, n: line.n, kind: line.kind, weight: number(x.weight), reps: number(x.reps), left: line.failure ? 0 : number(x.left), failure: !!line.failure, at: x.at }; return { ...r, done: x.done && !setProblem(r) }; };
  const put = patch => { const n = { ...now.current, ...patch }; now.current = n; setF(n); setError(null); const r = record(n); auto.change(r); return r; };
  const r = record(f), done = r.done, bad = error ?? (f.done ? setProblem(r) : null); // a done set changed to something wrong isn't done until it's put right
  const tap = () => {
    const t = Date.now(), f = now.current; if (t - last.current < 500) return; last.current = t;
    if (record(f).done) { put({ done: false, at: null }); auto.flush(); onUndo(id); return; }
    const x = { ...f, weight: f.weight.trim() || show(fill.weight), reps: f.reps.trim() || (warm ? show(fill.reps) : '') }, wrong = setProblem(record(x), true);
    if (wrong) { setError(wrong); return; }
    const at = new Date().toISOString(), rec = put({ ...x, done: true, at }); auto.flush(); onDone(rec, at);
  };
  const box = (k, label, placeholder, mode) => html`<input aria-label=${`${ex.name}, ${name}, ${label}`} inputmode=${mode} maxlength="6" autocomplete="off" value=${f[k]} placeholder=${placeholder} onInput=${e => put({ [k]: e.target.value })} />`;
  const range = line.reps ? line.reps[0] === line.reps[1] ? show(line.reps[0]) : line.reps.join('-') : '';
  return html`<div class=${`set ${done ? 'done' : ''}`}><span>${name}</span>${box('weight', 'weight in kg', show(fill.weight), 'decimal')}${box('reps', 'reps', warm ? show(fill.reps) : range, 'numeric')}${warm ? html`<span></span>` : line.failure ? html`<span class="fail">to failure</span>` : box('left', 'reps left', line.want ? show(line.want) : '1-2', 'numeric')}
      <button type="button" class="tick" role="checkbox" aria-checked=${done ? 'true' : 'false'} aria-label=${`${ex.name}, ${name}, done`} onClick=${tap}><${Icon} name="tick" /></button></div>
    ${(bad || auto.state.length > 10) && html`<p class="advice bad-text" role="alert">${bad ?? auto.state}</p>`}`;
}

function RestBar() {
  const r = useLive(async () => await db.get('meta', 'rest') ?? null, ['meta']), now = useNow(250);
  if (!r || now - new Date(r.startedAt) > r.seconds * 1000 + 180000) return null;
  const left = restLeft(r, now), stop = () => db.delete('meta', 'rest');
  return html`<div class=${`rest ${left ? '' : 'over'}`} role="timer" aria-label=${left ? 'Resting' : 'Rest done'}><div class="bar"><div style=${{ width: `${left / (r.seconds * 10)}%` }}></div></div>
    <b>${left ? clock(left) : 'Go'}</b><span>${left ? r.upTo > r.seconds ? `Rest, ${restText(r.seconds).replace(' min', '')} to ${restText(r.upTo)}` : 'Rest' : 'Rest done'}</span>
    <${Button} kind="small" onClick=${() => db.update('meta', 'rest', x => x && { ...x, seconds: left ? x.seconds + 30 : Math.round((Date.now() - new Date(x.startedAt)) / 1000) + 30 })}>+30 s</${Button}><${Button} kind="small" onClick=${stop}>${left ? 'Skip' : 'Close'}</${Button}></div>`;
}

// ---- history ----
const tagOf = s => ({ deload: 'Deload', test: 'Test', ramadan: 'Ramadan', reset: 'Reset' }[s.phase] ?? null);
export function GymHistory({ g }) {
  const [many, setMany] = useState(30), count = useMemo(() => { const m = new Map(); for (const x of g.sets) if (x.done && !isWarm(x)) m.set(x.session, (m.get(x.session) ?? 0) + 1); return m; }, [g.sets]);
  const names = new Map(); for (const s of [...g.sessions].reverse()) for (const e of [...s.minimum, ...s.exercises]) if (g.sets.some(x => x.done && x.session === s.id && x.exerciseId === e.id)) names.set(e.id, e.name);
  return html`${g.done.length ? html`<${Card} class="rows"><h2 class="row-title">Sessions</h2>${g.done.slice(0, many).map(s => html`<${LinkRow} key=${s.id} to=${`body/gym/${s.id}`} title=${s.name} detail=${[formatDay(s.date, full), plural(count.get(s.id) ?? 0, 'set'), s.short && 'short', tagOf(s)].filter(Boolean).join(', ')} />`)}</${Card}>` : html`<p class="muted">Every session you finish shows here, with each set.</p>`}
    ${g.done.length > many && html`<${Button} onClick=${() => setMany(many + 30)}>Show more</${Button}>`}
    ${names.size > 0 && html`<${Card} class="rows"><h2 class="row-title">Exercises</h2>${[...names].sort((a, b) => a[1].localeCompare(b[1])).map(([id, n]) => html`<${LinkRow} key=${id} to=${`body/lift/${id}`} title=${n} />`)}</${Card}>`}`;
}
export const lifts = g => MAIN.map(id => { const list = past(g.done, g.sets, id); return { id, name: nameOf(g, id), list, top: bestOf(list) }; });
export function Lift({ g, id }) {
  const list = useMemo(() => past(g.done, g.sets, id), [g, id]), top = bestOf(list);
  if (!list.length) return html`<p class="muted">Nothing logged for this yet. It fills in as you train.</p>`;
  const body = list.every(p => !best(p)?.weight), by = new Map(); for (const p of [...list].reverse()) { const b = best(p); if (b) by.set(p.date, { date: p.date, value: body ? b.reps : b.weight }); }
  return html`<${Card}><div class="week two"><div><b>${lift(top.weight, top.reps)}</b><small>best, ${formatDay(top.date, { day: 'numeric', month: 'short' })}</small></div><div><b>${lift(best(list[0]).weight, best(list[0]).reps)}</b><small>latest</small></div></div></${Card}>
    <${Card} title=${body ? 'Most reps in a set' : 'Heaviest set'}><${LineChart} points=${[...by.values()]} label=${`${nameOf(g, id)}, ${body ? 'most reps' : 'heaviest set'}`} format=${v => body ? plural(v, 'rep') : kg(v)} least=${body ? 3 : 5} /></${Card}>
    <${Card} class="rows"><h2 class="row-title">Every session</h2>${list.map(p => html`<${LinkRow} key=${p.id} to=${`body/gym/${p.id}`} title=${lastText(p)} detail=${[formatDay(p.date, full), tagOf(p)].filter(Boolean).join(', ')} />`)}</${Card}>`;
}

// ---- the plan ----
const changeText = (plan, c) => { const s = plan.sessions.find(x => x.id === c.session), e = s?.exercises.find(x => x.id === c.exerciseId); return e && `${s.name}: ${e.name}${c.swapTo ? ` becomes ${c.swapTo.name}, ${targetText(c.swapTo)}` : c.sets ? `, ${targetText(c)}` : ''}${c.notes || c.swapTo?.notes ? `. ${c.notes ?? c.swapTo.notes}` : ''}`; };
export function PlanPage({ g, today }) {
  const [edit, setEdit] = useState(null), [sure, setSure] = useState(false), { plan, block } = g;
  const reset = useAction(async () => { if (!sure) { setSure(true); return; } await db.update('gymPlans', plan?.id ?? PLAN.id, old => ({ ...old, ...structuredClone(PLAN), id: plan?.id ?? PLAN.id })); setSure(false); });
  if (!plan) return html`<p class="muted">No plan yet.</p><${Button} kind="main" busy=${reset.busy} onClick=${() => db.put('gymPlans', structuredClone(PLAN))}>Add the 4-day plan</${Button}>`;
  const same = ['sessions', 'blocks'].every(k => sameValue(plan[k], PLAN[k]));
  return html`<${Card}><h2>12 weeks</h2><p>${where(g, today)}</p>${block && html`<p class="muted">Week 1 ${block.startDate > today ? 'starts' : 'started'} ${formatDay(block.startDate, full)}.</p>`}
      ${block && g.at.state !== 'after' ? html`<${Button} onClick=${() => setEdit('block')}>Change the start date</${Button}>` : html`<${Button} kind="main" onClick=${() => setEdit('new')}>${block ? 'Start the next 12 weeks' : 'Choose when week 1 starts'}</${Button}>`}</${Card}>
    ${plan.blocks?.length > 0 && html`<${Card} class="rows">${plan.blocks.map(b => html`<div key=${b.id} class=${`row ${g.at.state === 'on' && g.at.week >= b.fromWeek && g.at.week <= b.toWeek ? 'picked' : ''}`}><span class="row-text">Week${b.fromWeek === b.toWeek ? ` ${b.fromWeek}` : `s ${b.fromWeek} to ${b.toWeek}`}: ${b.name}${b.notes && html`<small>${b.notes}</small>`}${(b.changes ?? []).map(c => html`<small>${changeText(plan, c)}</small>`)}</span></div>`)}</${Card}>`}
    <${Card} class="rows"><h2 class="row-title">Sessions, in order</h2>${plan.sessions.map(s => html`<${LinkRow} key=${s.id} to=${`body/plan/${s.id}`} title=${s.name} detail=${`${plural(s.exercises.length, 'exercise')}, ${s.minutes} min. Short version: ${plural(s.minimum?.length ?? 0, 'exercise')}`} />`)}</${Card}>
    <${Card} class="rows"><${LinkRow} to="body/old" title="Old weights" detail="Weeks 1 and 2 start at 85 to 90% of them" /></${Card}>
    ${!same && html`<${Card} title="The app’s copy of the plan"><p class="muted">Yours isn’t the same as the 4-day plan in the app. Switching replaces the exercises, targets, short versions and blocks here. Sessions you’ve logged and your start date stay.</p><${Button} busy=${reset.busy} onClick=${reset.run}>${sure ? 'Tap again to replace yours' : 'Use the app’s copy'}</${Button}><${ErrorNote} error=${reset.error} /></${Card}>`}
    ${edit && html`<${BlockSheet} g=${g} today=${today} fresh=${edit === 'new'} onClose=${() => setEdit(null)} />`}`;
}

export function BlockSheet({ g, today, fresh, onClose }) {
  const b = fresh ? null : g.block, monday = mondayOf(today), draft = useDraft(b ? `block.${b.id}` : 'block.new', b ? { id: b.id, startDate: b.startDate } : { id: uid(), startDate: today === monday ? today : addDays(monday, 7) }), f = draft.form, [sure, setSure] = useState(false), close = async () => { await draft.clear(); onClose(); };
  const save = useAction(async () => { if (!isDay(f.startDate)) throw new UserError('Choose a date.'); if (g.blocks.some(x => x.id !== f.id && x.startDate === f.startDate)) throw new UserError('You already have 12 weeks starting that day.'); await db.update('gymBlocks', f.id, old => ({ planId: g.plan.id, ...old, startDate: f.startDate })); await close(); });
  const del = useAction(async () => { if (!sure) { setSure(true); return; } await db.delete('gymBlocks', b.id); await close(); });
  if (!f) return null;
  return html`<${Sheet} title=${b ? 'Your 12 weeks' : 'New 12 weeks'} draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="Week 1 starts" type="date" value=${f.startDate} onInput=${e => draft.set({ startDate: e.target.value })} hint="Each week runs from this weekday." /><p class="muted">Weeks 6 and 12 are deloads. Ramadan pauses the count, and it picks up at week 7.</p>
    <${ErrorNote} error=${save.error ?? del.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>${b && html`<${Button} kind="danger" busy=${del.busy} onClick=${del.run}>${sure ? 'Tap again. Your sessions are kept' : 'Remove these 12 weeks'}</${Button}>`}</form></${Sheet}>`;
}

export function PlanSession({ g, id }) {
  const s = g.plan?.sessions.find(x => x.id === id), [edit, setEdit] = useState(undefined);
  if (!s) return html`<p class="muted">That session isn’t in your plan.</p>`;
  return html`<p class="muted">Changes here are for your next sessions. Ones you’ve started or finished keep what they asked for.</p>
    <${Card} class="rows">${s.exercises.map(e => { const m = s.minimum?.find(x => x.exerciseId === e.id); return html`<button type="button" class="row" key=${e.id} onClick=${() => setEdit(e)}><span class="row-text"><b>${e.name}</b><small class="target-text">${targetText(e)}${e.restSeconds ? `. Rest ${e.restSeconds[0] === e.restSeconds[1] ? restText(e.restSeconds[0]) : `${restText(e.restSeconds[0]).replace(' min', '')} to ${restText(e.restSeconds[1])}`}` : ''}</small>${m && html`<small class="good-text">Short version${m.sets ? `: ${targetText(m)}` : ': the same'}</small>`}</span><${Icon} name="chevron" /></button>`; })}</${Card}>
    <${Button} icon="plus" onClick=${() => setEdit(null)}>Add an exercise</${Button}>
    ${edit !== undefined && html`<${ExerciseSheet} key=${edit?.id ?? 'new'} plan=${g.plan} s=${s} ex=${edit} onClose=${() => setEdit(undefined)} />`}`;
}
const KINDS = { ramp: 'Ramp sets', warmup: 'Warm-up sets', top: 'Top set', backoff: 'Back-off sets', work: 'Sets', test: 'Test set' };
function ExerciseSheet({ plan, s, ex, onClose }) {
  const m = s.minimum?.find(x => x.exerciseId === ex?.id), txt = v => v == null ? '' : String(v), group = g => ({ ...g, count: txt(g.count), low: txt(g.reps?.[0]), high: txt(g.reps?.[1]) });
  const draft = useDraft(`exercise.${plan.id}.${s.id}.${ex?.id ?? 'new'}`, { id: ex?.id ?? uid(), name: ex?.name ?? '', sets: (ex?.sets ?? [{ kind: 'work', count: 3, reps: [8, 10] }]).map(group), rest: txt(ex?.restSeconds?.[0] ?? 90), step: ex?.step ?? 'smallest', stepKg: txt(ex?.stepKg ?? 2.5), notes: ex?.notes ?? '', short: !!m, shortSets: m?.sets ? txt(countSets(m.sets)) : '' });
  const f = draft.form, close = async () => { await draft.clear(); onClose(); }, [sure, setSure] = useState(false), setGroup = (i, p) => draft.set({ sets: f.sets.map((g, j) => j === i ? { ...g, ...p } : g) });
  const write = fn => db.update('gymPlans', plan.id, p => p && { ...p, sessions: p.sessions.map(x => x.id === s.id ? fn(x) : x) });
  const save = useAction(async () => {
    const name = f.name.trim(), whole = (v, a, b, what) => { const n = number(v); if (n === null || n % 1 || n < a || n > b) throw new UserError(`${what} should be a whole number from ${a} to ${b}.`); return n; };
    if (!name) throw new UserError('Give the exercise a name.');
    const sets = f.sets.map(({ count, low, high, reps, ...g }) => { const c = whole(count, 1, 10, 'The number of sets'); if (!low.trim() && !high.trim()) return { ...g, count: c }; const a = whole(low, 1, 100, 'Reps'), b = whole(high || low, 1, 100, 'Reps'); if (a > b) throw new UserError('The lower reps come first, like 8 to 10.'); return { ...g, count: c, reps: [a, b] }; });
    const rest = whole(f.rest, 0, 900, 'Rest in seconds'), stepKg = number(f.stepKg); if (f.step === 'fixed' && !(stepKg > 0 && stepKg <= 50)) throw new UserError('Weight to add should be from 0.25 to 50 kg.');
    const max = countSets(sets), n = f.short && f.shortSets.trim() ? whole(f.shortSets, 1, max, 'Sets in the short version') : null; let left = n;
    const cut = n === null ? undefined : m?.sets && countSets(m.sets) === n ? m.sets : sets.flatMap(g => { if (isWarm(g)) return [g]; const c = Math.min(g.count, left); left -= c; return c ? [{ ...g, count: c }] : []; });
    await write(x => {
      const old = x.exercises.find(e => e.id === f.id), next = { ...old, id: f.id, name, sets, restSeconds: old?.restSeconds?.[0] === rest ? old.restSeconds : rest ? [rest, rest] : undefined, step: f.step, stepKg: f.step === 'fixed' ? stepKg : undefined, notes: f.notes.trim() || undefined }, one = { exerciseId: f.id, ...(cut && { sets: cut }) };
      const exercises = old ? x.exercises.map(e => e.id === f.id ? next : e) : [...x.exercises, next], min = (x.minimum ?? []).filter(e => f.short || e.exerciseId !== f.id);
      return { ...x, exercises, minimum: !f.short ? min : min.some(e => e.exerciseId === f.id) ? min.map(e => e.exerciseId === f.id ? { ...(e.notes && { notes: e.notes }), ...one } : e) : [...min, one] };
    }); await close();
  });
  const up = useAction(async () => { await write(x => { const i = x.exercises.findIndex(e => e.id === ex.id); if (i < 1) return x; const l = [...x.exercises]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; return { ...x, exercises: l }; }); onClose(); });
  const del = useAction(async () => {
    if (s.exercises.length === 1) throw new UserError('A session needs at least one exercise.'); if (!sure) { setSure(true); return; }
    await db.update('gymPlans', plan.id, p => p && { ...p, sessions: p.sessions.map(x => x.id === s.id ? { ...x, exercises: x.exercises.filter(e => e.id !== ex.id), minimum: (x.minimum ?? []).filter(e => e.exerciseId !== ex.id) } : x), blocks: p.blocks?.map(b => b.changes ? { ...b, changes: b.changes.filter(c => !(c.session === s.id && c.exerciseId === ex.id)) } : b) }); await close();
  });
  if (!f) return null;
  return html`<${Sheet} title=${ex ? 'Edit exercise' : 'New exercise'} draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="Exercise" maxlength="200" value=${f.name} onInput=${e => draft.set({ name: e.target.value })} />
    ${f.sets.map((g, i) => html`<fieldset key=${i}><legend>${KINDS[g.kind]}</legend><div class="three"><${Field} label="Sets" inputmode="numeric" maxlength="2" value=${g.count} onInput=${e => setGroup(i, { count: e.target.value })} />${!isWarm(g) && html`<${Field} label="Reps from" inputmode="numeric" maxlength="3" value=${g.low} onInput=${e => setGroup(i, { low: e.target.value })} /><${Field} label="to" inputmode="numeric" maxlength="3" value=${g.high} onInput=${e => setGroup(i, { high: e.target.value })} />`}</div>
      ${g.kind === 'work' && html`<${Switch} label="Last set to failure" on=${!!g.lastToFailure} onChange=${v => setGroup(i, { lastToFailure: v || undefined })} />`}</fieldset>`)}
    <${Field} label="Rest in seconds" inputmode="numeric" maxlength="3" value=${f.rest} onInput=${e => draft.set({ rest: e.target.value })} />
    <${Chips} label="When every set hits the top" value=${f.step} options=${[['fixed', 'Add a set weight'], ['smallest', 'Next weight up'], ['none', 'Don’t add']]} onChange=${v => draft.set({ step: v })} />${f.step === 'fixed' && html`<${Field} label="Weight to add (kg)" inputmode="decimal" maxlength="5" value=${f.stepKg} onInput=${e => draft.set({ stepKg: e.target.value })} />`}
    <${Area} label="Form notes" maxlength="500" value=${f.notes} onValue=${v => draft.set({ notes: v })} />
    <${Switch} label="In the short version" on=${f.short} onChange=${v => draft.set({ short: v })} />${f.short && html`<${Field} label="Sets in the short version" hint="Leave empty to do them all" inputmode="numeric" maxlength="2" value=${f.shortSets} onInput=${e => draft.set({ shortSets: e.target.value })} />`}
    <${ErrorNote} error=${save.error ?? up.error ?? del.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>
    ${ex && html`${!draft.dirty && html`<${Button} busy=${up.busy} onClick=${up.run}>Move up</${Button}>`}<${Button} kind="danger" busy=${del.busy} onClick=${del.run}>${sure ? 'Tap again to remove' : 'Remove exercise'}</${Button}>`}</form></${Sheet}>`;
}

// What you used to lift, for weeks 1 and 2. Squat and overhead press are found in week 1 instead.
export function OldWeights({ g }) {
  const [v, setV] = useState(() => Object.fromEntries(Object.entries(g.old).map(([k, n]) => [k, String(n)]))), [bad, setBad] = useState(null), auto = useAutosave(value => db.putNow('settings', { id: 'gymOld', value }));
  const set = (id, text) => { const next = { ...v, [id]: text }; setV(next); const wrong = Object.values(next).some(t => t.trim() && !((number(t) ?? -1) >= 0 && number(t) <= 600)); setBad(wrong); if (!wrong) auto.change(Object.fromEntries(Object.entries(next).filter(([, t]) => t.trim() && number(t) > 0).map(([k, t]) => [k, number(t)]))); };
  return html`<p class="muted">What you used to lift for the same reps, in kg. Leave any you don’t know. Your squat and overhead press are found in week 1, so they aren’t here.</p>
    ${bad ? html`<p class="bad-text" role="alert">Use numbers only, like 42.5.</p>` : html`<${SaveState} state=${auto.state} />`}
    ${(g.plan?.sessions ?? []).map(s => html`<${Card} key=${s.id} title=${s.name}><div class="old">${s.exercises.filter(e => !FINDS.includes(e.id) && e.step !== 'none').map(e => html`<${Field} key=${e.id} label=${e.name} inputmode="decimal" maxlength="6" value=${v[e.id] ?? ''} onInput=${x => set(e.id, x.target.value)} />`)}</div></${Card}>`)}`;
}
