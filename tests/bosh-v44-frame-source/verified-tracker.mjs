import { PoseTracker } from '../../src/vision/pose-tracker.js';
import { boundedInputSize } from '../../src/vision/input-size.js';

// LAB ONLY. This module is never imported by src/ or the production bundle.
// Keep only the most recent notification while the worker is busy. At release,
// take a NEW immutable snapshot, using its own timestamp as the identity. There
// is no queued bitmap, saved VideoFrame, polling loop or catch-up burst.
export class VerifiedFrameTracker extends PoseTracker {
  constructor({ wakeOnResult = false, onCapture = null, inspectFrame = null, ...options }) {
    super({ ...options, sourcePacing: true, alignFramePacing: false });
    this.wakeOnResult = wakeOnResult;
    this.onCapture = onCapture;
    this.inspectFrame = inspectFrame;
    this.latestNotification = null;
    this.lastNotificationUs = -Infinity;
    this.lastPostedFrameUs = -Infinity;
    this.posts = [];
    this.callbackId = null;
    this.snapshot = null;
  }

  stop() {
    if (this.callbackId !== null) this.video?.cancelVideoFrameCallback?.(this.callbackId);
    this.callbackId = null;
    this.snapshot?.frame.close();
    this.snapshot = null;
    this.latestNotification = null;
    this.lastNotificationUs = -Infinity;
    this.lastPostedFrameUs = -Infinity;
    this.posts = [];
    super.stop();
  }

  canPost(now) {
    while (this.posts.length && now - this.posts[0] >= 1000) this.posts.shift();
    return this.posts.length < 30 && (!this.posts.length || now - this.posts.at(-1) >= 25);
  }

  handleWorkerMessage(data) {
    super.handleWorkerMessage(data);
    if (this.wakeOnResult && (data.type === 'result' || data.type === 'detect-error')) {
      void this.capture('release', this.latestNotification);
    }
  }

  scheduleFrame() {
    if (!this.running) return;
    if (typeof VideoFrame !== 'function' || typeof this.video.requestVideoFrameCallback !== 'function') {
      throw new Error('This isolated experiment requires VideoFrame and requestVideoFrameCallback');
    }
    const generation = this.generation;
    this.callbackId = this.video.requestVideoFrameCallback((_, metadata) => {
      if (!this.running || generation !== this.generation) return;
      this.callbackId = null;
      this.scheduleFrame();
      const notifiedAt = performance.now();
      const mediaUs = Math.round(metadata.mediaTime * 1e6);
      if (!Number.isSafeInteger(mediaUs) || mediaUs < 0 || mediaUs <= this.lastNotificationUs) return;
      this.lastNotificationUs = mediaUs;
      this.latestNotification = { mediaUs, notifiedAt };
      if (this.frameBusy) {
        this.busySkipTimes.push(notifiedAt);
        this.pruneWindow(this.busySkipTimes, notifiedAt);
      } else {
        void this.capture('callback', this.latestNotification);
      }
    });
  }

  async capture(trigger, notification) {
    const now = performance.now();
    if (!this.running || !this.modelReady || !this.worker || this.frameBusy ||
        this.video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !notification ||
        now - notification.notifiedAt > 180 || !this.canPost(now)) return;

    const generation = this.generation;
    const worker = this.worker;
    this.frameBusy = true;
    let frame, bitmap, posted = false;
    try {
      // Do not override timestamp. The constructor snapshots the actual current
      // video frame and retains that frame's original presentation timestamp.
      frame = new VideoFrame(this.video);
      this.snapshot = { generation, frame };
      const sourceUs = frame.timestamp;
      const captureAt = now;
      // A retained notification is an earlier observation of this exact frame.
      // Preserve its age instead of making it fresh again at worker release.
      // A newer snapshot has not been observed by that callback, so the current
      // snapshot operation is its first known observation in this controller.
      const timestampMs = Math.abs(sourceUs - notification.mediaUs) <= 1
        ? notification.notifiedAt : captureAt;
      const sample = { trigger, sourceUs, notifiedMediaUs: notification.mediaUs,
        notifiedAt: notification.notifiedAt, captureAt, timestampMs };
      if (!Number.isSafeInteger(sourceUs) || sourceUs < 0 || sourceUs <= this.lastPostedFrameUs) {
        this.onCapture?.({ ...sample, kind: 'duplicate-or-invalid' });
        this.frameBusy = false;
        return;
      }
      // A callback may refer to a frame that is not yet the current snapshot.
      // It may also be late, in which case a NEWER snapshot is valid and keeps
      // its own identity. Do not relabel either case with callback mediaTime.
      if (sourceUs + 1 < notification.mediaUs) {
        this.onCapture?.({ ...sample, kind: 'older-than-notification' });
        this.frameBusy = false;
        return;
      }
      const expected = this.inspectFrame?.(frame);
      const size = boundedInputSize(frame.displayWidth, frame.displayHeight, this.maxInputEdge);
      bitmap = size ? await createImageBitmap(frame, size) : await createImageBitmap(frame);
      if (!this.running || generation !== this.generation || worker !== this.worker) {
        bitmap.close();
        bitmap = null;
        return;
      }
      const postAt = performance.now();
      if (postAt - timestampMs > 180 || !this.canPost(postAt)) {
        this.onCapture?.({ ...sample, kind: 'expired-before-post', postAt });
        bitmap.close();
        bitmap = null;
        this.frameBusy = false;
        return;
      }
      worker.postMessage({ type: 'frame', bitmap, timestampMs, sourceTimestampUs: sourceUs }, [bitmap]);
      posted = true;
      bitmap = null;
      this.posts.push(postAt);
      this.lastSentAt = captureAt;
      this.lastPostedFrameUs = sourceUs;
      if (this.latestNotification?.mediaUs <= sourceUs + 1) this.latestNotification = null;
      this.onCapture?.({ ...sample, postAt, expected, kind: 'sent' });
    } catch (error) {
      bitmap?.close?.();
      if (generation !== this.generation) return;
      if (!posted) this.frameBusy = false;
      if (this.running) this.onStatus?.({ state: 'error', message: String(error?.message || error) });
    } finally {
      frame?.close();
      if (this.snapshot?.frame === frame) this.snapshot = null;
    }
  }
}
