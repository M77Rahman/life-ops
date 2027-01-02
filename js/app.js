import { render } from '../vendor/preact.js';
import { html, useState, useEffect, useLayoutEffect, useRef, useStore, useAction, Page, Card, Button, LinkRow, Field, ErrorNote, Icon } from './ui/kit.js';
import { PassField } from './ui/locked.js';
import { applyTheme } from './ui/theme.js';
import { SECTIONS, TABS } from './sections/list.js';
import { Settings } from './sections/settings.js';
import { Today } from './sections/today.js';
import { Plan } from './sections/plan.js';
import { Journal } from './sections/journal.js';
import { Deen } from './sections/deen.js';
import { Habits } from './sections/habits.js';
import { Routine } from './sections/routine.js';
import { Body } from './sections/body.js';
import { Mind, isPrivate as mindPrivate } from './sections/mind.js';
import { Money } from './sections/money.js';
import { Life } from './sections/life.js';
import { Review } from './sections/review.js';
import { Made } from './sections/backup.js';
import { db, openExisting } from './core/db.js';
import { DB_NAME } from './core/schema.js';
import { makeSafetyCopy } from './core/safety.js';
import { buildBackup } from './core/backup.js';
import { freeLines } from './sections/money-ui.js';
import { checkStorage } from './core/storage.js';
import { Lock, lock, onPhone } from './core/lock.js';
import { prayer } from './core/prayer.js';
import { updates } from './core/updates.js';
import { currentRoute } from './core/router.js';

