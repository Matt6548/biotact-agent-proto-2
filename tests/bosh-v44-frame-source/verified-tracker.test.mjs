import test from 'node:test';
import assert from 'node:assert/strict';
import { PoseTracker } from '../../src/vision/pose-tracker.js';
import { VerifiedFrameTracker } from './verified-tracker.mjs';

function harness(Tracker = VerifiedFrameTracker, options = {}) {
  let now = 0, serial = 0;
  const jobs = [], frames = [], bitmaps = [], posts = [], results = [], samples = [], status = [];
  const saved = new Map();
  const setGlobal = (key, value) => {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, value });
  };
  function later(at, run) { jobs.push({ at, run, serial: serial++ }); }
  class Video {
    readyState = 2;
    videoWidth = 640;
    videoHeight = 480;
    currentTime = 0;
    sourceUs = 0;
    pixel = 0;
    callbacks = new Map();
    requestVideoFrameCallback(f) { const id = ++serial; this.callbacks.set(id, f); return id; }
    cancelVideoFrameCallback(id) { this.callbacks.delete(id); }
    present(time, sourceUs = Math.round(time * 1000), callbackUs = sourceUs) {
      later(time, () => {
        this.sourceUs = sourceUs;
        this.currentTime = callbackUs / 1e6;
        this.pixel++;
        const callbacks = [...this.callbacks.values()];
        this.callbacks.clear();
        for (const f of callbacks) void f(now, { mediaTime: callbackUs / 1e6 });
      });
    }
  }
  setGlobal('performance', { now: () => now });
  setGlobal('HTMLVideoElement', Video);
  setGlobal('HTMLMediaElement', { HAVE_CURRENT_DATA: 2 });
  setGlobal('VideoFrame', class {
    constructor(video) {
      this.timestamp = video.sourceUs;
      this.pixel = video.pixel;
      this.displayWidth = video.videoWidth;
      this.displayHeight = video.videoHeight;
      this.closed = false;
      frames.push(this);
    }
    close() { this.closed = true; }
  });
  setGlobal('createImageBitmap', image => {
    const source = { pixel: image.pixel, sourceUs: image.timestamp ?? image.sourceUs };
    const bitmap = { ...source, width: 640, height: 480, closed: false, close() { this.closed = true; } };
    bitmaps.push(bitmap);
    const delay = options.bitmapDelay ?? 0;
    if (!delay) return Promise.resolve(bitmap);
    return new Promise(resolve => later(now + delay, () => resolve(bitmap)));
  });
  const video = new Video();
  let active = 0, maxActive = 0;
  const tracker = new Tracker({ video, sourcePacing: true, wakeOnResult: options.wake !== false,
    onResult: data => results.push({ at: now, ...data }), onStatus: data => status.push(data),
    onCapture: data => samples.push(data), inspectFrame: frame => frame.pixel });
  const worker = {
    terminated: false,
    terminate() { this.terminated = true; },
    postMessage(data) {
      if (data.type !== 'frame') return;
      if (options.postThrows) throw new Error('injected post failure');
      active++;
      maxActive = Math.max(maxActive, active);
      const generation = tracker.generation;
      posts.push({ at: now, sourceUs: data.bitmap.sourceUs, pixel: data.bitmap.pixel, timestampMs: data.timestampMs });
      data.bitmap.close();
      later(now + (options.serviceMs ?? 38), () => {
        active--;
        if (!this.terminated && generation === tracker.generation) tracker.handleWorkerMessage({
          type: 'result', timestampMs: data.timestampMs, inferenceMs: options.serviceMs ?? 38,
          landmarks: null, worldLandmarks: null,
        });
      });
    },
  };
  tracker.running = true;
  tracker.modelReady = true;
  tracker.worker = worker;
  tracker.scheduleFrame();
  return {
    tracker, video, jobs, frames, bitmaps, posts, results, samples, status, later,
    get maxActive() { return maxActive; },
    async run(end) {
      while (true) {
        jobs.sort((a, b) => a.at - b.at || a.serial - b.serial);
        if (!jobs.length || jobs[0].at > end) break;
        const job = jobs.shift();
        now = job.at;
        job.run();
        await Promise.resolve();
        await Promise.resolve();
      }
      now = end;
    },
    cleanup() {
      tracker.stop();
      for (const [key, value] of saved) {
        if (value) Object.defineProperty(globalThis, key, value);
        else delete globalThis[key];
      }
    },
  };
}

