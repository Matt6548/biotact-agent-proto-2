import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [baselinePath, fixedPath, outputPath] = process.argv.slice(2);
if (!baselinePath || !fixedPath || !outputPath)
  throw new Error('Usage: node trace-probe.mjs BASELINE FIXED OUTPUT_JSON');

const moduleAt = (dir, file) => import(pathToFileURL(path.resolve(dir, file)).href);
const { FreePracticeEngine } = await moduleAt(baselinePath, 'src/features/free-practice.js');
const beforeTrace = await moduleAt(baselinePath, 'src/core/motion-trace.js');
const afterTrace = await moduleAt(fixedPath, 'src/core/motion-trace.js');
const beforePack = await moduleAt(baselinePath, 'src/core/field-test-pack.js');
const afterPack = await moduleAt(fixedPath, 'src/core/field-test-pack.js');

const trajectory = [0, 0, 0, .08, .16, .24, .32, .4, .4, .4, .4, .4];
function samples(age) {
  return trajectory.map((x, i) => {
    const landmarks = Array(33).fill(null), worldLandmarks = Array(33).fill(null);
    for (const k of [11, 12, 13, 14, 15, 16, 23, 24])
      landmarks[k] = { x: .5, y: .5, z: 0, visibility: .99 };
    for (const [k, v] of [[11, -.25], [12, .25], [23, -.16], [24, .16]])
      worldLandmarks[k] = { x: v, y: k < 20 ? .2 : .68, z: 0 };
    worldLandmarks[15] = { x: -.25, y: .2, z: -.15 - x };
    worldLandmarks[16] = { x: .25, y: .2, z: -.15 };
    const diagnostics = { frameToResultMs: i === 8 ? age : 25 };
    if (i === 8 && age === undefined) delete diagnostics.frameToResultMs;
    return { landmarks, worldLandmarks, timestampMs: i * 33, fps: 30, diagnostics };
  });
}

function liveEvents(frames) {
  const engine = new FreePracticeEngine();
  engine.start();
  return frames.flatMap(frame => {
    const hit = engine.onFrame(frame).strike;
    return hit ? [hit.t] : [];
  });
}

function record(api, frames) {
  const recorder = new api.MotionTraceRecorder();
  recorder.start({ startedAt: 1 });
  frames.forEach(frame => recorder.add(frame));
  return JSON.parse(JSON.stringify(recorder.stop(1000)));
}

function pack(api, trace) {
  const result = api.buildFieldTestPack({
    motionTrace: trace,
    deviceReport: { kind: 'martial-training-device-performance', status: 'ready', metrics: {} },
    roundEvidence: { attempts: 1 },
  });
  if (!result.ok) throw new Error(result.reason);
  return JSON.parse(JSON.stringify(result.value)).motionTrace;
}

async function replay(api, trace) {
  const engine = new FreePracticeEngine(), events = [];
  engine.start();
  await api.replayMotionTrace(trace, { speed: Infinity, onFrame(frame) {
    const hit = engine.onFrame(frame).strike;
    if (hit) events.push(hit.t);
  } });
  return {
    validation: api.validateMotionTrace(trace),
    events,
    framesWithAge: trace.frames.filter(f => Object.hasOwn(f, 'ageMs')).length,
    worldIndices: Object.keys(trace.frames[0].w).sort(),
  };
}

const cases = [];
for (const age of [25, 180, 180.001, 181, -1, NaN, Infinity, undefined]) {
  const frames = samples(age), before = record(beforeTrace, frames), after = record(afterTrace, frames);
  cases.push({
    criticalAge: age === undefined ? 'unknown' : String(age),
    liveEvents: liveEvents(frames),
    originalTrace: await replay(beforeTrace, before),
    fixedTrace: await replay(afterTrace, after),
    originalFieldPack: await replay(beforeTrace, pack(beforePack, before)),
    fixedFieldPack: await replay(afterTrace, pack(afterPack, after)),
  });
}

const result = {
  sourceSha: 'af7d501f61a7578c6d44c7e695fb9d681b962ac4',
  scope: 'Synthetic trajectory and the unchanged FreePracticeEngine. No model inference, camera, physical device or person. In-memory trace is exported through JSON before replay. Only age and world-anchor preservation are changed.',
  criticalFrameIndex: 8,
  frameCount: trajectory.length,
  cases,
  limits: [
    'Legacy traces without an age remain readable and keep age absent. Their original freshness is unknown.',
    'Legacy wrist-only records cannot establish V4.4 body direction.',
    'The existing format rounds timestamps and FPS. This probe does not establish full live equivalence for fractional input clocks or every data set.',
    'The field-pack UI is an opt-in legacy engineering flow requiring completed round evidence. The ordinary training journal is unchanged.',
  ],
};
fs.writeFileSync(outputPath, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(cases.map(c => ({
  age: c.criticalAge,
  live: c.liveEvents.length,
  oldTrace: c.originalTrace.events.length,
  fixedTrace: c.fixedTrace.events.length,
  oldPack: c.originalFieldPack.events.length,
  fixedPack: c.fixedFieldPack.events.length,
  fixedFramesWithAge: c.fixedTrace.framesWithAge,
})), null, 2));
