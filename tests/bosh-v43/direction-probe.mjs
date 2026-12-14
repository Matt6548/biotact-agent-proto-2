import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = resolve(process.argv[2] ?? '.');
const engineURL = pathToFileURL(resolve(root, 'src/features/free-practice.js')).href;
const planURL = pathToFileURL(resolve(root, 'tests/v42-lab/movement-plan.json')).href;
const source = readFileSync(resolve(root, 'tests/v42-lab/movement.mjs'), 'utf8');
const pieces = source.split('function run(');
assert.equal(pieces.length, 2);
const generator = pieces[0]
  .replace('"../../src/features/free-practice.js"', JSON.stringify(engineURL))
  .replace('"./movement-plan.json"', JSON.stringify(planURL)) + '\nexport { frame, plan, FreePracticeEngine };\n';
const { frame, plan, FreePracticeEngine } = await import('data:text/javascript;base64,' + Buffer.from(generator).toString('base64'));

function project(frame, direction) {
  // Translate all joints together to keep every rotated wrist inside the same
  // camera framing limits. Relative limb lengths and movement are unchanged.
  for (const p of frame.worldLandmarks) if (p) p.y += .15;
  const shoulder = frame.worldLandmarks[11];
  for (const i of [13, 15]) {
    const p = frame.worldLandmarks[i];
    const x = p.x - shoulder.x, y = p.y - shoulder.y, z = p.z - shoulder.z;
    if (direction === 'sideways') Object.assign(p, { x: shoulder.x + z, z: shoulder.z - x });
    if (direction === 'backward') Object.assign(p, { x: shoulder.x - x, z: shoulder.z - z });
    if (direction === 'upward') Object.assign(p, { y: shoulder.y + z, z: shoulder.z - y });
  }
  for (const [i, p] of frame.worldLandmarks.entries()) {
    if (!p) continue;
    const k = 1 / (2.4 + p.z);
    Object.assign(frame.landmarks[i], { x: .5 + 1.1 * p.x * k, y: .68 + 1.5 * p.y * k, z: p.z * k });
  }
  return frame;
}

const rows = [];
for (const direction of ['forward', 'sideways', 'backward', 'upward']) {
  const engine = new FreePracticeEngine();
  engine.start();
  const events = [], reasons = {};
  let accepted = 0, total = 0;
  for (let i = 0; i * 1000 / 30 < plan.trajectory.slotMs; i++) {
    const time = i * 1000 / 30;
    const f = project(frame('L', time - plan.trajectory.startMs, 1000 + time, 30), direction);
    engine.tick(1 / 30);
    const result = engine.onFrame(f);
    total++;
    if (result.analysis.quality.ok) accepted++;
    for (const reason of result.analysis.quality.reasons) reasons[reason] = (reasons[reason] ?? 0) + 1;
    if (result.strike) events.push(result.strike);
  }
  rows.push({ direction, total, accepted, reasons, events });
}
const report = {
  scope: 'Synthetic rotation of the repository trajectory through the unchanged FreePracticeEngine. No model inference or people. This identifies directional invariance, not the cause of a recorded video event.',
  sourceSha: execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], {encoding:'utf8'}).trim(),
  rows,
};
const text = JSON.stringify(report, null, 2) + '\n';
if (process.argv[3]) writeFileSync(process.argv[3], text);
process.stdout.write(text);