function useRoute() {
  const [r, set] = useState(currentRoute());
  useLayoutEffect(() => { const f = () => set(currentRoute()); // at once, or a link followed straight away is missed
    addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return r;
}

function More() {
  return html`<${Page} title="More"><div class="grid">${SECTIONS.filter(s => !TABS.includes(s.id)).map(s => html`
    <a class="tile" href=${`#/${s.id}`}><${Icon} name=${s.id} /><span>${s.title}</span></a>`)}</div>
    <${Card} class="rows"><${LinkRow} to="settings" icon="settings" title="Settings" detail="Backup, setup file, passcode, appearance" /></${Card}></${Page}>`;
}

function View({ route: [id, page, sub] }) {
  if (id === 'today') return html`<${Today} page=${page} sub=${sub} key=${`${page}/${sub}`} />`;
  if (id === 'plan') return html`<${Plan} />`;
  if (id === 'journal') return html`<${Journal} page=${page} key=${page} />`;
  if (id === 'deen') return html`<${Deen} page=${page} sub=${sub} key=${page} />`;
  if (id === 'habits') return html`<${Habits} page=${page} sub=${sub} key=${`${page}/${sub}`} />`;
  if (id === 'routine') return html`<${Routine} page=${page} sub=${sub} key=${`${page}/${sub}`} />`;
  if (id === 'body') return html`<${Body} page=${page} sub=${sub} key=${`${page}/${sub}`} />`;
  if (id === 'mind') return html`<${Mind} page=${page} sub=${sub} key=${`${page}/${sub}`} />`;
  if (id === 'money') return html`<${Money} page=${page} sub=${sub} key=${`${page}/${sub}`} />`;
  if (id === 'life') return html`<${Life} page=${page} sub=${sub} key=${`${page}/${sub}`} />`;
  if (id === 'settings') return html`<${Settings} page=${page} key=${page} />`;
  if (id === 'review') return html`<${Review} page=${page} sub=${sub} key=${`${page}/${sub}`} />`;
  return html`<${More} />`;
}

function UpdateBar() {
  useStore(updates);
  const [wait, setWait] = useState(false);
  if (!updates.ready) return null;
  return html`<div class="update" role="status"><span>${wait ? 'Save or cancel what you’ve started first.' : 'Update ready'}</span>
    <${Button} kind="small main" onClick=${() => setWait(!updates.apply())}>Update</${Button}></div>`;
}

// Hides private sections in the app switcher. A form is drawn above the whole page, so this has to be above
// that: a popover opened last always is, and it doesn't take you out of the box you're typing in. It opens
// there and then, because the phone takes its picture straight after. An iPhone too old for popovers
// (before iOS 17) gets the plain cover, which a form would be drawn over.
function Cover({ on }) {
  const box = useRef(), want = useRef(); want.current = on;
  useEffect(() => {
    const f = () => { const c = box.current, show = document.visibilityState === 'hidden' && want.current && lock.isSet; if (show === (c.dataset.on === 'yes')) return; c.dataset.on = show ? 'yes' : ''; if (c.showPopover) { if (show) c.showPopover(); else c.hidePopover(); } };
    document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f);
  }, []);
  return html`<div class="cover" popover="manual" ref=${box}><${Icon} name="lock" /></div>`;
}

function App() {
  const route = useRoute(), id = route[0], tab = TABS.includes(id) ? id : 'more';
  const isPrivate = SECTIONS.find(s => s.id === id)?.locked || (id === 'settings' && route[1] === 'backup') || id === 'life' || (id === 'body' && route[1] === 'photos') || id === 'habits' || (id === 'today' && route[1] === 'habits') || (id === 'mind' && mindPrivate(route[1]));
  return html`<div class="strip"></div><${View} route=${route} key=${id} />
    <nav class="tabs" aria-label="Sections">${[...SECTIONS.filter(s => TABS.includes(s.id)), { id: 'more', title: 'More' }].map(s => html`
      <a href=${`#/${s.id}`} aria-current=${s.id === tab ? 'page' : undefined}><${Icon} name=${s.id} />${s.title}</a>`)}</nav>
    <${UpdateBar} /><${Cover} on=${isPrivate} />`;
}

// Shown when the database can't be opened. Nothing has been changed at this point.
// The backup holds everything, so with a passcode set it's asked for here too.
function Trouble({ error, retry }) {
  const [ask, setAsk] = useState(null), [text, setText] = useState(''), [made, setMade] = useState(null), forgot = ask === 'recovery';
  const rescue = useAction(async () => {
    const idb = await openExisting(DB_NAME);
    try {
      const own = new Lock(onPhone(idb)); await own.load();
      if (own.isSet) { if (!text) { setAsk(ask ?? 'passcode'); return; } try { await own.check(text, ask); } finally { setText(''); } }
      setMade(await buildBackup({ idb }));
    } finally { idb?.close(); }
  });
  const newer = error.code === 'newer-data', slow = error.code === 'slow';
  return html`<div class="strip"></div><main class="page"><h1>Your data is safe, but I can’t open it</h1>
    <${Card}><p>${newer ? 'It was saved by a newer version of this app. Connect to the internet, close the app fully and open it again.'
      : slow ? 'The phone’s storage isn’t responding. Close the app fully, then open it again. If that doesn’t help, restart the phone.'
      : 'I stopped before changing anything. Make a backup file, then try again. If the phone is low on space, free some first.'}</p>
      <p class="muted">Details: ${error.message || String(error)}</p>
      <${Button} kind=${ask ? '' : 'main'} onClick=${retry}>Try again</${Button}>
      ${made ? html`<${Made} made=${made} close=${() => setMade(null)} />` : html`<form class="stack" onSubmit=${e => { e.preventDefault(); rescue.run(); }}>${ask && html`<p class="muted">Enter your ${forgot ? 'recovery code' : 'passcode'} to make a backup. It holds everything in the app.</p>
        ${forgot ? html`<${Field} label="Recovery code" value=${text} onInput=${e => setText(e.target.value)} autocapitalize="characters" autocorrect="off" spellcheck=${false} />` : html`<${PassField} label="Passcode" value=${text} onValue=${setText} />`}`}
        <${ErrorNote} error=${rescue.error} /><${Button} type="submit" kind=${ask ? 'main' : ''} icon="save" busy=${rescue.busy}>Make a backup file</${Button}>
        ${ask && html`<${Button} onClick=${() => { setText(''); setAsk(forgot ? 'passcode' : 'recovery'); }}>${forgot ? 'Use my passcode' : 'I forgot my passcode'}</${Button}>`}</form>`}</${Card}></main>`;
}

async function start() {
  const root = document.getElementById('app');
  let upgrading = false; // a big update may take a while: don't give up on it
  db.onreplaced = () => { updates.setReady(); };
  try {
    const slow = new Promise((_, no) => setTimeout(no, 15000, Object.assign(new Error('Storage did not respond'), { code: 'slow' })));
    await Promise.race([db.open({ beforeUpgrade: idb => { upgrading = true; return makeSafetyCopy(idb, 'before an app update'); } }), slow.catch(e => upgrading ? new Promise(() => {}) : Promise.reject(e))]);
    await db.recover();
    applyTheme((await db.get('settings', 'theme'))?.value ?? 'dark');
    await lock.load();
    await prayer.start();
  } catch (error) {
    console.error(error);
    render(html`<${Trouble} error=${error} retry=${() => { render(null, root); start(); }} />`, root);
    return;
  }
  render(html`<${App} />`, root);
  checkStorage({ ask: true });
  freeLines().catch(console.error);
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') lock.onHide(); else { lock.onShow(); updates.check().catch(() => {}); }
});
updates.start().catch(e => console.warn('Offline mode is not available', e));
start();
