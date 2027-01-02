import { html, useState, useLive, useAction, useDraft, Card, Button, Field, Chips, Sheet, Note, ErrorNote } from '../ui/kit.js';
import { useDay, useNow } from '../ui/day.js';
import { db } from '../core/db.js';
import { isTime } from '../core/dates.js';
import { UserError, uid } from '../core/util.js';
import { dayName } from '../logic/tasks.js';
import { timeline, nowNext } from '../logic/day.js';
import { fromTemplate, withTimes } from '../logic/routine.js';

// Wake times travel with a planned day, so editing the template later doesn't change it.
const timesOf = p => p ? { kind: p.kind ?? null, mustBeUpBy: p.mustBeUpBy ?? null, getUp: p.getUp ?? null } : {};
export const KINDS = [['work', 'Work'], ['off', 'Day off'], ['other', 'Other']];

export function BlockList({ plan, day, now }) {
  const t = useNow();
  if (plan === undefined) return null;
  const line = timeline(plan?.blocks ?? [], day), current = now && nowNext(plan?.blocks ?? [], day, t).now;
  return html`<${Card}><div class="between"><h2>Time blocks</h2><a class="link" href=${`#/today/blocks/${day}`}>${line.length ? 'Edit blocks' : 'Set up'}</a></div>
    ${plan?.templateName && html`<small>${plan.templateName}</small>`}
    ${line.length ? html`<ol class="blocks">${line.map(b => html`<li class=${current?.id === b.id ? 'current' : now && b.to <= t ? 'over' : ''}><span class="time">${b.start}</span><span>${b.title}<small>until ${b.end}</small></span></li>`)}</ol>`
      : html`<p class="muted">Lay out the day in blocks and Now and Next appear at the top.</p>`}</${Card}>`;
}

// Blocks as you edit them, for a day or a template.
export function BlockFields({ blocks, onChange }) {
  const change = (id, patch) => onChange(blocks.map(b => b.id === id ? { ...b, ...patch } : b)), last = blocks.at(-1)?.end;
  return html`${blocks.map(b => html`<div class="card block-edit" key=${b.id}><${Field} label="Block" maxlength="200" value=${b.title} onInput=${e => change(b.id, { title: e.target.value })} />
      <div class="pair"><${Field} label="Start" type="time" value=${b.start} onInput=${e => change(b.id, { start: e.target.value })} /><${Field} label="End" type="time" value=${b.end} onInput=${e => change(b.id, { end: e.target.value })} /></div>
      <${Button} kind="small" onClick=${() => onChange(blocks.filter(x => x.id !== b.id))}>Remove</${Button}></div>`)}
    <${Button} icon="plus" onClick=${() => onChange([...blocks, { id: uid(), title: '', start: last ?? '09:00', end: last ? plusHour(last) : '10:00' }])}>Add block</${Button}>`;
}
export function checkBlocks(list, day) {
  const blocks = list.map(b => ({ ...b, title: b.title.trim() }));
  for (const b of blocks) {
    if (!b.title) throw new UserError(`The block at ${b.start || '?'} needs a name.`);
    if (!isTime(b.start) || !isTime(b.end)) throw new UserError(`“${b.title}” needs a start and an end time.`);
    if (b.start === b.end) throw new UserError(`“${b.title}” starts and ends at the same time.`);
  }
  return timeline(blocks, day).map(({ from, to, ...b }) => b);
}

// One day's blocks: start from a template, change them, save them as a template.
export function Blocks({ day }) {
  const today = useDay(), templates = useLive(() => db.all('templates'), ['templates']);
  const saved = useLive(async () => await db.get('dayPlans', day) ?? null, ['dayPlans']);
  if (!templates || saved === undefined) return null;
  return html`<${BlockEditor} key=${saved?.updatedAt ?? 'none'} day=${day} today=${today} saved=${saved} templates=${templates} />`;
}
function BlockEditor({ day, today, saved, templates }) {
  const draft = useDraft(`blocks.${day}`, { blocks: saved?.blocks ?? [], templateId: saved?.templateId ?? null, templateName: saved?.templateName ?? '', ...timesOf(withTimes(saved, templates)) });
  const [swap, setSwap] = useState(null), [naming, setNaming] = useState(false), f = draft.form;
  const check = () => checkBlocks(f.blocks, day);
  const save = useAction(async () => { const blocks = check(); await db.update('dayPlans', day, old => ({ ...old, date: day, templateId: f.templateId, templateName: f.templateName, ...timesOf(f), blocks })); await draft.clear(); location.hash = day > today ? '#/routine' : day === today ? '#/today' : `#/today/${day}`; });
  if (!f) return null;
  const use = t => { draft.set(fromTemplate(t)); setSwap(null); };
  return html`<p class="muted">${dayName(day, today)}${f.templateName ? `, from ${f.templateName}` : ''}</p>
    ${draft.restored && draft.dirty && html`<${Note} actions=${html`<${Button} kind="small" onClick=${() => { setSwap(null); draft.clear(); }}>Discard changes</${Button}>`}>Picked up where you left off. These changes aren’t saved yet.</${Note}>`}
    ${templates.length > 0 && html`<${Card} title="Start from a template"><div class="chips">${templates.map(t => html`<button type="button" key=${t.id} aria-pressed=${t.id === f.templateId ? 'true' : 'false'} onClick=${() => f.blocks.length ? setSwap(t) : use(t)}>${t.name}</button>`)}</div>
      ${swap && html`<${Note} tone="warn" title=${`Use ${swap.name}?`} actions=${html`<${Button} kind="small main" onClick=${() => use(swap)}>Replace blocks</${Button}><${Button} kind="small" onClick=${() => setSwap(null)}>Keep these</${Button}>`}>This replaces the ${f.blocks.length} below.</${Note}>`}</${Card}>`}
    <form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
      <${BlockFields} blocks=${f.blocks} onChange=${blocks => draft.set({ blocks })} />
      <${ErrorNote} error=${save.error} />
      <${Button} type="submit" kind="main" busy=${save.busy}>Save blocks</${Button}>
      ${f.blocks.length > 0 && html`<${Button} onClick=${() => setNaming(true)}>Save as a template too</${Button}>`}</form>
    ${naming && html`<${TemplateSheet} day=${day} check=${check} templates=${templates} suggest=${f.templateName} onClose=${() => setNaming(false)} onSaved=${t => { draft.set({ templateId: t.id, templateName: t.name, ...timesOf(t) }); setNaming(false); }} />`}`;
}
const plusHour = t => `${String((Number(t.slice(0, 2)) + 1) % 24).padStart(2, '0')}${t.slice(2)}`;

