import { addDays, daysBetween, mondayOf } from '../core/dates.js';

// The gym is a queue of sessions, not fixed days. Everything here is worked out from the
// plan, the sessions you've finished and the sets you've logged.
export const WEEKS = 12, RESUME = 7, TESTS = ['bench', 'squat', 'pull-up'], FINDS = ['squat', 'ohp'], MAIN = ['bench', 'squat', 'pull-up', 'ohp'];

// ---- the 12 weeks: { id, planId, startDate, resumeWeek } ----
// Ramadan pauses the counter, and it picks up at week 7 the day after. That first week runs
// on to the end of a full training week. A Ramadan that comes after week 7 carries on with
// the week it cut short, or the next one if that week was finished; one that comes before the block
// started delays week 1.
// { state: 'none' | 'before' | 'on' | 'ramadan' | 'after', week, days, back, resume }
export function blockAt(block, seasons, day) {
  if (!block) return { state: 'none', week: null };
  const at = (from, base, d) => base + Math.max(0, Math.floor(daysBetween(from, d) / 7));
  let from = block.startDate, base = 1;
  for (const r of seasons.filter(s => s.kind === 'ramadan' && s.end >= block.startDate).sort((a, b) => a.start.localeCompare(b.start))) {
    if (r.start > day) break;
    const cut = addDays(r.start, -1), week = cut < block.startDate ? 0 : at(from, base, cut), next = week + (daysBetween(from, cut) % 7 === 6);
    if (next > WEEKS) break;
    const resume = week ? Math.max(block.resumeWeek ?? RESUME, next) : 1, back = addDays(r.end, 1);
    if (day <= r.end) return day < block.startDate ? { state: 'before', week: null, days: daysBetween(day, back) } : { state: 'ramadan', week: week || null, resume, back };
    const over = ((daysBetween(block.startDate, back) % 7) + 7) % 7;
    from = over ? addDays(back, 7 - over) : back; base = resume;
  }
  if (day < block.startDate) return { state: 'before', week: null, days: daysBetween(day, block.startDate) };
  const week = at(from, base, day);
  return week > WEEKS ? { state: 'after', week: null } : { state: 'on', week };
}
// The block to show: the one you're in, else the next to start, else the last one finished.
export function currentBlock(blocks, seasons, day) {
  const l = [...blocks].sort((a, b) => a.startDate.localeCompare(b.startDate)), now = l.filter(b => b.startDate <= day).at(-1) ?? null, next = l.find(b => b.startDate > day) ?? null;
  return now && !(next && blockAt(now, seasons, day).state === 'after') ? now : next;
}
// The plan in use on a day: the block's, or the first one.
export const planOn = (plans, blocks, seasons, day) => plans.find(p => p.id === currentBlock(blocks, seasons, day)?.planId) ?? plans[0] ?? null;
export const inRamadan = (seasons, day) => seasons.some(s => s.kind === 'ramadan' && day >= s.start && day <= s.end);
export const part = (plan, week) => week ? plan?.blocks?.find(b => b.fromWeek <= week && week <= b.toWeek) ?? null : null;
// What kind of session this is: 'reset', 'build', 'deload', 'test', 'ramadan' or 'free' (outside a block).
export const phaseOf = (plan, at, ramadan) => ramadan ? 'ramadan' : part(plan, at.week)?.kind ?? (at.state === 'on' ? 'build' : 'free');
// Four a week, three in Ramadan.
export const weekTarget = (plan, ramadan) => ramadan ? Math.min(3, plan.sessions.length) : plan.sessions.length;

// ---- the queue ----
// Whichever you've done least, in the plan's order. So one done out of turn isn't asked for
// again until the others catch up, and a missed one is simply next.
export function nextSession(plan, done) {
  const count = id => done.filter(s => s.sessionId === id).length;
  return plan.sessions.reduce((a, s) => count(s.id) < count(a.id) ? s : a, plan.sessions[0]);
}
export const finished = s => !!s.endedAt;
export const thisWeek = (sessions, day) => sessions.filter(s => finished(s) && s.date <= day && mondayOf(s.date) === mondayOf(day)).length;

