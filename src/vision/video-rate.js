// Presentation rate in the browser, independent of the Pose worker. The
// compositor counter includes frames that did not get their own JS callback.
// Never substitute the track's configured FPS, a display refresh rate or Pose Hz.
export class VideoRate {
  fps = null;
  start = null;
  last = null;

  observe(metadata) {
    const frames = metadata?.presentedFrames;
    const ms = metadata?.presentationTime;
    if (!Number.isSafeInteger(frames) || frames < 0 || !Number.isFinite(ms)) {
      this.start = this.last = this.fps = null;
      return;
    }
    if (this.last && frames === this.last.frames && ms === this.last.ms) return;
    const sample = {frames, ms};
    if (!this.last || frames <= this.last.frames || ms <= this.last.ms || ms-this.last.ms > 500) {
      this.start = sample;
      this.fps = null;
    } else if (ms-this.start.ms >= 1000) {
      this.fps = Math.round(1000 * (frames-this.start.frames) / (ms-this.start.ms));
      this.start = sample;
    }
    this.last = sample;
  }
}