function TemplateSheet({ day, check, templates, suggest, onClose, onSaved }) {
  const draft = useDraft(`saveas.${day}`, { id: uid(), name: suggest, kind: 'work' }), { id, name = '', kind } = draft.form ?? {};
  const same = templates.find(t => t.name.trim().toLowerCase() === name.trim().toLowerCase());
  const save = useAction(async () => {
    if (!name.trim()) throw new UserError('Give the template a name.');
    const blocks = check().map(({ id, ...b }) => b);
    const t = await db.update('templates', same?.id ?? id, old => ({ kind, ...old, name: name.trim(), blocks })); await draft.clear(); onSaved(t);
  });
  if (!draft.form) return null;
  return html`<${Sheet} title="Save as a template" draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="Template name" maxlength="200" value=${name} onInput=${e => draft.set({ name: e.target.value })} />
    ${same ? html`<p class="muted">You already have “${same.name}”. Saving replaces its blocks. Days already planned stay as they are.</p>`
      : html`<${Chips} label="Kind of day" value=${kind} options=${KINDS} onChange=${v => draft.set({ kind: v })} />`}
    <${ErrorNote} error=${save.error} /><${Button} type="submit" kind="main" busy=${save.busy}>${same ? 'Replace template' : 'Save template'}</${Button}></form></${Sheet}>`;
}
