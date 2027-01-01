// Draws the app icons. Run only when the design changes: node tools/make-icons.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#123428"/>
<g fill="none" stroke-linecap="round" stroke-width="34"><path d="M256 126a130 130 0 1 1-112.600 65" stroke="#84d6b2"/><path d="M204 262l38 38 72-80" stroke="#edf2ef" stroke-linejoin="round"/></g><circle cx="180" cy="150" r="21" fill="#ecc27a"/></svg>`;
const b = await chromium.launch();
for (const size of [180, 192, 512]) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg}`);
  await p.screenshot({ path: new URL(`../icons/icon-${size}.png`, import.meta.url).pathname });
}
await b.close();
