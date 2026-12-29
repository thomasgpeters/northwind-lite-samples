// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: MIT
// A browser test of the whole board: it starts the program on a new data folder, uses the page, stops the
// program, starts it again and checks that everything is still there.
//
//   npm install playwright         (once, anywhere; the board itself needs no Node)
//   WT_PREFIX=/usr/local node tests/e2e/persistence.js [screenshot-folder]
//
// It needs a build in build/ (cmake --build build). It uses port 8090 and a temporary data folder.
const { chromium } = require('playwright');
const { spawn, execSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'fleet-board-'));
const SHOTS = process.argv[2];
const PORT = '8090';
const URL = `http://127.0.0.1:${PORT}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); if (!ok) process.exitCode = 1; };

let server = null;
const start = async () => {
  server = spawn(path.join(ROOT, 'run.sh'), [], { env: { ...process.env, DATA_DIR: DATA, PORT }, stdio: 'ignore', detached: true });
  for (let i = 0; i < 40; i++) { await sleep(250); try { const r = await fetch(URL); if (r.ok) return; } catch {} }
  throw new Error('the board did not start');
};
const stop = async () => { try { process.kill(-server.pid); } catch {} server = null; await sleep(1000); };

// the text of the notice, once it matches (the page answers a moment after a click)
const notice = async (page, re) => {
  const t0 = Date.now(); let txt = '';
  while (Date.now() - t0 < 6000) { txt = await page.locator('.board-notice').first().innerText().catch(() => ''); if (re.test(txt)) return txt; await sleep(150); }
  return 'TIMEOUT: ' + txt;
};
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name) }); };

(async () => {
  await start();
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const tab = (p, name) => p.locator('.nav-tabs').getByText(name, { exact: true }).click();
  const rowCount = async (p) => (await p.locator('table').first().locator('tr').count()) - 1;
  const rowOf = (p, text) => p.locator('tr', { hasText: text });

  await page.goto(URL); await page.waitForSelector('table');
  check('Trucks: the six sample trucks are listed', await rowCount(page) === 6);

  await page.getByPlaceholder('Unit, e.g. T-201').fill('T-201');
  await page.getByPlaceholder('Make and model').fill('Test Rig');
  await page.getByRole('button', { name: 'Add truck' }).click();
  await notice(page, /Truck added/);
  check('a truck can be added', await rowCount(page) === 7);
  await page.getByPlaceholder('Unit, e.g. T-201').fill('T-201');
  await page.getByPlaceholder('Make and model').fill('Again');
  await page.getByRole('button', { name: 'Add truck' }).click();
  const dup = await notice(page, /UNIQUE/);
  check('the same unit twice is refused, in the database\'s own words', /UNIQUE/.test(dup), dup);

  await tab(page, 'Loads'); await page.getByText('L-2004').waitFor();
  await rowOf(page, 'L-2004').locator('select').selectOption({ label: 'T-105' });
  const oos = await notice(page, /out of service/);
  check('rule: a truck out of service takes no load', /out of service/.test(oos), oos);
  await rowOf(page, 'L-2004').locator('select').selectOption({ label: 'T-102' });
  await notice(page, /Load updated/);
  check('a load given an available truck is assigned', /Assigned/.test(await rowOf(page, 'L-2004').innerText()));
  await rowOf(page, 'L-2004').getByRole('button', { name: 'Deliver' }).click();
  await notice(page, /Load delivered/);
  check('a load can be delivered', /Delivered/.test(await rowOf(page, 'L-2004').innerText()));

  await tab(page, 'Data'); await page.getByText('Database file').waitFor();
  let data = await page.locator('.board-data').innerText();
  check('Data: started 1 time, in a file called app.db', /Started\s+1 time/.test(data) && /app\.db/.test(data));
  await sleep(600); await shot(page, 'data-before.png');

  await page.locator('select.board-theme').selectOption({ label: 'Dark' }); await sleep(500);
  check('the Dark theme sets Bootstrap dark mode', (await page.evaluate(() => document.documentElement.getAttribute('data-bs-theme'))) === 'dark');
  await tab(page, 'Trucks'); await sleep(600); await shot(page, 'trucks-dark.png');

  // the restart
  await page.close();
  await stop(); await start();
  const p2 = await ctx.newPage();
  await p2.goto(URL); await p2.waitForSelector('table');
  check('after a restart: the 7 trucks are still there', await rowCount(p2) === 7);
  check('after a restart: the theme is back (kept in a cookie)', (await p2.evaluate(() => document.documentElement.getAttribute('data-bs-theme'))) === 'dark');
  await tab(p2, 'Loads'); await p2.getByText('L-2004').waitFor();
  check('after a restart: the delivered load is still delivered', /Delivered/.test(await rowOf(p2, 'L-2004').innerText()));
  await tab(p2, 'Data'); await p2.getByText('Database file').waitFor();
  data = await p2.locator('.board-data').innerText();
  check('after a restart: started 2 times', /Started\s+2 times/.test(data), data.replace(/\s+/g, ' ').slice(0, 110));
  check('after a restart: the sample data was not loaded again (7 trucks, 6 loads)', /7 trucks, 5 drivers, 6 loads/.test(data));
  await sleep(600); await shot(p2, 'data-after.png');
  check('no page errors', errors.length === 0, errors.join(' ; '));

  await browser.close(); await stop();
  fs.rmSync(DATA, { recursive: true, force: true });
})().catch(async (e) => { console.error(e); process.exitCode = 1; await stop(); });
