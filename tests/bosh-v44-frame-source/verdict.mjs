// Report verification only. This module does not capture or schedule frames.
export function summarizeFramePairs(captures, replies) {
  const sent = captures.filter(row => row.kind === 'sent');
  const bySource = new Map(sent.map(row => [row.sourceUs, row]));
  const linked = replies.filter(row => Number.isSafeInteger(row.frameProbe?.sourceUs) && bySource.has(row.frameProbe.sourceUs));
  const ids = replies.filter(row => Number.isSafeInteger(row.frameProbe?.sourceUs)).map(row => row.frameProbe.sourceUs);
  const marker = value => Number.isSafeInteger(value) && value >= 0 && value <= 0xffffff;
  const mismatches = linked.filter(row => {
    const expected = bySource.get(row.frameProbe.sourceUs).expected;
    return !marker(expected) || !marker(row.frameProbe.pixel) || row.frameProbe.pixel !== expected;
  });
  return {
    posts: sent.length,
    totalReplies: replies.length,
    verifiedImagePairs: linked.length,
    unpairedReplies: replies.length - linked.length,
    duplicateReplySourceTimestamps: ids.length - new Set(ids).size,
    duplicateSourceTimestamps: sent.length - bySource.size,
    pixelTimestampMismatches: mismatches.length,
  };
}

export function frameIdentityVerdict(rows, pageErrors = []) {
  const failures = [];
  if (!Array.isArray(rows) || !rows.length) failures.push({ mode: null, reasons: ['no-result-rows'] });
  if (!Array.isArray(pageErrors) || pageErrors.length) failures.push({ mode: null, reasons: ['page-errors'], errors: pageErrors });
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || typeof row !== 'object') {
      failures.push({ mode: null, reasons: ['invalid-result-row'] });
      continue;
    }
    const reasons = [];
    const counts = ['posts', 'replies', 'totalReplies', 'verifiedImagePairs', 'unpairedReplies',
      'duplicateReplySourceTimestamps', 'duplicateSourceTimestamps', 'pixelTimestampMismatches',
      'overlap', 'terminatingInFlight', 'repliesAfterStop', 'peakPostsInRollingSecond'];
    for (const key of counts) {
      if (!Number.isSafeInteger(row[key]) || row[key] < 0) reasons.push('invalid-or-missing-' + key);
    }
    if (!(row.posts > 0)) reasons.push('no-posts');
    if (!(row.replies > 0)) reasons.push('no-active-replies');
    if (!(row.verifiedImagePairs > 0)) reasons.push('no-verified-image-pairs');
    if (row.unpairedReplies !== 0) reasons.push('unpaired-replies');
    if (row.duplicateReplySourceTimestamps !== 0) reasons.push('duplicate-replies');
    if (row.totalReplies !== row.verifiedImagePairs + row.unpairedReplies) reasons.push('reply-accounting-mismatch');
    if (row.replies > row.totalReplies) reasons.push('active-replies-exceed-total');
    if (row.terminatingInFlight !== 0 && row.terminatingInFlight !== 1) reasons.push('invalid-terminating-in-flight');
    if (row.posts !== row.verifiedImagePairs + row.terminatingInFlight) reasons.push('post-reply-balance-mismatch');
    if (row.repliesAfterStop !== 0) reasons.push('replies-after-stop');
    if (row.pixelTimestampMismatches !== 0) reasons.push('marker-mismatch');
    if (row.duplicateSourceTimestamps !== 0) reasons.push('duplicate-posts');
    if (row.overlap !== 0) reasons.push('overlapping-requests');
    if (row.dimensionsMatch !== true) reasons.push('dimensions-mismatch');
    if (!(row.peakPostsInRollingSecond >= 1 && row.peakPostsInRollingSecond <= 30)) reasons.push('rolling-post-cap');
    if (row.posts > 1 && !(Number.isFinite(row.minPostGapMs) && row.minPostGapMs >= 25)) reasons.push('post-gap');
    if (row.streamStopped !== true) reasons.push('stream-not-stopped');
    if (!Array.isArray(row.errors) || row.errors.length) reasons.push('runtime-errors');
    if (reasons.length) failures.push({ mode: row.mode ?? null, reasons });
  }
  return { captureIdentityPass: failures.length === 0, failures, realModelTested: false, performanceAcceptance: 'not assessed' };
}