test('baseline 38 ms service over a 30 Hz source loses alternate frames; verified wake closes the idle gap', async t => {
  const counts = [];
  for (const Tracker of [PoseTracker, VerifiedFrameTracker]) {
    const h = harness(Tracker);
    try {
      for (let i = 0; i < 1950; i++) h.video.present(i * 1000 / 30);
      await h.run(65000);
      assert.equal(h.maxActive, 1);
      assert.equal(new Set(h.posts.map(p => p.sourceUs)).size, h.posts.length);
      for (let i = 1; i < h.posts.length; i++) {
        assert.ok(h.posts[i].at - h.posts[i - 1].at >= 25);
        assert.ok(h.posts.filter(p => p.at > h.posts[i].at - 1000 && p.at <= h.posts[i].at).length <= 30);
      }
      counts.push(h.results.length);
    } finally { h.cleanup(); }
  }
  assert.equal(counts[0], 975);
  assert.ok(counts[1] > 1600);
  t.diagnostic(JSON.stringify({ scope: 'event simulation only, 65 seconds, 38 ms worker', baselineReplies: counts[0], verifiedWakeReplies: counts[1] }));
});

test('actual frame timestamp owns identity when callback metadata advances over the same pixels', async () => {
  const h = harness(VerifiedFrameTracker, { serviceMs: 5 });
  try {
    h.video.present(0, 0, 0);
    h.video.present(34, 0, 34000);
    h.video.present(68, 68000, 68000);
    await h.run(100);
    assert.deepEqual(h.posts.map(p => p.sourceUs), [0, 68000]);
    assert.equal(h.samples.filter(s => s.kind === 'duplicate-or-invalid').length, 1);
    assert.ok(h.frames.every(f => f.closed));
  } finally { h.cleanup(); }
});

test('a newer current frame keeps its own identity when notification is late', async () => {
  const h = harness(VerifiedFrameTracker, { serviceMs: 5 });
  try {
    h.video.present(0, 0, 0);
    h.video.present(34, 68000, 34000);
    h.video.present(68, 68000, 68000);
    await h.run(100);
    assert.deepEqual(h.posts.map(p => p.sourceUs), [0, 68000]);
    assert.equal(h.samples.find(s => s.sourceUs === 68000 && s.kind === 'sent').notifiedMediaUs, 34000);
  } finally { h.cleanup(); }
});

test('snapshot and timestamp survive async bitmap conversion while video advances', async () => {
  const h = harness(VerifiedFrameTracker, { bitmapDelay: 42, serviceMs: 5, wake: false });
  try {
    h.video.present(0, 0, 0);
    h.video.present(34, 34000, 34000);
    await h.run(50);
    assert.equal(h.posts.length, 1);
    assert.equal(h.posts[0].sourceUs, 0);
    assert.equal(h.posts[0].pixel, 1);
    assert.equal(h.posts[0].timestampMs, 0);
    assert.ok(h.frames.every(f => f.closed));
  } finally { h.cleanup(); }
});

test('expired notification cannot wake a stale camera frame', async () => {
  const h = harness(VerifiedFrameTracker, { serviceMs: 250 });
  try {
    h.video.present(0, 0, 0);
    h.video.present(34, 34000, 34000);
    await h.run(260);
    assert.equal(h.posts.length, 1);
    assert.equal(h.results.length, 1);
  } finally { h.cleanup(); }
});

