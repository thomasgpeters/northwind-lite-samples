// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: MIT
// Runs UAT-BOARD-01, 02, 04 and 05 (docs/UAT.md) against the real container, with a named volume, and checks the
// results in a browser. UAT-BOARD-03 (a new version of the program) needs a rebuild: do it by hand.
//
//   docker build -t fleet-board-lite .
//   npm install playwright          (once, anywhere)
//   node tests/docker/uat.js
//
// It uses a container called `board` and a volume called `board-data` and DELETES both at the start and the end.
// Settings (environment): IMAGE (default fleet-board-lite), PORT (default 8095, the port on this computer),
// RUN_ARGS (default "-p <PORT>:8080"; on a host without Docker networking: "--network host -e PORT=<PORT>").
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const sh = (c) => execSync(c, { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const check = (n, ok, x = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${x ? '  ' + x : ''}`); if (!ok) process.exitCode = 1; };
const PORT = process.env.PORT || '8095', URL = `http://127.0.0.1:${PORT}/`;
const IMAGE = process.env.IMAGE || 'fleet-board-lite';
const RUN_ARGS = process.env.RUN_ARGS || `-p ${PORT}:8080`;
const run = (image = IMAGE) => sh(`docker run -d --name board ${RUN_ARGS} -v board-data:/data ${image}`);
const waitUp = async () => { for (let i = 0; i < 40; i++) { await sleep(500); try { if ((await fetch(URL)).ok) return; } catch {} } throw new Error('container did not answer'); };
const notice = async (p, re) => { const t0 = Date.now(); let t = ''; while (Date.now() - t0 < 6000) { t = await p.locator('.board-notice').first().innerText().catch(() => ''); if (re.test(t)) return t; await sleep(150); } return 'TIMEOUT: ' + t; };
const tab = async (p, n) => { await p.locator('.nav-tabs').getByText(n, { exact: true }).click(); await sleep(700); };   // the page refreshes the tab it opens
const rows = async (p) => (await p.locator('table:visible').first().locator('tr').count()) - 1;
const dataText = async (p) => { await tab(p, 'Data'); await p.getByText('Database file').waitFor(); return (await p.locator('.board-data').innerText()).replace(/\s+/g, ' '); };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1000, height: 700 } });
  try { sh('docker rm -f board'); } catch {} try { sh('docker volume rm board-data'); } catch {}
  console.log('--- UAT-BOARD-01 first start');
  run(); await waitUp();
  let p = await ctx.newPage(); await p.goto(URL); await p.waitForSelector('table');
  check('01 six sample trucks', await rows(p) === 6);
  let d = await dataText(p);
  check('01 /data/app.db, started 1 time, 6 trucks 5 drivers 6 loads', /\/data\/app\.db/.test(d) && /Started 1 time/.test(d) && /6 trucks, 5 drivers, 6 loads/.test(d), d.slice(0, 120));
  await sleep(11000);   // the container checks its health every 10 seconds
  check('01 the container reports healthy', sh("docker inspect -f '{{.State.Health.Status}}' board") === 'healthy', sh("docker inspect -f '{{.State.Health.Status}}' board"));
  console.log('--- UAT-BOARD-02 stop and start');
  await tab(p, 'Trucks'); await p.getByPlaceholder('Unit, e.g. T-201').fill('T-201'); await p.getByPlaceholder('Make and model').fill('Test Rig');
  await p.getByRole('button', { name: 'Add truck' }).click(); await notice(p, /Truck added/);
  await tab(p, 'Loads'); await p.getByText('L-2004').waitFor();
  const row = (t) => p.locator('table:visible').locator('tr', { hasText: t });
  await row('L-2004').locator('select').selectOption({ label: 'T-102' }); await notice(p, /Load updated/);
  await row('L-2004').getByRole('button', { name: 'Deliver' }).click(); await notice(p, /Load delivered/);
  await p.locator('select.board-theme').selectOption({ label: 'Dark' }); await sleep(400);
  await p.close(); sh('docker stop board'); sh('docker start board'); await waitUp();
  p = await ctx.newPage(); await p.goto(URL); await p.waitForSelector('table');
  check('02 after stop and start: T-201 is there (7 trucks)', await rows(p) === 7 && await p.getByText('T-201').count() > 0);
  check('02 the dark theme came back (cookie)', (await p.evaluate(() => document.documentElement.getAttribute('data-bs-theme'))) === 'dark');
  await tab(p, 'Loads'); await p.getByText('L-2004').waitFor();
  check('02 L-2004 still Delivered', /Delivered/.test(await row('L-2004').innerText()));
  d = await dataText(p);
  check('02 started 2 times, 7 trucks 5 drivers 6 loads', /Started 2 times/.test(d) && /7 trucks, 5 drivers, 6 loads/.test(d), d.slice(60, 170));
  console.log('--- UAT-BOARD-04 rules');
  await tab(p, 'Trucks');
  await p.getByPlaceholder('Unit, e.g. T-201').fill('T-201'); await p.getByPlaceholder('Make and model').fill('Again'); await p.getByRole('button', { name: 'Add truck' }).click();
  check('04 duplicate unit refused', /UNIQUE/.test(await notice(p, /UNIQUE/)));
  await tab(p, 'Loads'); await p.getByText('L-2005').waitFor();
  await row('L-2005').locator('select').selectOption({ label: 'T-105' });
  { const t = await notice(p, /out of service/); check('04 out-of-service truck takes no load', /out of service/.test(t), t); }
  await sleep(800);   // the page rebuilds its tables after a refused change
  await row('L-2005').locator('select').selectOption({ label: 'T-103' }); await notice(p, /Load updated/);
  for (let i = 0; i < 20 && !/Assigned/.test(await row('L-2005').innerText()); i++) await sleep(150);
  check('04 the load is assigned to T-103', /Assigned/.test(await row('L-2005').innerText()));
  await tab(p, 'Trucks'); await p.locator('table:visible').locator('tr', { hasText: 'T-103' }).locator('select').selectOption({ label: 'Out of service' });
  { const t = await notice(p, /load on it/); check('04 a truck with a load cannot go out of service', /load on it/.test(t), t); }
  await tab(p, 'Loads'); await p.getByText('L-2005').waitFor(); await row('L-2005').getByRole('button', { name: 'Deliver' }).click(); await notice(p, /Load delivered/);
  await tab(p, 'Trucks'); await p.locator('table:visible').locator('tr', { hasText: 'T-103' }).locator('select').selectOption({ label: 'Out of service' }); await notice(p, /Status changed/);
  check('04 after delivery the truck can go out of service', true);
  await p.close();
  console.log('--- UAT-BOARD-05 delete the container, keep the volume');
  sh('docker rm -f board');
  check('05 the container is gone and the volume is still listed', !sh('docker ps -a --format {{.Names}}').includes('board') && sh('docker volume ls -q').includes('board-data'));
  run(); await waitUp();
  p = await ctx.newPage(); await p.goto(URL); await p.waitForSelector('table');
  check('05 the data is back: 7 trucks', await rows(p) === 7);
  d = await dataText(p);
  check('05 started 3 times', /Started 3 times/.test(d), d.slice(60, 120));
  await p.close(); sh('docker rm -f board'); sh('docker volume rm board-data');
  run(); await waitUp();
  p = await ctx.newPage(); await p.goto(URL); await p.waitForSelector('table');
  d = await dataText(p);
  check('05 after deleting the volume: a fresh start (6 trucks, started 1 time)', /Started 1 time/.test(d) && /6 trucks/.test(d), d.slice(60, 150));
  await b.close(); sh('docker rm -f board');
})().catch((e) => { console.error(e.message); process.exitCode = 1; try { sh('docker logs board 2>&1 | tail -5'); } catch {} });
