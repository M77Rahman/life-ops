import { db } from './db.js';

// A new version downloads in the background and waits. The page reloads in one
// case only: you tapped Update and nothing on screen is half-typed.
const dirty = new Set();
export const typing = {
  set(id, on) { on ? dirty.add(id) : dirty.delete(id); },
  busy() {
    const el = document.activeElement;
    return dirty.size > 0 || (!!el?.matches?.('input:not([type=checkbox],[type=radio],[type=file]),textarea') && el.value !== '');
  },
};

export const updates = {
  ready: false, asked: false, reg: null, listeners: new Set(),
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
  setReady() { this.ready = true; for (const fn of [...this.listeners]) fn(); },

  async start() {
    const sw = navigator.serviceWorker;
    if (!sw) return;
    const hadController = !!sw.controller;
    sw.addEventListener('controllerchange', () => {
      if (this.asked) this.reload();
      else if (hadController) this.setReady(); // another window updated: offer it here, never force it
    });
    this.reg = await sw.register('sw.js', { updateViaCache: 'none' });
    const watch = w => {
      if (!w) return;
      const check = () => {
        if (w.state === 'installed' && this.reg.active) this.setReady();
        if (w.state === 'activated' && this.asked) this.reload();
      };
      check();
      w.addEventListener('statechange', check);
    };
    watch(this.reg.waiting); watch(this.reg.installing);
    this.reg.addEventListener('updatefound', () => watch(this.reg.installing));
  },

  lastCheck: Date.now(),
  async check(force = false) {
    if (!this.reg || (!force && Date.now() - this.lastCheck < 3600e3)) return;
    this.lastCheck = Date.now();
    await this.reg.update();
  },

  // false means something is half-typed, so nothing happened.
  apply() {
    if (typing.busy()) return false;
    this.asked = true;
    if (this.reg?.waiting) this.reg.waiting.postMessage('use-new-version');
    else this.reload();
    return true;
  },
  reload() {
    if (this.reloading) return;
    if (typing.busy()) { this.asked = false; return; }
    this.reloading = true;
    db.settled().then(() => location.reload()); // a tap made a moment ago is saved first
  },
};
