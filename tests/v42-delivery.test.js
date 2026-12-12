import test from "node:test";
import assert from "node:assert/strict";
import { PoseDelivery } from "../src/vision/pose-delivery.js";
import { PoseTracker } from "../src/vision/pose-tracker.js";
import { FreePracticeEngine } from "../src/features/free-practice.js";
import { StudioInput, StudioPractice } from "../src/studio/practice.js";

function pose(x = 0) {
  const landmarks = Array.from({ length: 33 }, () => ({ x: .5, y: .5, z: 0, visibility: .98 }));
  landmarks[11].x = landmarks[15].x = .4;
  landmarks[12].x = landmarks[16].x = .6;
  const worldLandmarks = landmarks.map(point => ({ ...point }));
  worldLandmarks[11].x = -.25;
  worldLandmarks[15].x = x;
  return { landmarks, worldLandmarks };
}

// Drive real capture scheduling and both consumers. Only browser APIs and
// worker replies are simulated. No supplied FPS or wall-clock sleeps.
async function camera(t, options = { guardPoseResults: true }, raf = false) {
  let now = 0, next, last, replies = 0;
  t.mock.method(performance, "now", () => now);
  const track = { stop: t.mock.fn() };
  const video = {
    readyState: 2, async play() {},
    requestVideoFrameCallback(callback) { next = callback; },
  };
  class Worker {
    frames = [];
    postMessage(message) {
      if (message.type === "frame") this.frames.push(message);
    }
    emit(data) { this.onmessage({ data }); }
    terminate() { this.terminated = true; }
  }
  const globals = {
    Worker,
    HTMLMediaElement: { HAVE_CURRENT_DATA: 2 },
    HTMLVideoElement: { prototype: raf ? {} : video },
    requestAnimationFrame: callback => { next = ms => callback(ms); },
    navigator: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [track] }) } },
    createImageBitmap: async () => ({ close() {} }),
  };
  for (const [key, value] of Object.entries(globals)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => prior ? Object.defineProperty(globalThis, key, prior) : delete globalThis[key]);
  }
  const engine = new FreePracticeEngine();
  const input = new StudioInput();
  const practice = new StudioPractice("steady");
  engine.start();
  const tracker = new PoseTracker({
    video, ...options,
    onResult(frame) {
      replies++;
      const original = engine.onFrame(frame);
      // Preserve studio.js's 350 ms shortcut, which otherwise can bypass reset.
      const studio = now - frame.timestampMs > 350 ? { hint: "stale" } : input.read(frame);
      practice.update(studio.position, frame.timestampMs);
      last = { frame, original, studio };
    },
  });
  async function start() {
    await tracker.start();
    tracker.worker.emit({ type: "ready", delegate: "CPU" });
  }
  await start();
  t.after(() => tracker.stop());
  function capture(ms, mediaTime = ms / 1000) {
    now = ms;
    if (raf) video.currentTime = mediaTime;
    return next(ms, { mediaTime });
  }
  function reply(request, ms, body = pose()) {
    now = ms;
    const { requestId, timestampMs } = request;
    tracker.worker.emit({ type: "result", requestId, timestampMs, ...body });
    return last;
  }
  async function sample(ms, x = 0, age = 5) {
    const frames = tracker.worker.frames;
    const count = frames.length;
    await capture(ms);
    assert.equal(frames.length, count + 1);
    return reply(frames.at(-1), ms + age, pose(x));
  }
  return { tracker, track, input, practice, engine, capture, reply, sample, start,
    get replies() { return replies; } };
}

function rejected({ frame, original, studio }, reason) {
  assert.equal(frame.diagnostics.poseRejection, reason);
  assert.equal(frame.landmarks, null);
  assert.equal(frame.worldLandmarks, null);
  assert.ok(Number.isNaN(frame.timestampMs));
  assert.equal(original.analysis.trackingReset, true);
  assert.equal(original.strike, null);
  assert.equal(original.response, null);
  assert.deepEqual(studio, { hint: "noPose" });
}

test("request stamps must be finite, nonnegative, monotonic, local and echoed exactly", () => {
  const delivery = new PoseDelivery();
  function receive(stamp, now, echo = stamp) {
    return delivery.receive({ requestId: delivery.send(stamp), timestampMs: echo }, now);
  }
  for (const stamp of [-1, NaN, Infinity, -Infinity, undefined, null, "0", 11]) {
    assert.equal(receive(stamp, 10), "invalid");
  }
  assert.equal(receive(0, 10), null);
  assert.equal(receive(20, 25, 21), "invalid");
  assert.equal(receive(30, 30), null);
  assert.equal(receive(30, 31), "out-of-order");
  assert.equal(receive(29, 32), "out-of-order");
  assert.equal(receive(35, 215), null);
  assert.equal(receive(220, 400.01), "late");
});

