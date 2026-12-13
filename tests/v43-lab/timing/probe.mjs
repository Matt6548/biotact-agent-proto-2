// Isolated process against the real tracker after the #46 archive patch.
// The camera, bitmap and worker are stubs so failures occur deterministically.
import assert from 'node:assert/strict';
import { PoseTracker } from '../../../src/vision/pose-tracker.js';
import { balance } from './gate.mjs';

const variant = process.argv[2];
assert.ok(['diagnostic','source','bounded'].includes(variant));
let now = 1000, callback, sent = 0, bitmapFailure = false, postFailure = false;
globalThis.HTMLMediaElement = { HAVE_CURRENT_DATA: 2 };
globalThis.HTMLVideoElement = class {
  readyState = 4;
  videoWidth = 640;
  videoHeight = 480;
  requestVideoFrameCallback(fn) { callback = fn; }
  async play() {}
};
globalThis.performance = { now: () => now };
globalThis.qa = {decisions:[]};
const sizes = [];
globalThis.createImageBitmap = async (input, options) => {
  sizes.push(options);
  if (bitmapFailure) throw Error('bitmap failure');
  return {close() {}};
};
const worker = {
  postMessage(msg) {
    if (msg.type !== 'frame') return;
    if (postFailure) throw Error('post failure');
    sent++;
  },
  terminate() {},
};
Object.defineProperty(globalThis.navigator, 'mediaDevices', {
  value: {getUserMedia: async () => ({getTracks: () => []})},
});
const tracker = new PoseTracker({video:new HTMLVideoElement(), workerFactory:()=>worker});
await tracker.start();
async function go(t, kind) {
  now = t;
  await callback(t, {mediaTime:t/1000});
  assert.equal(qa.decisions.at(-1).kind,kind);
}
await go(1000,'notReady');
tracker.handleWorkerMessage({type:'ready'});
await go(1100,'sent');
await go(1110,'busyEarly');
await go(1150,'busyDue');
tracker.handleWorkerMessage({type:'result'});
await go(1200,'sent');
tracker.handleWorkerMessage({type:'result'});
await go(1210,'idleEarly');
bitmapFailure = true;
await go(1300,'error');
bitmapFailure = false;
postFailure = true;
await go(1400,'error');
postFailure = false;
await go(1500,'sent');
assert.equal(sent,3);
tracker.stop();
await go(1600,'notReady');
const result = balance(qa.decisions);
assert.deepEqual(result, {
  inputs:10, idleEarly:1, busyDue:1, busyEarly:1, notReady:2,
  error:2, sent:3, classified:10, balanced:true,
});
assert.equal(sizes.length,5);
for (const size of sizes) {
  assert.deepEqual(size, variant === 'bounded'
    ? {resizeWidth:384,resizeHeight:288,resizeQuality:'medium'} : undefined);
}
console.log('V43_PROBE '+JSON.stringify({variant,...result}));
