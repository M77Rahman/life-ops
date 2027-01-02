import { html, useState, useAction, useStore, useTyping, Card, Button, Field, ErrorNote, Note } from './kit.js';
import { lock } from '../core/lock.js';
import { UserError } from '../core/util.js';

const digits = e => e.target.value.replace(/\D/g, '').slice(0, 12);
export const PassField = ({ value, onValue, ...p }) => html`<${Field} type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="off" value=${value}
  onInput=${e => { e.target.value = digits(e); onValue(e.target.value); }} ...${p} />`;

// Shows its contents only when unlocked. With no passcode set, it says so.
export function Locked({ children, what, suggest = true }) {
  useStore(lock);
  if (lock.locked) return html`<${Unlock} what=${what} />`;
  return html`${suggest && !lock.isSet && html`<${Note} tone="warn" title="No passcode yet"
    actions=${html`<a class="btn small" href="#/settings/lock">Set a passcode</a>`}>Anyone holding your unlocked phone can open ${what}.</${Note}>`}${children}`;
}

// A private part of a page that's otherwise open: a button, then the passcode.
export function LockedPart({ text, what, children }) {
  useStore(lock);
  const [ask, setAsk] = useState(false);
  if (!lock.locked) return children;
  return ask ? html`<${Locked} what=${what} />` : html`<${Button} icon="lock" onClick=${() => setAsk(true)}>${text}</${Button}>`;
}

function Unlock({ what }) {
  const [pass, setPass] = useState(''), [forgot, setForgot] = useState(false);
  const go = useAction(async () => { try { await lock.unlock(pass); } finally { setPass(''); } });
  useTyping(pass);
  if (forgot) return html`<${Recover} cancel=${() => setForgot(false)} />`;
  return html`<form onSubmit=${e => { e.preventDefault(); if (pass) go.run(); }}><${Card} title="Locked">
    <p class="muted">Enter your passcode to open ${what}.</p>
    <${PassField} label="Passcode" value=${pass} onValue=${setPass} />
    <${ErrorNote} error=${go.error} />
    <${Button} type="submit" kind="main" busy=${go.busy}>Unlock</${Button}>
    <${Button} onClick=${() => setForgot(true)}>I forgot my passcode</${Button}>
  </${Card}></form>`;
}

function Recover({ cancel }) {
  const [code, setCode] = useState(''), [pass, setPass] = useState('');
  useTyping(code || pass);
  // The new recovery code has to outlive the unlock, so it lives on the lock itself.
  const go = useAction(async () => { const c = await lock.recover(code, pass); lock.newCode = c; location.hash = '#/settings/lock'; });
  return html`<form onSubmit=${e => { e.preventDefault(); go.run(); }}><${Card} title="Use your recovery code">
    <${Field} label="Recovery code" value=${code} onInput=${e => setCode(e.target.value)} autocapitalize="characters" autocorrect="off" spellcheck=${false} />
    <${PassField} label="New passcode" hint="4 to 12 digits" value=${pass} onValue=${setPass} />
    <${ErrorNote} error=${go.error} />
    <${Button} type="submit" kind="main" busy=${go.busy}>Set new passcode</${Button}>
    <${Button} onClick=${cancel}>Back</${Button}>
  </${Card}></form>`;
}

export function ShowCode({ code, done }) {
  const [saved, setSaved] = useState(false);
  useTyping(true);
  return html`<${Card} title="Save your recovery code">
    <p>This is the only way in if you forget your passcode. It’s shown once. Write it down or save it in your password manager.</p>
    <p class="code">${code}</p>
    <label class="row"><span class="row-text"><b>I’ve saved it</b></span><input type="checkbox" class="switch" checked=${saved} onChange=${e => setSaved(e.target.checked)} /></label>
    <${Button} kind="main" disabled=${!saved} onClick=${done}>Done</${Button}>
  </${Card}>`;
}

export function LockSettings() {
  useStore(lock);
  const [mode, setMode] = useState(''), [old, setOld] = useState(''), [a, setA] = useState(''), [b, setB] = useState('');
  useTyping(old || a || b);
  const clear = () => { setOld(''); setA(''); setB(''); setMode(''); };
  const save = useAction(async () => {
    lock.checkNew(a);
    if (a !== b) throw new UserError('The two passcodes don’t match.');
    if (lock.isSet) await lock.unlock(old);
    lock.newCode = await lock.set(a); clear(); lock.tell();
  });
  const off = useAction(async () => { await lock.turnOff(old); clear(); });
  if (lock.newCode) return html`<${ShowCode} code=${lock.newCode} done=${() => { lock.newCode = null; lock.tell(); }} />`;
  if (lock.locked) return html`<${Unlock} what="these settings" />`;

  if (!lock.isSet || mode === 'change') return html`<form onSubmit=${e => { e.preventDefault(); save.run(); }}><${Card} title=${lock.isSet ? 'Change passcode' : 'Set a passcode'}>
    <p class="muted">Locks Money, your plans’ costs, Journal, your Sunday review, backup and restore, the habits you’re breaking, your urge history, your progress photos, and in Mind your ratings, decisions, setbacks and earlier entries. The urge button and “I’m struggling” always open.</p>
    ${lock.isSet && html`<${PassField} label="Current passcode" value=${old} onValue=${setOld} />`}
    <${PassField} label="New passcode" hint="4 to 12 digits" value=${a} onValue=${setA} />
    <${PassField} label="New passcode again" value=${b} onValue=${setB} />
    <${ErrorNote} error=${save.error} />
    <${Button} type="submit" kind="main" busy=${save.busy}>Save passcode</${Button}>
    ${lock.isSet && html`<${Button} onClick=${clear}>Cancel</${Button}>`}
  </${Card}></form>`;

  if (mode === 'off') return html`<form onSubmit=${e => { e.preventDefault(); off.run(); }}><${Card} title="Turn off passcode">
    <${PassField} label="Current passcode" value=${old} onValue=${setOld} />
    <${ErrorNote} error=${off.error} />
    <${Button} type="submit" kind="danger" busy=${off.busy}>Turn off</${Button}>
    <${Button} onClick=${clear}>Cancel</${Button}>
  </${Card}></form>`;

  return html`<${Card} title="Lock again after">
      <${AutoLock} />
      <p class="muted">This counts time away from the app. Closing the app always locks it.</p>
    </${Card}>
    <${Button} icon="lock" onClick=${() => lock.lockNow()}>Lock now</${Button}>
    <${Button} onClick=${() => setMode('change')}>Change passcode</${Button}>
    <${Button} kind="danger" onClick=${() => setMode('off')}>Turn off passcode</${Button}>`;
}
function AutoLock() {
  return html`<div class="choice" role="radiogroup" aria-label="Lock again after">${[[0, 'At once'], [1, '1 min'], [5, '5 min'], [15, '15 min']].map(([v, t]) => html`
    <button type="button" role="radio" aria-checked=${lock.autoLockMinutes === v ? 'true' : 'false'} onClick=${() => lock.setAutoLock(v)}>${t}</button>`)}</div>`;
}