// ---- what a session asks for ----
const warm = s => s.kind === 'ramp' || s.kind === 'warmup';
export const countSets = sets => sets.reduce((n, s) => n + (warm(s) ? 0 : s.count), 0);
// The first `cap` working sets.
const trim = (sets, cap) => sets.flatMap(s => { if (warm(s)) return [s]; const count = Math.min(s.count, cap); cap -= count; return count ? [{ ...s, count }] : []; });
// Deload: half the sets (3 becomes 2), nothing to failure.
const half = sets => sets.map(s => { if (warm(s)) return s; const { lastToFailure, ...r } = s; return { ...r, count: Math.ceil(s.count / 2) }; });
const TEST = { kind: 'test', count: 1, reps: [8, 8], repsLeft: 1 };

// The session for this week: exercises swapped for the block, halved in a deload, with the
// 8-rep tests in week 12. A deload keeps the exercises of the block before it.
export function build(plan, id, { week = null, phase = 'free' } = {}) {
  const s = plan.sessions.find(x => x.id === id), b = part(plan, week), easy = phase === 'deload' || phase === 'test';
  const before = () => [...plan.blocks].filter(x => x.toWeek < b.fromWeek && x.changes?.length).sort((a, c) => c.toWeek - a.toWeek)[0];
  const from = b && !b.changes?.length && (b.kind === 'deload' || b.kind === 'test') ? before() : b;
  const changes = new Map((from?.changes ?? []).filter(c => c.session === id).map(c => [c.exerciseId, c]));
  const vary = (e, cap) => {
    const c = changes.get(e.id), base = c?.swapTo ? { ...c.swapTo } : { ...e, ...(c?.sets && { sets: c.sets }) };
    const notes = [base.notes, c?.notes].filter(Boolean).join(' ');
    return { ...base, ...(notes && { notes }), ...(cap !== undefined && { sets: trim(base.sets, cap) }) };
  };
  const ease = x => !easy ? x : phase === 'test' && TESTS.includes(x.id) ? { ...x, sets: [...x.sets.filter(warm), TEST] } : { ...x, sets: half(x.sets) };
  const full = s.exercises.map(e => ease(vary(e)));
  const short = (s.minimum ?? []).map(m => {
    const e = s.exercises.find(x => x.id === m.exerciseId), c = changes.get(e.id), x = !m.sets ? vary(e) : c?.swapTo || c?.sets ? vary(e, countSets(m.sets)) : { ...vary(e), sets: m.sets };
    return ease({ ...x, ...(m.notes && { notes: m.notes }) });
  });
  return { id: s.id, name: s.name, focus: s.focus, minutes: s.minutes, minimumMinutes: s.minimumMinutes ?? 40, exercises: full, minimum: short };
}

// One line per set. Only the last of a group goes to failure, unless it has no rep target.
export const slots = ex => ex.sets.flatMap(g => Array.from({ length: g.count }, (_, i) => ({ kind: g.kind, reps: g.reps ?? null, want: g.repsLeft ?? null, percent: g.percentOfTop ?? null, failure: !!g.lastToFailure && (!g.reps || i === g.count - 1) }))).map((s, n) => ({ n, ...s }));
const range = r => r[0] === r[1] ? `${r[0]}` : `${r[0]}-${r[1]}`;
const NAMES = { ramp: 'Ramp', warmup: 'Warm-up', top: 'Top', backoff: 'Back-off', work: 'Set', test: 'Test', find: 'Try' };
export const setName = (s, all) => { const same = all.filter(x => x.kind === s.kind); return same.length > 1 ? `${NAMES[s.kind]} ${same.indexOf(s) + 1}` : NAMES[s.kind]; };
export function targetText(ex) {
  return ex.sets.map(g => {
    if (g.kind === 'ramp') return 'ramp up'; if (g.kind === 'warmup') return `${g.count} warm-up`;
    if (g.kind === 'test') return 'one clean set of 8';
    const reps = g.reps ? ` x ${range(g.reps)}` : '', end = g.lastToFailure ? g.reps ? ', last to failure' : ' to failure' : g.repsLeft != null ? `, ${g.repsLeft} left` : '';
    return `${g.kind === 'top' ? 'top set' : g.kind === 'backoff' ? `${g.count} back-off` : g.count}${reps}${g.percentOfTop ? ` at ${g.percentOfTop}%` : ''}${end}`;
  }).join(', then ');
}
export const restText = s => s % 60 ? s < 60 || s % 30 ? `${s} s` : `${Math.floor(s / 60)} min 30` : `${s / 60} min`;

