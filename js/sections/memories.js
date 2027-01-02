import { html, useState, useEffect, useRef, useAction, useDraft, useTyping, Card, Button, Field, FilePick, Area, Select, Sheet, ErrorNote, Icon } from '../ui/kit.js';
import { Photo } from '../ui/photo.js';
import { db, req } from '../core/db.js';
import { saveSizes, dropPhotos } from '../core/photos.js';
import { isDay } from '../core/dates.js';
import { UserError, uid, plural } from '../core/util.js';
import { MAX_PHOTOS, photoIds, fullDay } from '../logic/life.js';
import { Remove } from './money-ui.js';

const clean = ids => dropPhotos(ids).catch(e => console.error(e));

export function Memories({ d, today }) {
  const [add, setAdd] = useState(false), [many, setMany] = useState(10), list = [...d.memories].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  return html`<${Button} kind="main" icon="camera" onClick=${() => setAdd(true)}>Add a memory</${Button}>
    ${!list.length && html`<p class="muted">Photos and a few lines, so the good days don’t blur together.</p>`}
    ${list.slice(0, many).map(m => html`<${MemoryCard} key=${m.id} m=${m} d=${d} today=${today} plan />`)}
    ${list.length > many && html`<${Button} onClick=${() => setMany(many + 10)}>Show more</${Button}>`}
    ${add && html`<${MemorySheet} plans=${d.plans} today=${today} onClose=${() => setAdd(false)} />`}`;
}

export function MemoryCard({ m, d, today, plan }) {
  const [edit, setEdit] = useState(false), [at, setAt] = useState(null), photos = m.photos ?? [], p = plan && d.plans.find(x => x.id === m.planId), alt = i => `Photo ${i + 1} of ${photos.length}, ${fullDay(m.date)}`;
  return html`<${Card}><div class="between"><h2>${fullDay(m.date)}</h2><button type="button" class="link" aria-label=${`Edit the memory from ${fullDay(m.date)}`} onClick=${() => setEdit(true)}>Edit</button></div>
    ${p && html`<a class="link left" href=${`#/life/plan/${p.id}`}>${p.title}</a>`}${m.text && html`<p class="pre">${m.text}</p>`}
    ${photos.length > 0 && html`<div class="shots">${photos.map((x, i) => html`<button type="button" class="thumb" key=${x.id} aria-label=${`Open ${alt(i)}`} onClick=${() => setAt(i)}><${Photo} id=${x.small} alt="" /></button>`)}</div>`}
    ${at !== null && photos[at] && html`<${Sheet} title=${`Photo ${at + 1} of ${photos.length}`} onClose=${() => setAt(null)}><div class="stack"><${Photo} key=${photos[at].id} id=${photos[at].id} alt=${alt(at)} />${photos.length > 1 && html`<div class="pair"><${Button} disabled=${at === 0} onClick=${() => setAt(at - 1)}>Back one</${Button}><${Button} disabled=${at === photos.length - 1} onClick=${() => setAt(at + 1)}>Next one</${Button}></div>`}</div></${Sheet}>`}
    ${edit && html`<${MemorySheet} m=${m} plans=${d.plans} today=${today} onClose=${() => setEdit(false)} />`}</${Card}>`;
}

