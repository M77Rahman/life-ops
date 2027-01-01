import { html, useState, useEffect, useStore, useLive, useAction, useDraft, useWrites, Card, Button, LinkRow, Field, Area, Sheet, Note, ErrorNote, Tick, Icon } from '../ui/kit.js';
import { Locked } from '../ui/locked.js';
import { db } from '../core/db.js';
import { lock } from '../core/lock.js';
import { localTime } from '../core/dates.js';
import { lifeDay } from '../core/prayer.js';
import { UserError, uid } from '../core/util.js';
import { dayName } from '../logic/tasks.js';
import { FEELINGS, SAMARITANS, dial } from '../logic/mind.js';
import { saveNoted, deleteNoted } from './decisions.js';

const useStruggles = () => useLive(() => db.all('struggles'), ['struggles']), latest = (a, b) => b.at.localeCompare(a.at);

// Always on this page and never behind the passcode, so help is two taps from anywhere.
function Calls() {
  const who = useLive(async () => (await db.get('settings', 'trusted'))?.value ?? null, ['settings']), [edit, setEdit] = useState(false);
  return html`<${Card} title="Talk to someone"><div class="stack">${who && html`<a class="btn main" href=${dial(who.phone)}><${Icon} name="phone" /><span>Call ${who.name}</span></a>`}
      <a class=${`btn ${who === null ? 'main' : ''}`} href=${dial(SAMARITANS)}><${Icon} name="phone" /><span>Call Samaritans, ${SAMARITANS}</span></a></div>
    <p class="muted">Samaritans is free, day and night. If you or someone else is in danger, call <a class="link inline" href="tel:999">999</a>.</p>
    ${who !== undefined && html`<${Button} onClick=${() => setEdit(true)}>${who ? `Change ${who.name}` : 'Add someone you trust'}</${Button}>`}${edit && html`<${TrustedSheet} who=${who} onClose=${() => setEdit(false)} />`}</${Card}>`;
}
function TrustedSheet({ who, onClose }) {
  const draft = useDraft('trusted', { name: who?.name ?? '', phone: who?.phone ?? '' }), f = draft.form, close = async () => { await draft.clear(); onClose(); };
  const save = useAction(async () => {
    const value = { name: f.name.trim(), phone: f.phone.trim() };
    if (!value.name) throw new UserError('Write their name.');
    if (!dial(value.phone)) throw new UserError('That phone number doesn’t look right.');
    await db.put('settings', { id: 'trusted', value }); await close();
  });
  const del = useAction(async () => { await db.delete('settings', 'trusted'); await close(); });
  if (!f) return null;
  return html`<${Sheet} title="Someone you trust" draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}>
    <${Field} label="Name" maxlength="100" value=${f.name} onInput=${e => draft.set({ name: e.target.value })} /><${Field} label="Phone number" type="tel" maxlength="30" value=${f.phone} onInput=${e => draft.set({ phone: e.target.value })} />
    <${ErrorNote} error=${save.error ?? del.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>${who && html`<${Button} kind="danger" busy=${del.busy} onClick=${del.run}>Remove</${Button}>`}<p class="muted">Saved on this phone and in your backups.</p></form></${Sheet}>`;
}

