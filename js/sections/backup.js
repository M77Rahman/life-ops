import { html, useState, useAction, useLive, useTyping, Card, Button, InfoRow, Switch, Field, FilePick, Note, ErrorNote } from '../ui/kit.js';
import { db, dumpIdb } from '../core/db.js';
import { buildBackup, readBackup, restoreBackup } from '../core/backup.js';
import { listSafetyCopies, readSafetyCopy } from '../core/safety.js';
import { formatMoment } from '../core/dates.js';
import { UserError, fileSize, plural } from '../core/util.js';
import { lock } from '../core/lock.js';
import { applyTheme } from '../ui/theme.js';

const records = b => Object.values(b.stores).reduce((n, r) => n + r.length, 0);
const contents = (r, p) => `${plural(r, 'entry', 'entries')}, ${plural(p, 'photo')}`;

// 'shared' once the share sheet finished, 'closed' if you closed it, or 'downloaded'
// when there's no share sheet. A download gives no proof the file arrived.
export async function saveFile(blob, filename) {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'closed'; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return 'downloaded';
}

// A backup that's been made: saving it, and checking it's really there. An update waits until it's saved.
export function Made({ made, saved, close }) {
  const [done, setDone] = useState(false), [ask, setAsk] = useState(false);
  useTyping(!done);
  const record = async () => { await saved?.(); setAsk(false); setDone(true); };
  const save = useAction(async () => {
    const how = await saveFile(made.blob, made.filename);
    if (how === 'shared') await record();
    setAsk(how === 'downloaded');
  });
  const confirm = useAction(record);
  return html`<${Note} tone="good" title=${done ? 'Backup saved' : 'Backup ready'}>${contents(made.records, made.photos)}, ${fileSize(made.blob.size)}<br /><small>${made.filename}</small></${Note}>
    <${ErrorNote} error=${save.error ?? confirm.error} />
    ${ask && html`<${Note} tone="warn" title="Is the file there?" actions=${html`
      <${Button} kind="small main" busy=${confirm.busy} onClick=${confirm.run}>Yes, it’s there</${Button}>
      <${Button} kind="small" onClick=${() => setAsk(false)}>No</${Button}>`}>Open the Files app and look in Downloads for the name above. It only counts as a backup once you’ve seen it.</${Note}>`}
    <${Button} kind=${done || ask ? '' : 'main'} icon="save" busy=${save.busy} onClick=${save.run}>${done ? 'Save another copy' : ask ? 'Try saving again' : 'Save to Files'}</${Button}>
    <${Button} onClick=${close}>${done ? 'Done' : 'Cancel'}</${Button}>`;
}

export const BackupPage = () => html`<${Make} /><${Restore} /><${Copies} />`;

function Make() {
  const last = useLive(async () => (await db.get('meta', 'lastBackup'))?.at ?? null, ['meta']);
  const [secure, setSecure] = useState(true), [a, setA] = useState(''), [b, setB] = useState(''), [made, setMade] = useState(null);
  useTyping(a || b);
  const make = useAction(async () => {
    if (secure && a.length < 8) throw new UserError('Use at least 8 characters.');
    if (secure && a !== b) throw new UserError('The two passwords don’t match.');
    setMade(await buildBackup({ password: secure ? a : '' }));
    setA(''); setB('');
  });
  return html`<form onSubmit=${e => { e.preventDefault(); make.run(); }}><${Card} title="Back up">
    <${InfoRow} title="Last backup" value=${last === undefined ? '…' : last ? formatMoment(last) : 'Never'} tone=${last === null ? 'warn' : ''} />
    ${made ? html`<${Made} made=${made} saved=${() => db.put('meta', { id: 'lastBackup', at: new Date().toISOString() })} close=${() => setMade(null)} />`
    : html`
      <${Switch} label="Protect with a password" on=${secure} onChange=${setSecure} />
      ${secure ? html`
        <${Field} label="Backup password" type="password" value=${a} onInput=${e => setA(e.target.value)} hint="Save it in your password manager. Without it, this backup can’t be opened by anyone." />
        <${Field} label="Password again" type="password" value=${b} onInput=${e => setB(e.target.value)} />`
      : html`<p class="muted">Anyone who gets this file can read everything in it, including Money and Journal.</p>`}
      <${ErrorNote} error=${make.error} />
      <${Button} type="submit" kind="main" busy=${make.busy}>${make.busy ? 'Making backup…' : 'Make backup'}</${Button}>`}
  </${Card}></form>`;
}