// How long to rest after a set, or null: nothing after warm-ups, and a superset rests after the pair.
export function restAfter(exercises, ex, n, sets) {
  const s = sets.find(x => x.exerciseId === ex.id && x.n === n); if (!s || warm(s) || s.kind === 'find' && !ex.restSeconds) return null;
  const pair = exercises.slice(exercises.indexOf(ex) + 1).find(e => e.id === ex.supersetWith || e.supersetWith === ex.id);
  if (pair && slots(pair).some(x => x.n === n) && !sets.some(x => x.exerciseId === pair.id && x.n === n && x.done)) return { next: pair.name };
  return ex.restSeconds ? { seconds: ex.restSeconds[0], upTo: ex.restSeconds[1] } : null;
}

// ---- progress ----
export const kg = n => `${Math.round(n * 100) / 100} kg`;
const near = (n, step) => Math.round(Math.round(n / step) * step * 100) / 100;
const plate = ex => ex.step === 'fixed' && ex.stepKg ? ex.stepKg : 0.5;
export const share = (n, percent, ex) => near(n * percent / 100, plate(ex));
// 85 to 90% of an old weight, on a weight you can load.
export function ease(old, ex) {
  const s = plate(ex), top = Math.floor(old * .9 / s + 1e-9) * s;
  return top >= old * .85 ? near(top, s) : near(old * .875, .5);
}

// Every time you did this exercise, newest first, with what that day asked for.
export function past(sessions, sets, id, except) {
  const mine = new Map(); for (const s of sets) if (s.exerciseId === id && s.done && s.kind !== 'find') { if (!mine.has(s.session)) mine.set(s.session, []); mine.get(s.session).push(s); }
  return sessions.filter(s => s.id !== except && mine.has(s.id)).sort((a, b) => b.date.localeCompare(a.date) || (b.startedAt ?? '').localeCompare(a.startedAt ?? '')).map(s => ({
    id: s.id, date: s.date, phase: s.phase, blockId: s.blockId ?? null, sets: mine.get(s.id).sort((a, b) => a.n - b.n),
    target: (s.short && s.minimum?.find(e => e.id === id)) || s.exercises?.find(e => e.id === id) || null,
  }));
}
const heaviest = l => l.reduce((m, s) => Math.max(m, s.weight ?? 0), 0);
const working = p => p.sets.filter(s => !warm(s));
// The weight that counts: the top set's if there is one, or the heaviest working set.
const mainWeight = p => { const w = working(p), top = w.filter(s => s.kind === 'top' || s.kind === 'test'); return heaviest(top.length ? top : w); };
export const best = p => { const w = mainWeight(p), s = working(p).filter(x => (x.weight ?? 0) === w).sort((a, b) => b.reps - a.reps)[0]; return s ? { weight: w, reps: s.reps } : null; };

export const lift = (w, reps) => `${w ? kg(w) : 'bodyweight'} x ${reps}`;
// The heaviest of several sessions, then the most reps.
export const bestOf = list => list.map(p => ({ ...best(p), date: p.date })).filter(b => b.reps != null).sort((a, b) => b.weight - a.weight || b.reps - a.reps)[0] ?? null;
export const nameOf = ({ sessions, plan }, id) => { for (const s of sessions) { const e = [...s.exercises, ...s.minimum].find(e => e.id === id); if (e) return e.name; } for (const s of plan?.sessions ?? []) { const e = s.exercises.find(e => e.id === id); if (e) return e.name; } return 'Exercise'; };
// "80 kg x 8, then 70 kg x 10, 9 (2 left)", with the reps left on the last set that has them.
export function lastText(p) {
  const groups = []; for (const s of working(p)) { const g = groups.at(-1); if (g && g.w === (s.weight ?? 0)) g.reps.push(s.reps); else groups.push({ w: s.weight ?? 0, reps: [s.reps] }); }
  const left = working(p).filter(s => !s.failure && s.left != null).at(-1)?.left;
  return groups.map(g => lift(g.w, g.reps.join(', '))).join(', then ') + (left == null ? '' : ` (${left} left)`);
}