// The page opens without the passcode, but words already written here don't show until it's
// unlocked, apart from the action you've only just saved.
export function Struggling({ today }) {
  useStore(lock);
  const all = useStruggles(), [turn, setTurn] = useState(0), [mine, setMine] = useState(null), { go, error } = useWrites();
  const act = all?.filter(s => s.date === today && s.action && (!lock.locked || s.id === mine)).sort(latest)[0];
  return html`${act && html`<${Card} title="Your one action"><${Tick} label=${act.action} detail=${act.did ? 'Done. Well done for doing it.' : act.control ? `You control: ${act.control}` : undefined} on=${!!act.did} onChange=${on => go(db.update('struggles', act.id, s => s && { ...s, did: on }))} /><${ErrorNote} error=${error} /></${Card}>`}
    <${Calls} /><${Form} key=${turn} onSaved=${id => { setMine(id); setTurn(turn + 1); window.scrollTo(0, 0); }} />
    ${all?.length > 0 && html`<${Card} class="rows"><${LinkRow} to="mind/struggles" title="Earlier entries" detail="What you’ve written before" /></${Card}>`}`;
}
function Form({ onSaved }) {
  const draft = useDraft('struggle', EMPTY), f = draft.form, [hide, setHide] = useState(false);
  const save = useAction(async () => { const now = new Date(), id = uid(), r = tidy(f); await write(id, { ...r, did: false }, { date: lifeDay(now), at: now.toISOString() }); await draft.clear(); onSaved(id); });
  useEffect(() => setHide(lock.locked && draft.dirty), [lock.locked, !f]);
  if (!f) return null;
  if (hide && lock.locked) return html`<h2>You’d started writing</h2><${Locked} what="it" />`;
  return html`<form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}><${Card} title="Write it down">${draft.restored && html`<${Note}>Picked up where you left off.</${Note}>`}<${Questions} f=${f} set=${draft.set} />
    <${ErrorNote} error=${save.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}></${Card}></form>`;
}
const EMPTY = { feeling: '', happened: '', control: '', action: '' };
// Any one answer is enough: this isn't the moment to be told a box is empty.
const tidy = f => { const r = Object.fromEntries(Object.keys(EMPTY).map(k => [k, f[k].trim()])); if (!Object.values(r).some(Boolean)) throw new UserError('Write at least one of these. One word is fine.'); return r; };
const write = (id, r, { date, at }) => saveNoted('struggles', id, old => ({ ...old, ...r, date, at }), { id: `struggle|${id}`, date, section: 'I’m struggling', text: [r.feeling && `Feeling: ${r.feeling}`, r.happened && `What happened: ${r.happened}`, r.control && `I control: ${r.control}`, r.action && `One action: ${r.action}`].filter(Boolean).join('\n') });
const Questions = ({ f, set }) => html`<div class="stack"><${Field} label="What are you feeling?" maxlength="100" value=${f.feeling} onInput=${e => set({ feeling: e.target.value })} />
    <div class="chips" role="group" aria-label="Feelings">${FEELINGS.map(t => html`<button type="button" key=${t} aria-pressed=${t === f.feeling ? 'true' : 'false'} onClick=${() => set({ feeling: t === f.feeling ? '' : t })}>${t}</button>`)}</div></div>
  <${Area} label="What happened?" value=${f.happened} onValue=${v => set({ happened: v })} /><${Area} label="What do I control here?" value=${f.control} onValue=${v => set({ control: v })} /><${Area} label="One action" hint="Small enough to do in the next hour." value=${f.action} onValue=${v => set({ action: v })} />`;

export function Struggles({ today }) {
  const all = useStruggles(), [edit, setEdit] = useState(null), [many, setMany] = useState(30);
  if (!all) return null;
  const list = [...all].sort(latest);
  return html`${list.length ? html`<${Card} class="rows">${list.slice(0, many).map(s => html`<button type="button" class="row" key=${s.id} onClick=${() => setEdit(s)}><span class="row-text"><b>${s.feeling || s.happened || s.control || s.action}</b><small>${dayName(s.date, today)}, ${localTime(new Date(s.at))}${s.action ? `. ${s.action}` : ''}</small></span>${s.did && html`<span class="badge strong">Did it</span>`}<${Icon} name="chevron" /></button>`)}</${Card}>` : html`<p class="muted">Nothing written yet.</p>`}
    ${list.length > many && html`<${Button} onClick=${() => setMany(many + 30)}>Show more</${Button}>`}${edit && html`<${StruggleSheet} key=${edit.id} s=${edit} onClose=${() => setEdit(null)} />`}`;
}
function StruggleSheet({ s, onClose }) {
  const draft = useDraft(`struggle.${s.id}`, { feeling: s.feeling, happened: s.happened, control: s.control, action: s.action, did: !!s.did }), f = draft.form, close = async () => { await draft.clear(); onClose(); }, [sure, setSure] = useState(false);
  const save = useAction(async () => { await write(s.id, { ...tidy(f), did: f.did }, s); await close(); });
  const del = useAction(async () => { if (!sure) { setSure(true); return; } await deleteNoted('struggles', s.id, [`struggle|${s.id}`]); await close(); });
  if (!f) return null;
  return html`<${Sheet} title="Edit entry" draft=${draft} onClose=${onClose}><form class="stack" onSubmit=${e => { e.preventDefault(); save.run(); }}><${Questions} f=${f} set=${draft.set} />
    ${f.action.trim() && html`<${Tick} label="I did the action" on=${f.did} onChange=${v => draft.set({ did: v })} />`}<${ErrorNote} error=${save.error ?? del.error} /><${Button} type="submit" kind="main" busy=${save.busy}>Save</${Button}>
    <${Button} kind="danger" busy=${del.busy} onClick=${del.run}>${sure ? 'Tap again to delete' : 'Delete'}</${Button}></form></${Sheet}>`;
}
