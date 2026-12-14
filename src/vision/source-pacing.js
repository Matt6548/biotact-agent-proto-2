// A sliding cap on real post times, independent of video time.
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
