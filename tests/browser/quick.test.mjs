// Things that happen faster than the screen refreshes, fixed in 0.11.0. Both could also fail other tests now and then.
import { readFileSync } from 'node:fs';
import { both, plus } from './kit.mjs';

// Runs in the page before the app. Opened on Settings, it follows a link the moment the app first draws.
const EARLY = `new MutationObserver((_, o) => { if (document.querySelector('h1')) { o.disconnect(); if (location.hash === '#/settings') location.hash = '#/routine'; } }).observe(document, { childList: true, subtree: true });`;

await both('today', async ({ it, server }) => {
  server.overrides.set('js/early.js', EARLY);
  server.overrides.set('index.html', readFileSync(new URL('../../index.html', import.meta.url), 'utf8').replace('<script type="module"', '<script src="js/early.js"></script>\n$&'));

  await it('a link followed the moment the app opens is followed', async ({ d, open }) => {
    await open('settings'); await d.waitFor(() => document.querySelector('h1').innerText === 'Routine', null, 'the Routine page');
  });

  await it('taraweeh: quick taps on + and − all count', async ({ d, seed, go, one }, today) => {
    await seed({ seasons: [{ id: 'fake', kind: 'ramadan', start: plus(today, -3), end: plus(today, 25) }] }); await go('deen/ramadan', 'Ramadan');
    const at = n => one('ticks', `${today}|taraweeh`, r => r?.value === n); await d.tap('8 rak’ahs'); await d.see('1 night of taraweeh');
    await d.press('2 rak’ahs more', 3); await at(14); await d.waitFor(() => document.querySelector('.target').innerText.includes('14'), null, '14 on the screen');
    await d.press('2 rak’ahs less', 2); await at(10); await d.press('2 rak’ahs less', 9); await at(0);
  });
});
