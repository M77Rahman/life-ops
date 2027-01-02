// One small interface over two engines: Chromium (Playwright) and WebKit
// (WebKitGTK from Ubuntu: apt-get install webkit2gtk-driver xvfb).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const MINI = '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser';
export const ENGINES = ['chromium', 'webkit'];
export const missing = e => e === 'webkit' && !(existsSync(MINI) && existsSync('/usr/bin/WebKitWebDriver') && existsSync('/usr/bin/Xvfb'))
  ? 'WebKit is not installed: apt-get install webkit2gtk-driver xvfb' : false;
const freePort = () => new Promise(r => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); });

// Shared by both: everything is done through run(), so behaviour matches.
class Driver {
  async waitFor(fn, arg, what = fn.toString()) {
    const end = Date.now() + 15000;
    for (;;) {
      try { const v = await this.run(fn, arg); if (v) return v; } catch (e) { if (Date.now() > end) throw e; }
      if (Date.now() > end) throw new Error(`Timed out waiting for: ${what}\nPage says: ${await this.text().catch(() => '?')}`);
      await sleep(40);
    }
  }
  text() { return this.run(() => document.body.innerText); }
  see(t) { return this.waitFor(t => document.body.innerText.includes(t), t, `text "${t}"`); }
  gone(t) { return this.waitFor(t => !document.body.innerText.includes(t), t, `no text "${t}"`); }
  tap(t) {
    return this.waitFor(t => {
      const els = [...document.querySelectorAll('button,a,label')].filter(e => (e.innerText.trim() === t || e.querySelector('b')?.innerText === t) && !e.disabled);
      if (!els.length) return false;
      els.at(-1).click(); return true;
    }, t, `something to tap called "${t}"`);
  }
  // By its spoken name, for buttons that only show a symbol. times > 1 taps as fast as possible.
  press(name, times = 1) {
    return this.waitFor(([n, k]) => {
      const b = [...document.querySelectorAll('button')].filter(e => e.getAttribute('aria-label') === n && !e.disabled).at(-1);
      if (!b) return false;
      for (let i = 0; i < k; i++) b.click();
      return true;
    }, [name, times], `a button named "${name}"`);
  }
  type(label, value) {
    return this.waitFor(([l, v]) => {
      const lab = [...document.querySelectorAll('.field label')].find(e => e.innerText === l), i = lab && document.getElementById(lab.htmlFor);
      if (!i) return false;
      i.focus(); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); return true;
    }, [label, value], `a field called "${label}"`);
  }
  // Lets the last tap finish saving, as it would between a real tap and leaving.
  rest() { return this.run(async () => { const { db } = await import('/life-ops/js/core/db.js'); await db.settled(); }).catch(() => {}); }
  // bytes: array of numbers, or text
  choose(name, content) {
    return this.waitFor(([n, c]) => {
      const i = document.querySelector('input[type=file]:not(:disabled)');
      if (!i) return false;
      const dt = new DataTransfer(); dt.items.add(new File([typeof c === 'string' ? c : new Uint8Array(c)], n));
      i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true })); return true;
    }, [name, content], 'a file picker');
  }
}

class Chromium extends Driver {
  async start({ device = true, ...opts } = {}) {
    const { chromium } = createRequire(import.meta.url)('playwright');
    this.b = await chromium.launch();
    this.ctx = await this.b.newContext({ viewport: { width: 440, height: 956 }, timezoneId: 'Europe/London', locale: 'en-GB', isMobile: device, hasTouch: device, ...opts });
    this.p = await this.ctx.newPage();
    this.requests = []; this.errors = [];
    this.ctx.on('request', r => this.requests.push(r.url()));
    this.p.on('pageerror', e => this.errors.push(String(e)));
    this.p.on('console', m => { if (m.type() === 'error') this.errors.push(m.text()); });
    return this;
  }
  goto(u) { return this.p.goto(u); }
  reload() { return this.p.reload(); }
  run(fn, arg) { return this.p.evaluate(fn, arg); }
  async shot(path) { await this.p.screenshot({ path }); }
  async stop() { await this.b.close(); }
}

class WebKit extends Driver {
  async start() {
    const clean = { ...process.env, TZ: 'Europe/London', WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS: '1', LIBGL_ALWAYS_SOFTWARE: '1' };
    for (const k of Object.keys(clean)) if (/_proxy$/i.test(k)) delete clean[k];
    // With a desktop session to talk to, as on GitHub's machines, WebKit waits 25 seconds at each start for a
    // service that never answers.
    clean.DBUS_SESSION_BUS_ADDRESS = 'disabled:'; delete clean.XDG_RUNTIME_DIR;
    const port = await freePort();
    this.x = spawn('Xvfb', ['-displayfd', '3', '-screen', '0', '900x1100x24'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe'] });
    const display = await new Promise((ok, no) => { this.x.stdio[3].once('data', d => ok(String(d).trim())); this.x.once('exit', no); });
    this.d = spawn('WebKitWebDriver', [`--port=${port}`], { env: { ...clean, DISPLAY: `:${display}` }, stdio: 'ignore' });
    this.base = `http://127.0.0.1:${port}`;
    for (let i = 0; ; i++) { try { await fetch(`${this.base}/status`); break; } catch (e) { if (i > 100) throw e; await sleep(50); } }
    const s = await this.call('POST', '/session', { capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary: MINI, args: ['--automation'] } } } });
    this.s = `/session/${s.sessionId}`; this.version = s.capabilities.browserVersion;
    await this.call('POST', `${this.s}/window/rect`, { width: 440, height: 994 });
    return this;
  }
  async call(method, path, body) {
    const r = await fetch(this.base + path, { method, body: body && JSON.stringify(body) });
    const { value } = await r.json();
    if (value?.error) throw new Error(`${value.error}: ${value.message}`);
    return value;
  }
  goto(url) { return this.call('POST', `${this.s}/url`, { url }); }
  reload() { return this.call('POST', `${this.s}/refresh`, {}); }
  async run(fn, arg) {
    const r = await this.call('POST', `${this.s}/execute/async`, {
      script: `const done=arguments[1];Promise.resolve().then(()=>(${fn})(arguments[0])).then(v=>done({v:v===undefined?null:v}),e=>done({e:String(e&&e.stack||e)+' '+(e&&e.message)}))`, args: [arg ?? null],
    });
    if (r.e) throw new Error(r.e);
    return r.v;
  }
  async shot(path) { (await import('node:fs')).writeFileSync(path, Buffer.from(await this.call('GET', `${this.s}/screenshot`), 'base64')); }
  async stop() { await this.call('DELETE', this.s).catch(() => {}); this.d.kill(); this.x.kill(); }
}
export const launch = (engine, opts) => (engine === 'webkit' ? new WebKit() : new Chromium()).start(opts);
