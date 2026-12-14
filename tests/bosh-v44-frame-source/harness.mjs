import { VerifiedFrameTracker } from './verified-tracker.mjs';
import { summarizeFramePairs } from './verdict.mjs';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const quantile = (values, q) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.ceil(q * sorted.length) - 1] : null;
};

async function run(mode, durationMs = 15000, loadMs = 8) {
  const c = document.createElement('canvas'); c.width = 640; c.height = 480;
  const ctx = c.getContext('2d', { alpha: false });
  let id = 0;
  const draw = () => {
    id++;
    ctx.fillStyle = `rgb(${id & 255},${(id >>> 8) & 255},${(id >>> 16) & 255})`;
    ctx.fillRect(0, 0, 640, 480);
  };
  draw();
  const sourceTimer = setInterval(draw, 1000 / 30);
  const stream = c.captureStream(30);
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.width = 640; video.height = 480;
  video.srcObject = stream;
  document.body.append(video);
  await video.play();
  const tap = new OffscreenCanvas(1, 1);
  const tapCtx = tap.getContext('2d', { willReadFrequently: true });
  const captures = [], replies = [], errors = [];
  const tracker = new VerifiedFrameTracker({ video, wakeOnResult: mode === 'verified-wake',
    inspectFrame(frame) {
      tapCtx.drawImage(frame, 0, 0, 1, 1, 0, 0, 1, 1);
      const rgba = tapCtx.getImageData(0, 0, 1, 1).data;
      return rgba[0] | (rgba[1] << 8) | (rgba[2] << 16);
    },
    onCapture(row) { captures.push(row); },
    onResult(row) { replies.push({ receivedAt: performance.now(), ...row }); },
    onStatus(row) { if (row.state === 'error') errors.push(row.message); },
  });
  const worker = new Worker(new URL('./delay-worker.js', import.meta.url), { type: 'module' });
  tracker.worker = worker;
  tracker.stream = stream;
  tracker.running = true;
  worker.onmessage = ({ data }) => tracker.handleWorkerMessage(data);
  worker.onerror = error => errors.push(error.message);
  worker.postMessage({ type: 'init' });
  tracker.scheduleFrame();
  let loadTimer;
  if (loadMs) loadTimer = setInterval(() => {
    const start = performance.now(); while (performance.now() - start < loadMs) {}
  }, 33);
  // Keep warm-up explicit and identical. There is no real model in this test.
  await wait(1000);
  const start = performance.now();
  await wait(durationMs);
  const end = performance.now();
  // A pending bitmap preparation has not posted a request. Count only the
  // controller's posted request awaiting a result when stop terminates it.
  const terminatingInFlight = Number(tracker.frameBusy && !tracker.snapshot);
  const replyCountAtStop = replies.length;
  tracker.stop();
  clearInterval(sourceTimer); clearInterval(loadTimer);
  video.remove();
  await wait(100);
  const sent = captures.filter(x => x.kind === 'sent');
  const active = replies.filter(x => x.receivedAt >= start && x.receivedAt < end);
  const pairing = summarizeFramePairs(captures, replies);
  const postTimes = sent.map(x => x.postAt);
  const peak = Math.max(0, ...postTimes.map(t => postTimes.filter(p => p > t - 1000 && p <= t).length));
  const minGap = postTimes.length > 1 ? Math.min(...postTimes.slice(1).map((t, i) => t - postTimes[i])) : null;
  const age = active.map(x => x.receivedAt - x.timestampMs);
  const out = {
    mode, durationMs: end - start, requestedDurationMs: durationMs, loadMs,
    source: 'canvas640x480@30', worker: '38 ms timer, NOT Pose inference', warmUpMs: 1000,
    replies: active.length, hz: active.length * 1000 / (end - start),
    captureToReplyP95Ms: quantile(age, .95), lateReplies: age.filter(x => x > 180).length,
    ...pairing, terminatingInFlight, repliesAfterStop: replies.length - replyCountAtStop,
    overlap: replies.filter(x => x.frameProbe?.overlap).length,
    dimensionsMatch: replies.every(x => x.frameProbe?.width === 640 && x.frameProbe?.height === 480),
    peakPostsInRollingSecond: peak, minPostGapMs: minGap,
    callbackNewerSnapshot: sent.filter(x => x.sourceUs > x.notifiedMediaUs + 1).length,
    rejectedOlderSnapshot: captures.filter(x => x.kind === 'older-than-notification').length,
    rejectedRepeatedSnapshot: captures.filter(x => x.kind === 'duplicate-or-invalid').length,
    wakePosts: sent.filter(x => x.trigger === 'release').length,
    errors, perSecond: Array.from({ length: Math.floor(durationMs / 1000) }, (_, i) =>
      active.filter(x => x.receivedAt >= start + i * 1000 && x.receivedAt < start + (i + 1) * 1000).length),
    streamStopped: stream.getTracks().every(t => t.readyState === 'ended'),
  };
  // Timing and integer identifiers only. No media or pose coordinates returned.
  return out;
}

window.frameSourceLab = { run };