for (const [mode, options] of [
  ["default", {}],
  ["pacing only", { alignFramePacing: true }],
  ["custom worker", { guardPoseResults: true, workerFactory: () => new globalThis.Worker() }],
]) {
  test(mode + " preserves the original protocol, age and inclusive FPS window", async t => {
    const c = await camera(t, options);
    const first = await c.sample(100, 0, 351);
    assert.ok(!("requestId" in c.tracker.worker.frames[0]));
    assert.ok(!("poseRejection" in first.frame.diagnostics));
    assert.ok(first.frame.landmarks);
    assert.equal(first.frame.diagnostics.frameToResultMs, 351);
    const second = await c.sample(1446);
    assert.equal(second.frame.fps, 2);
    await c.capture(1479);
    assert.equal(c.tracker.worker.frames.length, options.alignFramePacing ? 3 : 2);
  });
}

test("19 timely results plus a duplicate cannot satisfy 20 Hz, blanks still count as completions", async t => {
  const c = await camera(t);
  for (let i = 0; i < 18; i++) await c.sample(100 + 40 * i);
  const nineteenth = await c.sample(820);
  assert.equal(nineteenth.frame.fps, 19);
  assert.deepEqual(nineteenth.original.analysis.quality.reasons, ["low-frame-rate"]);
  assert.equal(nineteenth.studio.hint, "slow");
  const duplicate = c.reply(c.tracker.worker.frames.at(-1), 830);
  rejected(duplicate, "unexpected");
  assert.equal(c.replies, 20);
  assert.equal(duplicate.frame.fps, 19);
  const twentieth = await c.sample(860);
  assert.equal(twentieth.frame.fps, 20);
  assert.equal(twentieth.original.analysis.trackingPrimed, true);
  assert.equal(twentieth.studio.hint, "tracking");
  await c.capture(900);
  const blank = c.reply(c.tracker.worker.frames.at(-1), 905, { landmarks: null, worldLandmarks: null });
  assert.equal(blank.frame.fps, 21);
  assert.equal(blank.frame.diagnostics.poseRejection, null);
  assert.equal(blank.original.analysis.trackingReset, true);
  assert.equal(blank.studio.hint, "noPose");
  // At 1105 the completion at 105 expires, even on a rejected callback.
  const expired = c.reply(c.tracker.worker.frames.at(-1), 1105);
  assert.equal(expired.frame.fps, 20);
  const timely = await c.sample(1141);
  assert.equal(timely.frame.fps, 20);
  assert.ok(timely.original.analysis.quality.ok);
  const gap = await c.sample(1300);
  assert.equal(gap.frame.fps, 17);
  assert.deepEqual(gap.original.analysis.quality.reasons, ["low-frame-rate"]);
  assert.equal(gap.studio.hint, "slow");
  assert.equal((await c.sample(2400)).frame.fps, 1);
});

test("duplicate during bitmap acquisition or processing never releases the next request", async t => {
  const c = await camera(t);
  await c.sample(100);
  const frames = c.tracker.worker.frames;
  const pending = c.capture(140);
  rejected(c.reply(frames[0], 141), "unexpected");
  assert.equal(c.tracker.frameBusy, true);
  await pending;
  assert.equal(frames[1].timestampMs, 140);
  assert.notEqual(frames[0].requestId, frames[1].requestId);
  rejected(c.reply(frames[0], 150), "unexpected");
  rejected(c.reply({ ...frames[1], requestId: undefined }, 155), "unexpected");
  await c.capture(180);
  assert.equal(frames.length, 2);
  const result = c.reply(frames[1], 185);
  assert.equal(result.frame.fps, 2);
  assert.equal(result.frame.diagnostics.busySkipsPerSecond, 1);
  assert.equal(result.frame.diagnostics.frameToResultMs, 45);
  await c.capture(220);
  rejected(c.reply(frames[2], 225, { ...pose(), timestampMs: 226 }), "invalid");
  assert.equal(c.tracker.frameBusy, false);
  assert.equal((await c.sample(260)).frame.fps, 3);
});

