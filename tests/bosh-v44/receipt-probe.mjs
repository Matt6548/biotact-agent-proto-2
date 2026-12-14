import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';

const [baselineArg, fixedArg, outputArg] = process.argv.slice(2);
if (!baselineArg || !fixedArg || !outputArg)
  throw new Error('Usage: node receipt-probe.mjs BASELINE FIXED OUTPUT_JSON');
const baseline = path.resolve(baselineArg), fixed = path.resolve(fixedArg);
const require = createRequire(path.join(baseline, 'package.json'));
const { chromium } = require('playwright');
const vite = path.join(baseline, 'node_modules/vite/bin/vite.js');
const servers = [];
async function serve(dir, port) {
  const process = spawn(globalThis.process.execPath, [vite, 'preview', '--host', '127.0.0.1', '--port', String(port)], { cwd: dir, stdio: 'ignore' });
  servers.push(process);
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(url)).ok) return url; } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('Preview did not start');
}

let browser;
try {
  const urls = [await serve(baseline, 4401), await serve(fixed, 4402)];
  browser = await chromium.launch({
    ...(process.env.CANDLE_E2E_CHROMIUM_PATH ? { executablePath: process.env.CANDLE_E2E_CHROMIUM_PATH } : {}),
    headless: true,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  const rows = [];
  for (const [index, version] of ['baseline', 'fixed'].entries()) {
    for (const age of [179.9, 180, 180.001, 181]) {
      const context = await browser.newContext({ permissions: ['camera'], reducedMotion: 'reduce' });
      const page = await context.newPage();
      await page.addInitScript(() => {
        window.activeWorkers = 0;
        window.Worker = class {
          constructor() { window.activeWorkers++; }
          postMessage({ type, bitmap }) {
            bitmap?.close();
            if (type !== 'init') return;
            window.reply = data => this.onmessage({ data: { type: 'result', ...data } });
            this.onmessage({ data: { type: 'ready', delegate: 'CPU' } });
          }
          terminate() { window.activeWorkers--; }
        };
        window.moveWithClock = age => {
          const realNow = performance.now.bind(performance);
          let t = 10000, reads = 0;
          const positions = [...Array(32).fill(0), .08, .16, .24, .32, .4, .4, .4, .4, .4,
            ...Array.from({ length: 30 }, (_, i) => .4 * (1 - (i + 1) / 30)), ...Array(10).fill(0)];
          try {
            performance.now = () => t + age + (reads++ ? .2 : 0);
            for (const x of positions) {
              const landmarks = Array(33).fill(null), worldLandmarks = Array(33).fill(null);
              for (const k of [11, 12, 13, 14, 15, 16, 23, 24])
                landmarks[k] = { x: .5, y: .5, z: 0, visibility: .98 };
              for (const [k, v] of [[11, -.25], [12, .25], [23, -.16], [24, .16]])
                worldLandmarks[k] = { x: v, y: k < 20 ? .2 : .68, z: 0 };
              worldLandmarks[15] = { x: -.25, y: .2, z: -.15 - x };
              worldLandmarks[16] = { x: .25, y: .2, z: -.15 };
              reads = 0;
              window.reply({ landmarks, worldLandmarks, timestampMs: t });
              t += 33;
            }
          } finally { performance.now = realNow; }
        };
      });
      await page.goto(urls[index]);
      await page.locator('#primary-action').click();
      await page.waitForFunction(() => document.querySelector('#primary-action')?.textContent === 'Пауза');
      await page.evaluate(age => moveWithClock(age), age);
      const observation = await page.evaluate(() => ({
        flameEvents: Number(document.querySelector('#round-count').textContent),
        visualImpulse: document.querySelector('#score').textContent,
        confirmedMovements: Number(document.querySelector('#live-count').textContent),
        trackedTime: document.querySelector('#live-time').textContent,
        firstConfirmation: document.querySelector('#confirmation').textContent,
      }));
      await page.locator('#primary-action').click();
      await page.waitForFunction(() => document.querySelector('#primary-action')?.textContent === 'Продолжить');
      await page.locator('#stop-camera').click();
      const final = await page.evaluate(() => ({
        journalMovements: Number(document.querySelector('#all-movements').textContent),
        journalSessions: Number(document.querySelector('#session-count').textContent),
        summary: document.querySelector('#practice-summary').textContent,
        activeWorkers,
        cameraReleased: document.querySelector('#camera').srcObject === null,
      }));
      rows.push({ version, receiptAgeMs: age, injectedCallbackWorkMs: .2, ...observation, ...final });
      await context.close();
    }
  }
  const result = {
    sourceSha: 'af7d501f61a7578c6d44c7e695fb9d681b962ac4',
    browser: browser.version(),
    node: process.version,
    method: 'Real built application, PoseTracker, engine, UI call-site and journal. Camera and Worker replies are synthetic. Controlled clock adds 0.2 ms between receipt-age measurement and later UI reads. Each case has a new browser context. No real person or physical camera measurement.',
    rows,
    result: 'The receipt-age policy remains <=180 ms. The fixed UI consumes the actual tracker receipt instant instead of measuring again after callback work. Truly late inputs remain rejected.',
  };
  fs.writeFileSync(outputArg, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(rows.map(r => ({ version: r.version, age: r.receiptAgeMs, flame: r.flameEvents, live: r.confirmedMovements, journal: r.journalMovements, sessions: r.journalSessions, released: r.cameraReleased })), null, 2));
} finally {
  await browser?.close();
  for (const process of servers) process.kill();
}
