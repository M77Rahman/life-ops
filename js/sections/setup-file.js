import { html, useState, useAction, useTyping, Card, Button, FilePick, Choice, Note, ErrorNote } from '../ui/kit.js';
import { readSetupFile, planImport, applyImport } from '../core/setup.js';
import { isInstalled } from '../core/storage.js';
import { plural, sameValue } from '../core/util.js';

const ASK = {
  changed: ['Different from what’s on your phone', 'Keep mine', 'Use the file'],
  similar: ['You already have one with this name', 'Leave it out', 'Add it too'],
  deleted: ['You deleted this after an earlier import', 'Leave it out', 'Bring it back'],
};
const show = v => v === undefined ? 'nothing' : String(v);

export function SetupPage() {
  const [plan, setPlan] = useState(null), [chosen, setChosen] = useState(new Set()), [done, setDone] = useState(null);
  useTyping(plan);
  const read = useAction(async f => { setDone(null); setPlan(await planImport(await readSetupFile(f))); setChosen(new Set()); });
  const apply = useAction(async () => { setDone(await applyImport(plan, chosen)); setPlan(null); });

  if (!plan) return html`
    ${!isInstalled() && html`<${Note} tone="warn" title="Import inside the Home Screen app">Safari keeps its own separate data, so anything imported here won’t appear in the app on your Home Screen.</${Note}>`}
    ${done && html`<${Note} tone="good" title="Import finished">${[
      `${done.added} added`, done.replaced && `${done.replaced} replaced`, done.kept && `${done.kept} left as they were`, done.same && `${done.same} already matched`].filter(Boolean).join(', ')}.</${Note}>`}
    <${Card}>
      <p>Choose your private setup file. You’ll see everything in it before anything is saved, and it never overwrites your own entries without asking.</p>
      <${ErrorNote} error=${read.error} />
      <${FilePick} busy=${read.busy} onFile=${read.run}>${read.busy ? 'Checking the file…' : 'Choose setup file'}</${FilePick}>
    </${Card}>`;

  const of = s => plan.items.filter(i => i.status === s), fresh = of('new'), same = of('same');
  const ask = plan.items.filter(i => ASK[i.status]);
  const pick = (k, on) => setChosen(c => { const n = new Set(c); on ? n.add(k) : n.delete(k); return n; });
  const changes = fresh.length + chosen.size;
  return html`
    ${plan.warnings.length > 0 && html`<${Note} tone="warn" title="Some parts will be left out"><ul>${plan.warnings.map(w => html`<li>${w}</li>`)}</ul></${Note}>`}
    ${ask.length > 0 && html`<${Card} title="Your choice">${html`<div>${ask.map(i => html`<div class="choose">
      <b>${i.label}</b> <small>${i.group}</small><br /><small>${ASK[i.status][0]}</small>${i.status === 'changed' && differences(i)}
      <${Choice} label=${i.label} value=${chosen.has(i.key)} options=${[[false, ASK[i.status][1]], [true, ASK[i.status][2]]]} onChange=${v => pick(i.key, v)} />
    </div>`)}</div>`}</${Card}>`}
    ${fresh.length > 0 && html`<${Card} title=${`${fresh.length} to add`}><div>${fresh.map(i => html`<div class="row"><span class="row-text"><b>${i.label}</b><small>${[i.group, i.detail].filter(Boolean).join(' · ')}</small></span></div>`)}</div></${Card}>`}
    ${same.length > 0 && html`<p class="muted">${plural(same.length, 'entry', 'entries')} already on your phone.</p>`}
    <${ErrorNote} error=${apply.error} />
    <${Button} kind="main" busy=${apply.busy} disabled=${!changes} onClick=${apply.run}>${changes ? `Import ${plural(changes, 'entry', 'entries')}` : 'Nothing to import'}</${Button}>
    <${Button} onClick=${() => setPlan(null)}>${changes ? 'Cancel' : 'Done'}</${Button}>`;
}

function differences({ mine, record }) {
  const keys = Object.keys(record).filter(k => !sameValue(mine[k], record[k]));
  const name = k => k === 'value' ? '' : `${k.replace(/([A-Z])/g, ' $1').toLowerCase()}: `;
  return html`<ul>${keys.slice(0, 4).map(k => html`<li>${name(k)}${typeof record[k] === 'object' ? 'changed' : `yours is “${show(mine[k])}”, the file has “${show(record[k])}”`}</li>`)}
    ${keys.length > 4 && html`<li>and ${keys.length - 4} more</li>`}</ul>`;
}