// Photos are kept as soon as you pick them, so closing the app loses nothing. `had` is every photo this
// form has held: when it closes, any that the saved memory doesn't show are deleted.
export function MemorySheet({ m, planId = null, plans, today, onClose }) {
  const first = m ? { id: m.id, date: m.date, text: m.text, photos: m.photos ?? [], planId: m.planId ?? '', had: photoIds(m) } : { id: uid(), date: today, text: '', photos: [], planId: planId ?? '', had: [] };
  const draft = useDraft(m ? `memory.${m.id}` : `memory.new.${planId ?? ''}`, first), f = draft.form, [at, setAt] = useState(null), here = useRef(true);
  useEffect(() => () => { here.current = false; }, []);
  const add = useAction(async files => {
    const take = files.slice(0, Math.max(0, MAX_PHOTOS - f.photos.length)); let bad = 0;
    try {
      for (const [i, file] of take.entries()) {
        setAt(`${i + 1} of ${take.length}`);
        try {
          const p = await saveSizes(file), ids = [p.id, p.small];
          if (!here.current) { await clean(ids); return; } // closed while it was working
          draft.set(f => ({ photos: f.photos.some(x => x.id === p.id) ? f.photos : [...f.photos, p], had: [...new Set([...f.had, ...ids])] }));
        } catch (e) { if (!(e instanceof UserError)) throw e; bad++; }
      }
    } finally { if (here.current) setAt(null); }
    if (bad) throw new UserError(`${plural(bad, 'file')} couldn’t be read as a photo. ${take.length > bad ? 'The rest were added.' : 'Choose another one.'}`);
    if (files.length > take.length) throw new UserError(`One memory holds ${MAX_PHOTOS} photos, so ${plural(files.length - take.length, 'was', 'were')} left out.`);
  });
  useTyping(add.busy);
  const shut = async kept => { const ids = f.had.filter(id => !kept.includes(id)); onClose(); await clean(ids); };
  const save = useAction(async () => {
    if (!isDay(f.date) || f.date > today) throw new UserError('Choose today or an earlier day.');
    const text = f.text.trim(); if (!text && !f.photos.length) throw new UserError('Add a photo or write a few words.');
    const photos = await db.tx(['memories', 'photos'], 'readwrite', async t => {
      const keys = new Set(await req(t.objectStore('photos').getAllKeys())), photos = f.photos.filter(p => keys.has(p.id)); // one could be gone after a restore
      await db.change(t, 'memories', f.id, old => ({ ...old, date: f.date, text, photos, planId: f.planId || null })); return photos;
    });
    await draft.clear(); await shut(photoIds({ photos }));
  });
  if (!f) return null;
  const choices = plans.filter(p => p.status === 'done' || p.status === 'booked' || p.id === f.planId).sort((a, b) => (b.start ?? b.month ?? '').localeCompare(a.start ?? a.month ?? ''));
  return html`<${Sheet} title=${m ? 'Edit memory' : 'New memory'} draft=${draft} onClose=${() => shut(photoIds(m))}><form class="stack" novalidate onSubmit=${e => { e.preventDefault(); save.run(); }}>
    ${f.photos.length > 0 && html`<div class="shots">${f.photos.map((p, i) => html`<div class="thumb" key=${p.id}><${Photo} id=${p.small} alt=${`Photo ${i + 1}`} /><button type="button" class="drop" aria-label=${`Remove photo ${i + 1}`} onClick=${() => draft.set(f => ({ photos: f.photos.filter(x => x.id !== p.id) }))}><${Icon} name="cross" /></button></div>`)}</div>`}
    ${f.photos.length < MAX_PHOTOS && html`<${FilePick} accept="image/*" busy=${add.busy} onFiles=${add.run}>${at ? `Adding ${at}…` : f.photos.length ? 'Add more photos' : 'Add photos'}</${FilePick}>`}<${ErrorNote} error=${add.error} />
    <p class="muted small-text">They stay on this phone and in your backups. Where they were taken is removed.</p>
    <${Area} label="A few lines" rows=${3} maxlength="2000" value=${f.text} onValue=${v => draft.set({ text: v })} />
    <${Field} label="Day" type="date" max=${today} value=${f.date} onInput=${e => draft.set({ date: e.target.value })} />
    ${choices.length > 0 && html`<${Select} label="From a plan? (optional)" value=${f.planId} options=${[['', 'No'], ...choices.map(p => [p.id, p.title])]} onChange=${v => draft.set({ planId: v })} />`}
    <${ErrorNote} error=${save.error} /><${Button} type="submit" kind="main" busy=${save.busy || add.busy}>Save</${Button}>
    ${m && html`<${Remove} sure="Tap again to delete it and its photos" run=${async () => { await db.delete('memories', m.id); await draft.clear(); await shut([]); }}>Delete</${Remove}>`}</form></${Sheet}>`;
}
