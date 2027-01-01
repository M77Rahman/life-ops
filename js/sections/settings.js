import { html, useState, useEffect, useAction, useLive, useTyping, Page, Card, Button, LinkRow, InfoRow, Field, Choice, Note, ErrorNote } from '../ui/kit.js';
import { Locked, LockSettings } from '../ui/locked.js';
import { BackupPage } from './backup.js';
import { SetupPage } from './setup-file.js';
import { db } from '../core/db.js';
import { SECTIONS as DATA } from '../core/schema.js';
import { checkStorage } from '../core/storage.js';
import { updates } from '../core/updates.js';
import { APP_VERSION } from '../core/version.js';
import { isDay, localDay } from '../core/dates.js';
import { UserError, fileSize, plural } from '../core/util.js';
import { applyTheme } from '../ui/theme.js';

const back = { to: 'settings', label: 'Settings' };

export function Settings({ page }) {
  if (page === 'about') return html`<${Page} title="About you" back=${back}><${AboutYou} /></${Page}>`;
  if (page === 'theme') return html`<${Page} title="Appearance" back=${back}><${Appearance} /></${Page}>`;
  if (page === 'lock') return html`<${Page} title="Passcode" back=${back}><${LockSettings} /></${Page}>`;
  if (page === 'backup') return html`<${Page} title="Backup and restore" back=${back}><${Locked} what="your backups" suggest=${false}><${BackupPage} /></${Locked}></${Page}>`;
  if (page === 'setup') return html`<${Page} title="Setup file" back=${back}><${SetupPage} /></${Page}>`;
  if (page === 'storage') return html`<${Page} title="Storage and updates" back=${back}><${Storage} /></${Page}>`;
  return html`<${Page} title="Settings" back=${{ to: 'more', label: 'More' }}>
    <${Card} class="rows">
      <${LinkRow} to="settings/backup" icon="save" title="Backup and restore" />
      <${LinkRow} to="settings/setup" icon="file" title="Setup file" detail="Import your private dates, targets, habits, templates and gym plan" />
      <${LinkRow} to="settings/lock" icon="lock" title="Passcode" detail="Locks Money, Journal and reflections" />
    </${Card}>
    <${Card} class="rows">
      <${LinkRow} to="settings/about" icon="person" title="About you" />
      <${LinkRow} to="settings/theme" icon="theme" title="Appearance" />
      <${LinkRow} to="settings/storage" icon="storage" title="Storage and updates" />
    </${Card}>
  </${Page}>`;
}

function AboutYou() {
  const saved = useLive(async () => ({
    dob: (await db.get('settings', 'profile.dateOfBirth'))?.value ?? '',
    height: String((await db.get('settings', 'profile.heightCm'))?.value ?? ''),
  }), ['settings']);
  const [dob, setDob] = useState(null), [height, setHeight] = useState(null), [ok, setOk] = useState(false);
  const d = dob ?? saved?.dob ?? '', h = height ?? saved?.height ?? '';
  const changed = !!saved && (d !== saved.dob || h !== saved.height);
  useTyping(changed);
  const save = useAction(async () => {
    const cm = Number(h);
    if (d && (!isDay(d) || d > localDay())) throw new UserError('Choose a real date of birth in the past.');
    if (h && !(cm >= 100 && cm <= 250)) throw new UserError('Height should be between 100 and 250 cm.');
    for (const [id, value] of [['profile.dateOfBirth', d], ['profile.heightCm', h && cm]]) {
      if (value) await db.put('settings', { id, value }); else await db.delete('settings', id);
    }
    setDob(null); setHeight(null); setOk(true);
  });
  return html`<form onSubmit=${e => { e.preventDefault(); save.run(); }}><${Card}>
    <p class="muted">Used for your calorie targets in Body. It stays on this phone.</p>
    <${Field} label="Date of birth" type="date" value=${d} onInput=${e => { setDob(e.target.value); setOk(false); }} />
    <${Field} label="Height (cm)" inputmode="decimal" value=${h} onInput=${e => { setHeight(e.target.value); setOk(false); }} />
    <${ErrorNote} error=${save.error} />
    <${Button} type="submit" kind="main" busy=${save.busy} disabled=${!changed}>${ok && !changed ? 'Saved' : 'Save'}</${Button}>
  </${Card}></form>`;
}

function Appearance() {
  const theme = useLive(async () => (await db.get('settings', 'theme'))?.value ?? 'dark', ['settings']);
  return html`<${Card}><${Choice} label="Appearance" value=${theme} options=${[['dark', 'Dark'], ['light', 'Light'], ['auto', 'Match iPhone']]}
    onChange=${async v => { applyTheme(v); await db.put('settings', { id: 'theme', value: v }); }} /></${Card}>`;
}

function Storage() {
  const [s, setS] = useState(null), [offline, setOffline] = useState(null), [checked, setChecked] = useState('');
  useEffect(() => { checkStorage().then(setS); offlineReady().then(setOffline); }, []);
  const counts = useLive(async () => Promise.all(Object.entries(DATA).map(async ([name, stores]) =>
    [name, (await Promise.all(stores.map(x => db.count(x)))).reduce((a, b) => a + b, 0)])), null);
  const ask = useAction(async () => setS(await checkStorage({ ask: true })));
  const look = useAction(async () => {
    setChecked('');
    try { await updates.check(true); } catch { throw new UserError('I couldn’t check for updates. You may be offline.'); }
    setChecked(updates.ready || updates.reg?.installing ? 'An update is downloading. You’ll see a message when it’s ready.' : 'You have the latest version.');
  });
  return html`
    <${Card} class="rows">
      <${InfoRow} title="Protected storage" value=${!s ? '…' : s.granted ? 'Granted' : s.supported ? 'Not granted' : 'Not supported'} tone=${s && (s.granted ? 'good' : 'warn')} />
      <${InfoRow} title="Space used" value=${s?.usage == null ? '…' : fileSize(s.usage)} />
      <${InfoRow} title="Works offline" value=${offline == null ? '…' : offline ? 'Ready' : 'Not yet'} tone=${offline ? 'good' : 'warn'} />
      <${InfoRow} title="App version" value=${APP_VERSION} />
    </${Card}>
    ${s && !s.granted && html`<${Note} tone="warn" title="Your data isn’t protected yet" actions=${s.supported && html`<${Button} kind="small" busy=${ask.busy} onClick=${ask.run}>Ask again</${Button}>`}>
      ${s.supported ? 'The phone could clear this app’s data if it runs very low on space. Use the app from your Home Screen, then ask again.' : 'This browser can’t promise to keep the data.'} Regular backups keep you safe either way.</${Note}>`}
    <${ErrorNote} error=${look.error} />
    ${checked && html`<${Note}>${checked}</${Note}>`}
    <${Button} busy=${look.busy} onClick=${look.run}>Check for updates</${Button}>
    <${Card} title="What’s saved">${counts && html`<div>${counts.map(([n, c]) => html`<${InfoRow} title=${n} value=${plural(c, 'entry', 'entries')} />`)}</div>`}</${Card}>`;
}

async function offlineReady() {
  try { return !!(await navigator.serviceWorker?.getRegistration())?.active; } catch { return false; }
}
