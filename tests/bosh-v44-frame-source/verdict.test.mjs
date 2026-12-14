import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeFramePairs, frameIdentityVerdict } from './verdict.mjs';

const capture = (sourceUs, expected) => ({ kind: 'sent', sourceUs, expected });
const reply = (sourceUs, pixel) => ({ frameProbe: { sourceUs, pixel } });
function row(captures = [capture(10, 1), capture(20, 2)], replies = [reply(10, 1), reply(20, 2)], overrides = {}) {
  return { mode: 'test', replies: replies.length, ...summarizeFramePairs(captures, replies),
    terminatingInFlight: 0, repliesAfterStop: 0, overlap: 0, dimensionsMatch: true,
    peakPostsInRollingSecond: Math.min(captures.length, 30), minPostGapMs: captures.length > 1 ? 33 : null,
    streamStopped: true, errors: [], ...overrides };
}
const reasons = result => result.failures.flatMap(f => f.reasons);

test('identity verdict accepts completed pairs or exactly one terminated outstanding post', () => {
  assert.equal(frameIdentityVerdict([row()]).captureIdentityPass, true);
  const pending = row([capture(10, 1), capture(20, 2)], [reply(10, 1)], { terminatingInFlight: 1 });
  assert.equal(frameIdentityVerdict([pending]).captureIdentityPass, true);
});

test('empty runs, zero active replies and zero verified pairs cannot pass', () => {
  for (const rows of [[], null, [null], [row([], [])], [row(undefined, undefined, { replies: 0 })],
    [row([capture(10, 1)], [], { terminatingInFlight: 1 })]]) {
    assert.equal(frameIdentityVerdict(rows).captureIdentityPass, false);
  }
  const empty = frameIdentityVerdict([row([], [])]);
  assert.ok(reasons(empty).includes('no-posts'));
  assert.ok(reasons(empty).includes('no-active-replies'));
  assert.ok(reasons(empty).includes('no-verified-image-pairs'));
});

test('an unpaired response remains visible alongside a valid pair', () => {
  const unknown = row([capture(10, 1)], [reply(10, 1), reply(99, 9)]);
  assert.equal(unknown.totalReplies, 2);
  assert.equal(unknown.verifiedImagePairs, 1);
  assert.equal(unknown.unpairedReplies, 1);
  assert.ok(reasons(frameIdentityVerdict([unknown])).includes('unpaired-replies'));
  const missing = row([capture(10, 1)], [reply(10, 1), {}]);
  assert.equal(missing.unpairedReplies, 1);
  assert.equal(frameIdentityVerdict([missing]).captureIdentityPass, false);
});

test('a duplicate reply cannot cover a missing reply for another post', () => {
  const duplicate = row([capture(10, 1), capture(20, 2)], [reply(10, 1), reply(10, 1)]);
  assert.equal(duplicate.posts, duplicate.verifiedImagePairs);
  assert.equal(duplicate.duplicateReplySourceTimestamps, 1);
  assert.ok(reasons(frameIdentityVerdict([duplicate])).includes('duplicate-replies'));
});

test('post/reply balance and the single terminating request are independently required', () => {
  const unaccounted = row([capture(10, 1), capture(20, 2)], [reply(10, 1)]);
  assert.ok(reasons(frameIdentityVerdict([unaccounted])).includes('post-reply-balance-mismatch'));
  const twoPending = row([capture(10, 1), capture(20, 2), capture(30, 3)], [reply(10, 1)], { terminatingInFlight: 2 });
  assert.ok(reasons(frameIdentityVerdict([twoPending])).includes('invalid-terminating-in-flight'));
});

test('old reports without accounting fields are not silently reclassified as passing', () => {
  const legacy = row();
  for (const key of ['totalReplies', 'unpairedReplies', 'duplicateReplySourceTimestamps', 'terminatingInFlight']) delete legacy[key];
  assert.equal(frameIdentityVerdict([legacy]).captureIdentityPass, false);
  assert.ok(reasons(frameIdentityVerdict([legacy])).includes('invalid-or-missing-totalReplies'));
});

test('markers must exist and agree, and responses after stop must fail', () => {
  const missingMarker = row([capture(10, undefined)], [reply(10, undefined)]);
  assert.equal(missingMarker.pixelTimestampMismatches, 1);
  assert.ok(reasons(frameIdentityVerdict([missingMarker])).includes('marker-mismatch'));
  assert.ok(reasons(frameIdentityVerdict([row(undefined, undefined, { repliesAfterStop: 1 })])).includes('replies-after-stop'));
});

test('prior identity, disposal, rate and error predicates remain enforced', () => {
  for (const override of [{ duplicateSourceTimestamps: 1 }, { overlap: 1 }, { dimensionsMatch: false },
    { peakPostsInRollingSecond: 31 }, { minPostGapMs: 24 }, { streamStopped: false }, { errors: ['injected'] }]) {
    assert.equal(frameIdentityVerdict([row(undefined, undefined, override)]).captureIdentityPass, false);
  }
  assert.equal(frameIdentityVerdict([row()], ['page failure']).captureIdentityPass, false);
});
