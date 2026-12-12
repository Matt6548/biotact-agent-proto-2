// Optional Pose-only transport policy. Age is time since requesting a bitmap,
// independent of the analyzer's inter-sample gap and the video's media clock.
const MAX_RESULT_AGE_MS = 180;

export class PoseDelivery {
  constructor() {
    this.sequence = 0;
    this.reset();
  }

  reset() {
    this.pending = null;
    this.lastStamp = -Infinity;
    this.lastMediaTime = -Infinity;
  }

  send(stamp, mediaTime) {
    const id = ++this.sequence;
    this.pending = { id, stamp, mediaTime };
    return id;
  }

  receive({ requestId, timestampMs }, now) {
    const frame = this.pending;
    // A duplicate while the next bitmap is being captured or processed must
    // never unlock the slot owned by that new request.
    if (!frame || frame.id !== requestId) return "unexpected";
    this.pending = null;
    const { stamp, mediaTime } = frame;
    if (!Number.isFinite(stamp) || stamp < 0 || stamp > now || timestampMs !== stamp) return "invalid";
    if (stamp <= this.lastStamp) return "out-of-order";
    this.lastStamp = stamp;
    if (mediaTime != null) {
      if (!Number.isFinite(mediaTime) || mediaTime <= this.lastMediaTime) return "media-repeat";
      this.lastMediaTime = mediaTime;
    }
    if (now - stamp > MAX_RESULT_AGE_MS) return "late";
    return null;
  }
}
