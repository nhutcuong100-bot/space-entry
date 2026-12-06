// Takes the entry's screenshots: serves game/ on :8080, opens each scene
// from shots.json in a headless browser at 1280x720, waits for the game to
// signal it has painted, and saves the frame. Run with:
//   node serve.ts & node take-shots.mjs
// Screenshots land in screenshots/ as JPEGs (quality 82 keeps each well
// under the 256 KiB cap).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/makefun/.shots/node_modules/playwright-core');

const shots = JSON.parse(readFileSync(new URL('./shots.json', import.meta.url), 'utf-8'));
const browser = await chromium.launch({
  executablePath: '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (err) => console.error('page error:', err.message));
page.on('console', (msg) => {
  if (msg.type() === 'error') console.error('console error:', msg.text());
});
for (const shot of shots) {
  await page.goto(`http://localhost:8080/${shot.query}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 120000 });
  const title = await page.title();
  if (title.startsWith('PAGEERROR')) console.error('page title reports:', title);
  await page.screenshot({ path: `screenshots/${shot.name}`, type: 'jpeg', quality: 82 });
  console.log(`saved screenshots/${shot.name}`);
}
await browser.close();
console.log('done');