// Did every set in the group reach the top of its range, at the day's weight, with something
// left? Sets to failure always end with nothing left, so only their reps count.
function grade(p, kinds, weight) {
  if (!p.target) return { ready: false, why: 'none' };
  const want = slots(p.target).filter(s => kinds.includes(s.kind) && s.reps), got = p.sets.filter(s => kinds.includes(s.kind));
  if (!want.length) return { ready: false, why: 'none' };
  const aim = s => want.find(w => w.n === s.n) ?? want.filter(w => w.kind === s.kind).at(-1) ?? want.at(-1), top = Math.max(...want.map(w => w.reps[1])), low = Math.min(...want.map(w => w.reps[0]));
  const heavy = s => { const a = aim(s), need = a.percent ? weight * a.percent / 100 - 2.5 : weight; return (s.weight ?? 0) >= need - .01; };
  const why = got.length < want.length ? 'sets' : got.some(s => s.reps < aim(s).reps[1] || !heavy(s)) ? 'reps' : got.some(s => !s.failure && s.left === 0) ? 'grind' : got.some(s => !s.failure && s.left == null) ? 'left' : null;
  return { ready: !why, why, top, low, want: want.length, got: got.length };
}
// Better than the time before: more weight, or more reps at the same weight, set for set.
function better(a, b) {
  const wa = mainWeight(a), wb = mainWeight(b); if (wa !== wb) return wa > wb;
  const ra = working(a), rb = working(b), n = Math.min(ra.length, rb.length), sum = l => l.slice(0, n).reduce((t, s) => t + s.reps, 0);
  return sum(ra) > sum(rb);
}
// Three sessions without beating the best before them. A planned drop in weight starts over.
export function stalled(list) {
  const drop = list.findIndex((p, i) => i + 1 < list.length && mainWeight(p) < mainWeight(list[i + 1]) * .95), since = drop < 0 ? list : list.slice(0, drop + 1), before = since.slice(3);
  return before.length > 0 && since.slice(0, 3).every(p => before.some(b => !better(p, b)));
}

// What to lift today. { kind, weight, back, why }: `weight` is null when it's yours to choose,
// and `back` is for back-off sets that don't follow the top set by a percentage.
//   find, first  no weight yet      reset  85 to 90% of the old one     hold   same on purpose
//   up, next     every set hit it   same   not yet                      drop   stuck for 3 sessions
export function suggest(ex, list, { phase = 'free', blockId = null, old = null } = {}) {
  const real = list.filter(p => p.phase !== 'deload' && p.phase !== 'test'), last = real[0] ?? list[0], lows = slots(ex).filter(s => s.reps).map(s => s.reps[0]), low = lows.length ? Math.min(...lows) : null;
  const out = (kind, weight, why, back = null) => ({ kind, weight, why, back });
  const reset = from => out('reset', ease(from, ex), `85 to 90% of your old ${kg(from)}. If it feels easy, your old reps were short. If it feels hard, that’s your real weight.`);
  if (!last) return old ? reset(old) : FINDS.includes(ex.id) ? out('find', null, `Find a weight you can lift for ${low ?? 8} clean reps with 2 left.`) : out('first', null, low ? `First time. Choose a weight you can lift for ${low} clean reps with 2 left.` : 'First time. Choose a weight you can control.');
  const w = mainWeight(last), rest = working(last).filter(s => s.kind === 'backoff'), step = ex.step === 'fixed' ? ex.stepKg ?? 2.5 : 0;
  if (phase === 'reset' && blockId && w && !list.some(p => p.blockId === blockId)) return reset(w);
  // Back-offs with their own weight, the first time: what you lifted for 8 before.
  const split = ex.sets.some(s => s.kind === 'backoff' && !s.percentOfTop), lastBack = rest.length ? heaviest(rest) : w, wasSplit = !!last.target?.sets.some(s => s.kind === 'backoff' && !s.percentOfTop);
  const again = low === Math.max(...slots(ex).filter(s => s.reps).map(s => s.reps[1])) ? '' : `, and back to ${low} reps`;
  const g = grade(last, wasSplit ? ['top'] : ['top', 'backoff', 'work', 'test'], w), b = split && wasSplit ? grade(last, ['backoff'], lastBack) : g;
  const back = split ? near(lastBack + (b.ready && phase !== 'ramadan' && phase !== 'deload' && phase !== 'test' ? step : 0), .25) : null;
  if (phase === 'ramadan') return out('hold', w, 'Ramadan: hold this weight. Keeping it is the win.', back);
  if (phase === 'deload') return out('hold', w, 'Deload: same weight, half the sets, nothing to failure.', back);
  if (phase === 'test') return out('hold', w, ex.sets.some(s => s.kind === 'test') ? 'Test day: one clean set of 8 at this weight or more.' : 'Same weight, half the sets, nothing to failure.', back);
  if (g.ready) return step ? out('up', near(w + step, .25), `Every set hit the top of its range. Up ${kg(step)}${again}.`, back)
    : ex.step === 'none' ? out('same', w, `Every set hit ${g.top}. Your plan doesn’t add weight here.`) : out('next', null, `Every set hit ${g.top} at ${kg(w)}. Go to the next weight up${again}.`);
  if (stalled(real.filter(p => p.phase !== 'ramadan'))) return { ...out('drop', w, 'No progress for 3 sessions. Check sleep and food first. Then drop 10% and build back up.', back), lighter: near(w * .9, plate(ex)) };
  return out('same', w, { sets: `You did ${g.got} of ${g.want} sets last time, so stay here until you finish them all.`, reps: `Stay here until every set reaches the top of its range.`, grind: 'Every set got there, but with nothing left. Do it once more with 1 or 2 in hand.', left: 'Every set got there. Log reps left and I’ll know when to go up.', none: 'Same weight as last time.' }[g.why], back);
}