for (const raf of [false, true]) {
  test((raf ? "rAF" : "rVFC") + " repeats and rewinds cannot inflate FPS", async t => {
    const c = await camera(t, { guardPoseResults: true }, raf);
    for (const [ms, mediaTime] of [[100, 2], [140, 2], [180, 1.8], [220, NaN], [260, 2.1]]) {
      await c.capture(ms, mediaTime);
      const result = c.reply(c.tracker.worker.frames.at(-1), ms + 5);
      if (ms > 100 && ms < 260) rejected(result, "media-repeat");
      assert.equal(result.frame.fps, ms === 260 ? 2 : 1);
    }
  });
}

test("fresh results still respect the analyzer's independent 180 ms tracking gap", async t => {
  const c = await camera(t);
  let stamp = 100;
  for (let i = 0; i < 30; i++) await c.sample(stamp += 34);
  const before = c.practice.validMs;
  const atLimit = await c.sample(stamp += 180);
  assert.equal(atLimit.original.analysis.quality.ok, true);
  assert.equal(c.practice.validMs, before + 180);
  const gap = await c.sample(stamp += 181);
  assert.equal(gap.frame.diagnostics.poseRejection, null);
  assert.deepEqual(gap.original.analysis.quality.reasons, ["tracking-gap"]);
  assert.equal(gap.studio.position, undefined);
  assert.equal(c.practice.validMs, before + 180);
  assert.equal(c.practice.heldMs, 0);
});

for (const [guardPoseResults, age] of [[false, 181], [true, 5], [true, 180], [true, 181], [true, 350], [true, 351]]) {
  test((guardPoseResults ? "guard" : "control") + " movement release after " + age + " ms", async t => {
    const c = await camera(t, { guardPoseResults });
    let stamp = 100;
    async function move() {
      for (const x of [.08, .16, .24, .32, .4, .4]) await c.sample(stamp += 34, x);
    }
    for (let i = 0; i < 30; i++) await c.sample(stamp += 34);
    await move();
    const previous = c.practice.validMs;
    assert.equal(previous, 16 * 34);
    assert.equal(c.practice.heldMs, previous);
    assert.equal(c.engine.strikeCount, 0);
    const release = await c.sample(stamp += 34, .4, age);
    assert.equal(release.frame.diagnostics.frameToResultMs, age);
    assert.equal(c.tracker.frameBusy, false);
    if (!guardPoseResults || age <= 180) {
      assert.equal(release.original.strike.hand, "left");
      assert.ok(release.original.response);
      assert.equal(c.engine.strikeCount, 1);
      assert.equal(c.practice.validMs, previous + 34);
      return;
    }
    rejected(release, "late");
    assert.equal(c.engine.strikeCount, 0);
    assert.equal(c.engine.snapshot().referenceSamples, 0);
    assert.equal(c.input.analyzer.trackingValid, false);
    assert.equal(c.practice.validMs, previous);
    assert.equal(c.practice.heldMs, 0);
    stamp += age;
    // A long stall may need new completions before the unchanged gate opens.
    let fresh;
    for (let i = 0; i < 25; i++) {
      fresh = await c.sample(stamp += 34);
      if (fresh.original.analysis.quality.ok) break;
    }
    assert.equal(fresh.original.analysis.trackingPrimed, true);
    assert.equal(fresh.original.analysis.metrics.leftWristSpeed, 0);
    assert.equal(c.practice.validMs, previous);
    await c.sample(stamp += 34);
    assert.equal(c.practice.validMs, previous + 34);
    await move();
    assert.equal((await c.sample(stamp += 34, .4)).original.strike.hand, "left");
    assert.equal(c.engine.strikeCount, 1);
  });
}

test("stop discards an in-flight bitmap and worker reply, restart clears both clocks and FPS", async t => {
  const c = await camera(t);
  await c.sample(100);
  const worker = c.tracker.worker;
  const bitmap = { close: t.mock.fn() };
  t.mock.method(globalThis, "createImageBitmap", async () => bitmap, { times: 1 });
  const pending = c.capture(140);
  c.tracker.stop();
  await pending;
  assert.equal(bitmap.close.mock.callCount(), 1);
  assert.equal(worker.frames.length, 1);
  assert.equal(worker.terminated, true);
  assert.equal(c.track.stop.mock.callCount(), 1);
  assert.equal(c.tracker.video.srcObject, null);
  await c.start();
  await c.capture(180, 0);
  worker.emit({ ...worker.frames[0], type: "result", ...pose() });
  assert.equal(c.replies, 1);
  assert.equal(c.tracker.frameBusy, true);
  const restarted = c.reply(c.tracker.worker.frames[0], 185);
  assert.equal(restarted.frame.diagnostics.poseRejection, null);
  assert.equal(restarted.frame.fps, 1);
});
