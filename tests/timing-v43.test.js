import test from 'node:test';
import assert from 'node:assert/strict';
import { PoseTracker } from '../src/vision/pose-tracker.js';
import { SourceGate, outcome, balance, windowCounts, bitmapSizes } from './v43-lab/timing/gate.mjs';

test('V4.3 | same 20 timestamps at 999.99, 1000, 1000.01 ms, retain both conventions', () => {
  const tracker = new PoseTracker({});
  const stamps = Array.from({ length: 20 }, (_,i) => i*50);
  assert.deepEqual([999.99, 1000, 1000.01].map(t => windowCounts(tracker, stamps, t)),
    [{live:20,lab:20}, {live:20,lab:19}, {live:19,lab:19}]);
});
test('V4.3 | callbacks have exclusive terminal outcomes, pending cannot pass', () => {
  const pairs = [[false,true,false],[true,true,false],[true,false,false],[true,true,true],[true,false,true]];
  assert.deepEqual(pairs.map(p => outcome(...p)), ['notReady','pending','idleEarly','busyDue','busyEarly']);
  const rows = ['notReady','error','idleEarly','busyDue','busyEarly','sent'].map(kind => ({kind}));
  assert.equal(balance(rows).balanced, true);
  assert.equal(balance([...rows,{kind:'pending'}]).balanced, false);
});
test('V4.3 | no stale retry, repeated source stamp, burst after stall or >30 posts in (t-1000,t]', () => {
  const gate = new SourceGate();
  assert.equal(gate.due(NaN, 0), false);
  assert.equal(gate.due(10, 10), true); // busy, no send
  assert.equal(gate.due(10, 100), false);
  assert.equal(gate.due(9, 100), false);
  const posts = [];
  for (let t = 200; t < 6200; t += 2) {
    if (t >= 2200 && t < 4200) continue;
    if (!gate.due(t, t)) continue;
    const post = t + 1;
    gate.sent(post);
    assert.ok(!posts.length || post-posts.at(-1) >= 25);
    posts.push(post);
    assert.ok(posts.filter(p => p > post-1000).length <= 30);
  }
  assert.equal(posts.length, 120);
});
test('V4.3 | regular 30 Hz source across 65 s with bounded callback jitter', () => {
  const gate = new SourceGate();
  let sent = 0;
  for (let i = 0; i < 1950; i++) {
    const media = i * 1000 / 30, t = media + (i % 3)*0.5;
    if (!gate.due(media, t)) continue;
    gate.sent(t + .1);
    sent++;
  }
  assert.ok(sent >= 20*65 && sent <= 30*65);
});
test('V4.3 | require actual bitmap dimensions on every frame of every arm', () => {
  const full = {w:640,h:480}, small = {w:384,h:288};
  for (const variant of ['control','diagnostic','source','bounded']) {
    const expected = variant === 'bounded' ? small : full;
    const other = variant === 'bounded' ? full : small;
    assert.equal(bitmapSizes([expected,expected],variant).pass,true);
    assert.equal(bitmapSizes([],variant).pass,false);
    assert.equal(bitmapSizes([expected,other],variant).pass,false);
    assert.equal(bitmapSizes([{w:expected.h,h:expected.w}],variant).pass,false);
  }
});