// A try while finding a weight: 8 clean reps with 2 left is the one.
export const judge = ({ reps, left }, low = 8) => reps < low || left < 2 ? 'heavy' : left > 2 ? 'light' : 'found';

// The weight to show for a set that isn't logged yet. Later sets follow what you really used.
const RAMP = [[50, 5], [70, 3], [85, 1]];
export function prefill(ex, s, all, sets, tip) {
  const mine = sets.filter(x => x.done), main = mine.filter(x => x.kind === 'top' || x.kind === 'test').at(-1)?.weight ?? tip.weight;
  if (s.kind === 'ramp') { const i = all.filter(x => x.kind === 'ramp').indexOf(s), [pc, reps] = RAMP[i] ?? RAMP.at(-1); return { weight: tip.weight ? share(tip.weight, pc, ex) : null, reps }; }
  if (s.kind === 'warmup') return { weight: null, reps: null };
  if (s.kind === 'backoff') return { weight: mine.filter(x => x.kind === 'backoff').at(-1)?.weight ?? (s.percent ? main ? share(main, s.percent, ex) : null : tip.back), reps: null };
  return { weight: mine.filter(x => x.kind === s.kind).at(-1)?.weight ?? tip.weight, reps: null };
}

// ---- rest ----
// From the moment the set was logged, so putting the app away doesn't stop it.
export const restLeft = (r, now) => Math.max(0, new Date(r.startedAt).getTime() + r.seconds * 1000 - now);

// What's on screen: the version you chose, plus anything else you've already logged.
export const showing = (s, sets) => { const list = s.short ? s.minimum : s.exercises; return [...list, ...(s.short ? s.exercises : s.minimum).filter(e => !list.some(x => x.id === e.id) && sets.some(x => x.exerciseId === e.id && x.done))]; };
export const isWarm = warm;
// What's wrong with a set, or null. The tick, Finish and later edits all use this. Warm-ups need nothing.
// Only the tick asks for reps left: after that you can add them any time.
export const setProblem = (x, needLeft = false) => warm(x) ? null : x.weight == null ? 'Add the weight. 0 means bodyweight.' : x.weight > 600 ? 'That weight looks wrong. Check it.' : x.reps == null || x.reps % 1 || x.reps > 200 ? 'Add how many reps you did.'
  : x.failure ? null : x.left == null ? needLeft ? 'Add reps left: how many more you could have done. 0 means none.' : null : x.left % 1 || x.left > 30 ? 'Check the reps left: how many more you could have done. 0 means none.' : null;
// Has anything been typed? Sets to failure always have 0 left.
export const started = x => x.weight != null || x.reps != null || !x.failure && x.left != null;
// An exercise's sets in order, with any you added, and what a logged set is called.
export const linesOf = (ex, mine) => { const lines = slots(ex); return [...lines, ...mine.filter(x => x.n >= lines.length && x.kind !== 'find').map(x => ({ n: x.n, kind: x.kind, reps: lines.at(-1)?.reps ?? null, want: null, failure: false }))]; };
export const nameOfSet = (ex, x, mine) => { const all = linesOf(ex, mine), line = all.find(l => l.n === x.n); return x.kind === 'find' ? `Try ${x.n - 99}` : line ? setName(line, all) : 'Set'; };
