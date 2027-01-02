import { db, req } from './db.js';
import { UserError } from './util.js';

// A screen lock, not encryption: it keeps someone holding the unlocked phone out of Money, Journal,
// reflections, bad habits and progress photos. Kept in `meta`, so backups never contain it.
const ROUNDS = 210_000;
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
const b64 = b => btoa(String.fromCharCode(...b));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function hash(secret, salt) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveBits']);
  return b64(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, k, 256)));
}
async function sealed(secret) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: b64(salt), hash: await hash(secret, salt) };
}
const matches = async (secret, s) => await hash(secret, unb64(s.salt)) === s.hash;
const tidyCode = c => c.toUpperCase().replace(/[^A-Z0-9]/g, '');

export function newRecoveryCode() {
  let out = '';
  while (out.length < 16) for (const b of crypto.getRandomValues(new Uint8Array(32))) {
    if (b < 240 && out.length < 16) out += ALPHABET[b % 30]; // 240 = 8 x 30, so every letter is equally likely
  }
  return out.match(/.{4}/g).join('-');
}

// 5 free tries, then a wait that doubles from 30 seconds up to an hour.
export const waitAfter = fails => fails < 5 ? 0 : Math.min(3600, 30 * 2 ** (fails - 5)) * 1000;

const inApp = { get: () => db.get('meta', 'lock'), put: r => db.put('meta', r) };
// The same record when the app can't open its data: read straight from the phone. The tries are still
// counted there, or in memory if the phone is too full to write.
export const onPhone = idb => ({
  get: () => idb?.objectStoreNames.contains('meta') ? req(idb.transaction('meta').objectStore('meta').get('lock')) : null,
  put: r => new Promise(ok => { try { const t = idb.transaction('meta', 'readwrite'); t.oncomplete = t.onabort = ok; t.objectStore('meta').put(r); } catch { ok(); } }),
});
export class Lock {
  record = null; open = false; hiddenAt = null; listeners = new Set();
  constructor(store = inApp) { this.store = store; }

  async load() { this.record = await this.store.get() ?? null; this.tell(); }
  get isSet() { return !!this.record; }
  get locked() { return this.isSet && !this.open; }
  get autoLockMinutes() { return this.record?.autoLockMinutes ?? 1; }
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  tell() { for (const fn of [...this.listeners]) fn(); }
  async save(r) { await this.store.put({ ...r, id: 'lock' }); this.record = r; this.tell(); }

  checkNew(passcode) {
    if (!/^\d{4,12}$/.test(passcode)) throw new UserError('Use 4 to 12 digits.');
  }

  // Returns the recovery code, which is shown once and never stored.
  async set(passcode) {
    if (this.locked) throw new UserError('Unlock first.');
    this.checkNew(passcode);
    const code = newRecoveryCode();
    await this.save({
      passcode: await sealed(passcode), recovery: await sealed(tidyCode(code)),
      autoLockMinutes: this.autoLockMinutes, fails: 0, waitUntil: 0,
    });
    this.open = true; this.tell();
    return code;
  }

  // The try is counted before it is checked, so closing the app can't dodge the wait.
  async attempt(secret, which, now = Date.now()) {
    const wait = this.record.waitUntil - now;
    if (wait > 0) throw new UserError(`Too many tries. Wait ${wait > 60000 ? `${Math.ceil(wait / 60000)} minutes` : `${Math.ceil(wait / 1000)} seconds`}.`);
    const fails = this.record.fails + 1;
    await this.save({ ...this.record, fails, waitUntil: now + waitAfter(fails) });
    if (!await matches(secret, this.record[which])) {
      throw new UserError(which === 'passcode' ? 'Wrong passcode.' : 'That recovery code isn’t right.');
    }
    await this.save({ ...this.record, fails: 0, waitUntil: 0 });
  }

  // Only checks it's you, with the same limit on tries. Nothing is unlocked.
  check(text, which) { return this.attempt(which === 'recovery' ? tidyCode(text) : text, which); }
  async unlock(passcode, now) { await this.attempt(passcode, 'passcode', now); this.open = true; this.tell(); }
  async recover(code, newPasscode, now) {
    this.checkNew(newPasscode);
    await this.attempt(tidyCode(code), 'recovery', now);
    this.open = true;
    return this.set(newPasscode);
  }
  async turnOff(passcode) {
    await this.attempt(passcode, 'passcode');
    await db.delete('meta', 'lock');
    this.record = null; this.open = false; this.tell();
  }
  async setAutoLock(minutes) { await this.save({ ...this.record, autoLockMinutes: minutes }); }
  lockNow() { this.open = false; this.tell(); }

  // Locks again once the app has been away long enough. Closing it always locks.
  onHide(now = Date.now()) { this.hiddenAt = now; }
  onShow(now = Date.now()) {
    if (this.isSet && this.open && this.hiddenAt !== null && now - this.hiddenAt >= this.autoLockMinutes * 60000) this.lockNow();
    this.hiddenAt = null;
  }
}
export const lock = new Lock();
