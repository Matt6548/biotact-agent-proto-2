import test from "node:test";
import assert from "node:assert/strict";
import { FreePracticeEngine } from "../src/features/free-practice.js";
import { MotionTraceRecorder, replayMotionTrace, validateMotionTrace } from "../src/core/motion-trace.js";
import { buildFieldTestPack } from "../src/core/field-test-pack.js";

const path = [0, 0, 0, .08, .16, .24, .32, .4, .4, .4, .4, .4];
function frames(criticalAge = 25) {
  return path.map((x, i) => {
    const landmarks = Array(33).fill(null), worldLandmarks = Array(33).fill(null);
    for (const k of [11, 12, 13, 14, 15, 16, 23, 24])
      landmarks[k] = { x: .5, y: .5, z: 0, visibility: .99 };
    for (const [k, v] of [[11, -.25], [12, .25], [23, -.16], [24, .16]])
      worldLandmarks[k] = { x: v, y: k < 20 ? .2 : .68, z: 0 };
    worldLandmarks[15] = { x: -.25, y: .2, z: -.15 - x };
    worldLandmarks[16] = { x: .25, y: .2, z: -.15 };
    return {
      landmarks, worldLandmarks, timestampMs: i * 33, fps: 30,
      diagnostics: { frameToResultMs: i === 8 ? criticalAge : 25, privateUrl: "do-not-export" },
    };
  });
}

function record(samples) {
  const recorder = new MotionTraceRecorder();
  recorder.start({ startedAt: 1 });
  samples.forEach(f => recorder.add(f));
  return JSON.parse(JSON.stringify(recorder.stop(1000)));
}

function liveEvents(samples) {
  const engine = new FreePracticeEngine();
  engine.start();
  return samples.map(f => engine.onFrame(f).strike?.t).filter(t => t !== undefined);
}

async function replayEvents(trace) {
  assert.equal(validateMotionTrace(trace).ok, true);
  const engine = new FreePracticeEngine(), events = [];
  engine.start();
  await replayMotionTrace(trace, { speed: Infinity, onFrame(f) {
    const event = engine.onFrame(f).strike;
    if (event) events.push(event.t);
  } });
  return events;
}

function pack(trace) {
  const result = buildFieldTestPack({
    motionTrace: trace,
    deviceReport: { kind: "martial-training-device-performance", status: "ready", metrics: {} },
    roundEvidence: { attempts: 1 },
  });
  assert.equal(result.ok, true);
  return JSON.parse(JSON.stringify(result.value));
}

test("local trace replay preserves the live freshness decision across JSON export", async () => {
  for (const age of [180, 180.001, 181, -1, NaN, Infinity, undefined]) {
    const samples = frames(age);
    if (age === undefined) delete samples[8].diagnostics.frameToResultMs;
    const trace = record(samples);
    assert.deepEqual(await replayEvents(trace), liveEvents(samples), `age ${age}`);
    assert.doesNotMatch(JSON.stringify(trace), /privateUrl|do-not-export/);
  }
});

test("field pack preserves body direction and freshness while excluding unrelated fields", async () => {
  for (const age of [25, 181, NaN]) {
    const samples = frames(age), trace = record(samples);
    trace.frames[0].w[0] = { x: 99, y: 99, z: 99, privateId: "do-not-export" };
    trace.frames[0].debug = "do-not-export";
    const exported = pack(trace);
    assert.deepEqual(await replayEvents(exported.motionTrace), liveEvents(samples), `age ${age}`);
    assert.deepEqual(Object.keys(exported.motionTrace.frames[0].w).sort(), ["11", "12", "15", "16", "23", "24"]);
    assert.doesNotMatch(JSON.stringify(exported), /privateId|do-not-export|debug/);
  }
});

test("legacy wrist-only traces and traces without ages remain readable without inventing timing", async () => {
  const trace = record(frames());
  for (const f of trace.frames) {
    delete f.ageMs;
    f.w = { 15: f.w[15], 16: f.w[16] };
  }
  assert.deepEqual(validateMotionTrace(trace), { ok: true, frameCount: path.length });
  const expanded = [];
  await replayMotionTrace(trace, { speed: Infinity, onFrame: f => expanded.push(f) });
  assert.ok(expanded.every(f => !Object.hasOwn(f, "diagnostics")));
  const exported = pack(trace);
  assert.ok(exported.motionTrace.frames.every(f => !Object.hasOwn(f, "ageMs")));
  assert.deepEqual(await replayEvents(exported.motionTrace), []);
});

test("trace age accepts only a finite nonnegative number or an explicit invalid-age marker", () => {
  for (const age of [0, 180.001, 181, null]) {
    const trace = record(frames());
    trace.frames[0].ageMs = age;
    assert.equal(validateMotionTrace(trace).ok, true);
  }
  for (const age of ["25", -1, NaN, Infinity, {}, [], true]) {
    const trace = record(frames());
    trace.frames[0].ageMs = age;
    assert.deepEqual(validateMotionTrace(trace), { ok: false, reason: "invalid-frame" });
  }
  const injected = record(frames());
  injected.frames[0].diagnostics = { privateUrl: "do-not-export" };
  assert.deepEqual(validateMotionTrace(injected), { ok: false, reason: "invalid-frame" });
});