test('bitmap preparation over 180 ms expires before posting', async () => {
  const h = harness(VerifiedFrameTracker, { bitmapDelay: 181 });
  try {
    h.video.present(0);
    await h.run(200);
    assert.equal(h.posts.length, 0);
    assert.equal(h.tracker.frameBusy, false);
    assert.equal(h.samples.at(-1).kind, 'expired-before-post');
    assert.ok(h.frames.every(f => f.closed));
    assert.ok(h.bitmaps.every(f => f.closed));
  } finally { h.cleanup(); }
});

test('stop during bitmap conversion closes snapshot, cancels callback, and never posts late output', async () => {
  const h = harness(VerifiedFrameTracker, { bitmapDelay: 42 });
  try {
    h.video.present(0);
    h.later(10, () => h.tracker.stop());
    await h.run(11);
    assert.ok(h.frames.every(f => f.closed));
    assert.equal(h.video.callbacks.size, 0);
    await h.run(60);
    assert.equal(h.posts.length, 0);
    assert.ok(h.bitmaps.every(f => f.closed));
    assert.equal(h.tracker.frameBusy, false);
  } finally { h.cleanup(); }
});

test('post failure releases the immutable snapshot and derived bitmap', async () => {
  const h = harness(VerifiedFrameTracker, { postThrows: true });
  try {
    h.video.present(0);
    await h.run(20);
    assert.equal(h.posts.length, 0);
    assert.equal(h.tracker.frameBusy, false);
    assert.ok(h.frames.every(f => f.closed));
    assert.ok(h.bitmaps.every(f => f.closed));
    assert.match(h.status.at(-1).message, /injected post failure/);
  } finally { h.cleanup(); }
});

test('60 Hz camera and fast worker obey 30 posts per rolling second and 25 ms floor', async () => {
  const h = harness(VerifiedFrameTracker, { serviceMs: 3, bitmapDelay: 2 });
  try {
    for (let i = 0; i < 600; i++) h.video.present(i * 1000 / 60);
    await h.run(10000);
    assert.equal(h.maxActive, 1);
    assert.equal(new Set(h.posts.map(p => p.sourceUs)).size, h.posts.length);
    assert.ok(h.posts.length >= 280 && h.posts.length <= 300);
    for (let i = 1; i < h.posts.length; i++) {
      assert.ok(h.posts[i].at - h.posts[i - 1].at >= 25);
      assert.ok(h.posts.filter(p => p.at > h.posts[i].at - 1000 && p.at <= h.posts[i].at).length <= 30);
    }
  } finally { h.cleanup(); }
});

test('late bitmap from an old generation cannot release or feed the replacement worker', async () => {
  const h = harness(VerifiedFrameTracker, { bitmapDelay: 42 });
  try {
    h.video.present(0);
    let newPosts = 0;
    h.later(10, () => {
      h.tracker.stop();
      h.tracker.running = true;
      h.tracker.modelReady = true;
      h.tracker.worker = { postMessage(data) { newPosts++; data.bitmap.close(); }, terminate() {} };
      h.tracker.scheduleFrame();
    });
    h.video.present(20, 0, 0);
    await h.run(43);
    assert.equal(newPosts, 0);
    assert.equal(h.tracker.frameBusy, true);
    assert.equal(h.tracker.snapshot.frame.timestamp, 0);
    assert.equal(h.tracker.snapshot.frame.closed, false);
    await h.run(70);
    assert.equal(newPosts, 1);
    assert.equal(h.posts.length, 0);
    assert.ok(h.frames.every(f => f.closed));
    assert.ok(h.bitmaps.every(f => f.closed));
  } finally { h.cleanup(); }
});

test('wake preserves the earlier observation time of the same frame and exposes late results', async () => {
  const h = harness(VerifiedFrameTracker, { serviceMs: 150 });
  try {
    h.video.present(0);
    h.video.present(33, 33000, 33000);
    await h.run(310);
    assert.equal(h.posts.length, 2);
    assert.equal(h.posts[1].at, 150);
    assert.equal(h.posts[1].timestampMs, 33);
    assert.equal(h.results[1].diagnostics.frameToResultMs, 267);
    assert.ok(h.results[1].diagnostics.frameToResultMs > 180);
  } finally { h.cleanup(); }
});