function Restore() {
  const [file, setFile] = useState(null), [pass, setPass] = useState(''), [ready, setReady] = useState(null), [done, setDone] = useState(false);
  useTyping(file && !ready);
  const reset = () => { setFile(null); setPass(''); setReady(null); };
  const read = useAction(async (f, password) => {
    setDone(false);
    const b = await readBackup(f, { password });
    if (b.needsPassword) { setFile(f); return; }
    setReady(b); setPass(''); setFile(null);
  });
  return html`<${Card} title="Restore from a file">
    ${done && html`<${Note} tone="good" title="Restored">${done}</${Note}>`}
    ${ready ? html`<${Confirm} backup=${ready} cancel=${reset} done=${m => { reset(); setDone(m); }} />`
    : file ? html`<form onSubmit=${e => { e.preventDefault(); read.run(file, pass); }} class="stack">
        <${Field} label="Backup password" type="password" value=${pass} onInput=${e => setPass(e.target.value)} />
        <${ErrorNote} error=${read.error} />
        <${Button} type="submit" kind="main" busy=${read.busy} disabled=${!pass}>Open backup</${Button}>
        <${Button} onClick=${() => { read.clear(); reset(); }}>Cancel</${Button}></form>`
    : html`<p class="muted">You’ll see what’s in the file before anything changes.</p>
      <${ErrorNote} error=${read.error} />
      <${FilePick} busy=${read.busy} onFile=${f => read.run(f, '')}>${read.busy ? 'Checking the file…' : 'Choose backup file'}</${FilePick}>`}
  </${Card}>`;
}

function Confirm({ backup, cancel, done }) {
  const now = useLive(async () => { const d = await dumpIdb(await db.ready()); return { r: records(d), p: d.photos.length }; }, null);
  const go = useAction(async () => {
    await restoreBackup(backup);
    applyTheme((await db.get('settings', 'theme'))?.value ?? 'dark');
    done(`${contents(records(backup), backup.photos.length)} from ${formatMoment(backup.createdAt)}. What was here before is in Safety copies.${lock.isSet ? '' : ' Backups don’t include your passcode, so set one in Settings.'}`);
  });
  return html`<div>
    <${InfoRow} title="Backup from" value=${formatMoment(backup.createdAt)} />
    <${InfoRow} title="In the backup" value=${contents(records(backup), backup.photos.length)} />
    <${InfoRow} title="On this phone now" value=${now ? contents(now.r, now.p) : '…'} /></div>
    <p>This replaces everything on this phone. A safety copy of what’s here now is saved first.</p>
    <${ErrorNote} error=${go.error} />
    <${Button} kind="main" busy=${go.busy} onClick=${go.run}>${go.busy ? 'Restoring…' : 'Replace everything'}</${Button}>
    <${Button} disabled=${go.busy} onClick=${cancel}>Cancel</${Button}>`;
}

function Copies() {
  const copies = useLive(() => listSafetyCopies(), null);
  const [pick, setPick] = useState(null), [msg, setMsg] = useState('');
  const open = useAction(async id => {
    setMsg('');
    const c = await readSafetyCopy(id);
    if (!c) throw new UserError('That copy has been replaced by a newer one.');
    setPick(c);
  });
  return html`<${Card} title="Safety copies">
    <p class="muted">Saved on this phone before each restore and before updates that change how data is stored. The last three are kept. Deleting the app deletes them too.</p>
    ${msg && html`<${Note} tone="good" title="Restored">${msg}</${Note}>`}
    <${ErrorNote} error=${open.error} />
    ${pick ? html`<${Confirm} backup=${pick} cancel=${() => setPick(null)} done=${m => { setPick(null); setMsg(m); }} />`
    : copies?.length ? html`<div>${copies.map(c => html`<div class="row"><span class="row-text"><b>${formatMoment(c.createdAt)}</b><small>Made ${c.reason}. ${contents(c.records, c.photoCount)}</small></span>
        <${Button} kind="small" busy=${open.busy} onClick=${() => open.run(c.id)}>Restore</${Button}></div>`)}</div>`
    : copies && html`<p>None yet.</p>`}
  </${Card}>`;
}
