// Lab only. A sliding cap on real post times, independent of video time.
// A single 25 ms floor rejects tightly bunched callbacks. No accumulated credit,
// no callbacks scheduled by the gate and no pending image or delivery timer.
export class SourceGate {
  posts = [];
  latest = -Infinity;
  due(mediaMs, now) {
    if (!Number.isFinite(mediaMs) || mediaMs < 0 || mediaMs <= this.latest)
      return false;
    this.latest = mediaMs; // consume even on busy callbacks
    while (this.posts.length && now - this.posts[0] >= 1000)
      this.posts.shift();
    return this.posts.length < 30 &&
      (!this.posts.length || now - this.posts.at(-1) >= 25);
  }
  sent(at) { this.posts.push(at); }
}

export const outcomes = [
  'idleEarly', 'busyDue', 'busyEarly', 'notReady', 'error', 'sent',
];

export function outcome(ready, due, busy) {
  if (!ready) return 'notReady';
  if (!due) return busy ? 'busyEarly' : 'idleEarly';
  return busy ? 'busyDue' : 'pending';
}

export function balance(rows) {
  const counts = Object.fromEntries(outcomes.map(k => [k, 0]));
  for (const row of rows) if (Object.hasOwn(counts, row.kind)) counts[row.kind]++;
  const total = Object.values(counts).reduce((a,b) => a+b, 0);
  return { inputs: rows.length, ...counts, classified: total, balanced: rows.length === total };
}

// The V4.2 lab deliberately excludes the left end. Keep the product's closed
// window separate even at the exact millisecond.
export function windowCounts(tracker, stamps, now) {
  const live = stamps.filter(t => t <= now);
  tracker.pruneWindow(live, now);
  return { live: live.length, lab: stamps.filter(t => t <= now && t > now-1000).length };
}

// Validate every completed bitmap, including warmup, blank and reacquisition.
// Dimensions come from Chromium's returned ImageBitmap, never from options.
export function bitmapSizes(bitmaps, variant) {
  const expected = variant === 'bounded' ? '384x288' : '640x480';
  const sizes = {};
  for (const {w,h} of bitmaps) {
    const key = w + 'x' + h;
    sizes[key] = (sizes[key] ?? 0) + 1;
  }
  return {expected, sizes, count:bitmaps.length,
    pass:bitmaps.length > 0 && sizes[expected] === bitmaps.length};
}
