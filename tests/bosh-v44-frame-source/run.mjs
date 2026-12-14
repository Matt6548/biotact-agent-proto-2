import { chromium } from 'playwright';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { frameIdentityVerdict } from './verdict.mjs';

const browser = await chromium.launch({ executablePath: process.env.CANDLE_E2E_CHROMIUM_PATH || undefined,
  args: ['--no-sandbox'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const response = await page.goto((process.env.FRAME_LAB_URL || 'http://127.0.0.1:4444') + '/tests/bosh-v44-frame-source/harness.html');
  if (response.status() !== 200) throw new Error('Lab page did not load');
  await page.waitForFunction(() => window.frameSourceLab);
  const durationMs = Number(process.env.FRAME_LAB_DURATION_MS || 15000);
  const loadMs = Number(process.env.FRAME_LAB_LOAD_MS || 8);
  const order = (process.env.FRAME_LAB_ORDER || 'verified-callback,verified-wake').split(',');
  const rows = [];
  for (const mode of order) {
    const row = await page.evaluate(({ mode, durationMs, loadMs }) => window.frameSourceLab.run(mode, durationMs, loadMs), { mode, durationMs, loadMs });
    rows.push(row);
    console.log('FRAME_IDENTITY_LAB ' + JSON.stringify(row));
  }
  const sources = Object.fromEntries(['verified-tracker.mjs', 'harness.mjs', 'delay-worker.js', 'run.mjs', 'verdict.mjs'].map(file =>
    [file, createHash('sha256').update(fs.readFileSync(new URL(file, import.meta.url))).digest('hex')]));
  const verdict = frameIdentityVerdict(rows, errors);
  const out = { baseCommit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    sources,
    browser: browser.version(), node: process.version, scope: 'Isolated lab with real browser capture and a simulated 38 ms worker. No Pose, game rendering, camera or participants.',
    rows, errors, verdict };
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 2) + '\n');
  console.log('FRAME_IDENTITY_LAB_VERDICT ' + JSON.stringify(verdict));
  if (!verdict.captureIdentityPass) process.exitCode = 1;
} finally { await browser.close(); }
