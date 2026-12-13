// Run inside a temporary git archive of #46. Never edit tracked product files.
import { readFileSync as read, writeFileSync as write, existsSync } from 'node:fs';

const variant = process.argv[2];
if (!['control','diagnostic','source','bounded'].includes(variant) ||
    existsSync('.git') || !existsSync('.lab-archive'))
  throw Error('Use run.sh in a separate lab copy');
const trace = variant !== 'control', source = variant === 'source' || variant === 'bounded';

function patch(file, edits) {
  let text = read(file, 'utf8');
  for (const [from, to] of edits) {
    if (text.split(from).length !== 2) throw Error('Unexpected #46 anchor: ' + from);
    text = text.replace(from, () => to);
  }
  write(file, text);
}
// Bound only the tracker's existing bitmap helper. Camera constraints, QA
// resize override (cap=0), worker, renderer and source gate remain identical.
if (variant === 'bounded') {
  patch('src/vision/pose-tracker.js', [
    ["this.maxInputEdge = maxInputEdge;", "this.maxInputEdge = 384;"],
  ]);
}
if (trace) {
  patch('src/vision/pose-tracker.js', [
    ["import {boundedInputSize}", "import {SourceGate, outcome} from '../../tests/v43-lab/timing/gate.mjs';\nimport {boundedInputSize}"],
    ["this.running = true;", "this.timingGate = new SourceGate(); this.running = true;"],
    ["const callback = async () =>", "const callback = async (_presentation, meta) =>"],
    ['if (!this.running || generation!==this.generation) return;', `if (!this.running || generation!==this.generation) {
        globalThis.qa.decisions.push({mediaMs:meta?.mediaTime*1000,call:performance.now(),kind:'notReady'});
        return;
      }`],
    [`const due = this.alignFramePacing
        ? this.nextDue === null || now + 2 >= this.nextDue
        : now - this.lastSentAt >= this.minFrameIntervalMs;`,
      `const mediaMs = meta?.mediaTime * 1000;
      const due = ${source ? 'this.timingGate.due(mediaMs, now)' :
        'this.alignFramePacing ? this.nextDue === null || now + 2 >= this.nextDue : now - this.lastSentAt >= this.minFrameIntervalMs'};`],
    ["if (this.worker && this.modelReady && videoReady && due) {", `
      const row = {mediaMs, call:now, kind:outcome(this.worker && this.modelReady && videoReady, due, this.frameBusy)};
      globalThis.qa.decisions.push(row);
      if (this.worker && this.modelReady && videoReady && due) {`],
    ["bitmap.close?.();", "row.kind='notReady'; row.cancelled=true; bitmap.close?.();"],
    ['this.worker.postMessage({ type: "frame", bitmap, timestampMs: now }, [bitmap]);',
      `row.post=performance.now();
            this.worker.postMessage({ type: "frame", bitmap, timestampMs: now }, [bitmap]);
            row.kind='sent'; ${source ? 'this.timingGate.sent(performance.now());' : ''}`],
    ["if (generation!==this.generation) return;\n            this.frameBusy", "row.kind='error'; if (generation!==this.generation) return;\n            this.frameBusy"],
  ]);
  patch('src/vision/pose-worker.js', [
    ["type:'result',timestampMs:data.timestampMs", "type:'result',workerStart:performance.timeOrigin+started,workerEnd:performance.timeOrigin+performance.now(),timestampMs:data.timestampMs"],
  ]);
  const renderer = 'src/render/candle-renderer.js';
  const call = 'this.renderer.render(this.scene, this.camera);';
  const text = read(renderer, 'utf8');
  if (text.split(call).length !== 3) throw Error('Renderer changed');
  write(renderer, text.replaceAll(call, `{
    const t = performance.now();
    ${call}
    globalThis.qa?.renderCalls?.push({ t, ms:performance.now()-t });
  }`));
}
// Reuse the prespecified #46 trajectories without running its test runner.
const path = 'tests/v42-lab/movement.mjs';
const trajectory = read(path,'utf8').split('function run(');
if (trajectory.length !== 2) throw Error('Unexpected trajectory');
write('tests/v42-lab/trajectory.mjs', trajectory[0] + '\nexport { frame, plan, FreePracticeEngine };\n');

patch('tests/v42-lab/measure.mjs', [
  ['import fs from', "import { analyze } from '../v43-lab/timing/analyze.mjs';\nimport fs from"],
  ['phase: "warm",', 'phase: "warm", decisions: [], renderCalls: [],'],
  ['stamp: d.timestampMs,', trace ? 'stamp: d.timestampMs, workerStart:d.workerStart-performance.timeOrigin, workerEnd:d.workerEnd-performance.timeOrigin,' : 'stamp: d.timestampMs,'],
  ['results: qa.results,', 'results: qa.results, decisions:qa.decisions, renderCalls:qa.renderCalls,'],
  ['delete report.raw;', `analyze({variant:'${variant}',raw,report,out,activeStart,activeEnd}); delete report.raw;`],
  ['if (candidate) console.log("V42_CANDIDATE " + JSON.stringify(report));', ''],
  ['!r.safetyPass || !r.cadencePass', '!r.safetyPass || !r.cadencePass || !r.timingPass || !r.motionPass'],
]);
