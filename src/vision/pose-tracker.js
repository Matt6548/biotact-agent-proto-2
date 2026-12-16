import { VideoRate } from "./video-rate.js";
import { SourceGate } from './source-pacing.js';
import {boundedInputSize} from './input-size.js';
// Anchor the studio's sampling clock to deadlines, so late camera callbacks do not
// shift every later deadline. Missed periods never accumulate a burst of work.
export function nextSampleDeadline(previous, now, interval) {
  if (previous === null || now - previous >= interval) return now + interval;
  return previous + interval;
}

export class PoseTracker {
  constructor({ video, onResult, onStatus, workerFactory = null, workerInit = {}, maxInputEdge = null, alignFramePacing = false, sourcePacing = false, compactVideo = false }) {
    this.video = video;
    this.compactVideo = compactVideo;
    this.videoRate = new VideoRate();
    this.onResult = onResult;
    this.onStatus = onStatus;
    // Keep the existing Pose worker as the default. An opt-in hand worker can
    // reuse the same camera lifecycle without opening a second stream.
    this.workerFactory = workerFactory ?? (() => new Worker(new URL("./pose-worker.js", import.meta.url), { type: "module" }));
    this.workerInit = workerInit;
    this.maxInputEdge = maxInputEdge;
    this.worker = null;
    this.stream = null;
    this.running = false;
    this.frameBusy = false;
    this.lastSentAt = 0;
    this.minFrameIntervalMs = 1000 / 30;
    this.alignFramePacing = alignFramePacing;
    this.sourceClock = sourcePacing ? new SourceGate() : null;
    this.nextDue = null;
    this.frameTimes = [];
    this.busySkipTimes = [];
    this.delegate = null;
    this.modelReady = false;
    this.generation = 0;
  }

  async start() {
    if (this.running || this.stream) throw new Error("Camera is already active.");
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Camera API is unavailable in this browser.");
    }

    const generation = ++this.generation;
    this.onStatus?.({ state: "starting", message: "Запрашиваем доступ к камере…" });
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: "user",
        width: { ideal: this.compactVideo ? 640 : 1280 },
        height: { ideal: this.compactVideo ? 360 : 720 },
        frameRate: { ideal: 30, max: 60 },
      },
    });
    if (generation !== this.generation) {
      stream.getTracks().forEach((track) => track.stop());
      throw new DOMException("Camera request cancelled", "AbortError");
    }

    this.stream = stream;
    try {
      this.video.srcObject = stream;
      await this.video.play();
    } catch (error) {
      if (generation === this.generation) this.stop();
      throw error;
    }
    if (generation !== this.generation) throw new DOMException("Camera request cancelled", "AbortError");

    // The video can already be visible while the heavier on-device pose model
    // is still loading. Keep these two states distinct in the UI.
    this.onStatus?.({ state: "loading", message: "Камера включена · загружаем распознавание…" });

    try {
      this.worker = this.workerFactory();
      const worker=this.worker;
      this.worker.onmessage = (event) => {
        if (generation===this.generation && this.worker===worker) this.handleWorkerMessage(event.data);
      };
      this.worker.onerror = (event) => {
        if (generation===this.generation && this.worker===worker) this.onStatus?.({ state: "error", message: event.message || "Vision worker failed." });
      };
      this.worker.postMessage({ ...this.workerInit, type: "init" });
    } catch (error) {
      this.stop();
      throw error;
    }

    this.running = true;
    this.scheduleFrame();
  }

  stop() {
    this.generation += 1;
    this.running = false;
    this.worker?.terminate();
    this.worker = null;
    const stream=this.stream;
    stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.videoRate = new VideoRate();
    if (this.sourceClock) this.sourceClock = new SourceGate();
    this.nextDue = null;
    // A late stop from an older controller must not detach a replacement stream.
    if (stream && this.video?.srcObject===stream) this.video.srcObject = null;
    this.frameBusy = false;
    this.lastSentAt = 0;
    this.frameTimes = [];
    this.busySkipTimes = [];
    this.delegate = null;
    this.modelReady = false;
    this.onStatus?.({ state: "idle", message: "Camera stopped" });
  }

  pruneWindow(values, now) {
    while (values.length && now - values[0] > 1000) values.shift();
  }

  handleWorkerMessage(data) {
    if (data.type === "ready") {
      this.delegate = data.delegate || "unknown";
      this.modelReady = true;
      this.onStatus?.({
        state: "ready",
        message: data.mode === "hands" ? `Hand model ready · ${this.delegate}` : `Pose model ready · ${this.delegate}`,
        delegate: this.delegate,
        mode: data.mode || "pose",
        initMs: Number.isFinite(data.initMs) ? data.initMs : null,
      });
      return;
    }

    if (data.type === "result") {
      this.frameBusy = false;
      if(data.delegateChanged&&data.delegate==="CPU"){
        this.delegate="CPU";
        this.frameTimes=[];
        this.busySkipTimes=[];
        // Empty transition frame resets the hand analyzer in onResult below.
        this.onStatus?.({state:"ready",mode:"hands",delegate:"CPU",
          message:"Hand model ready · CPU",fallback:"slow-gpu",
          initMs:Number.isFinite(data.switchInitMs)?data.switchInitMs:null});
      }
      const now = performance.now();
      this.frameTimes.push(now);
      this.pruneWindow(this.frameTimes, now);
      this.pruneWindow(this.busySkipTimes, now);

      this.onResult?.({
        ...data,
        // One receipt clock drives both the analyzer's age and the journal.
        // UI work after this callback must not change an accepted result.
        receivedAtMs: now,
        fps: this.frameTimes.length,
        diagnostics: {
          videoFps: this.videoRate.fps,
          inferenceMs: Number.isFinite(data.inferenceMs) ? data.inferenceMs : null,
          frameToResultMs: Number.isFinite(data.timestampMs) ? now-data.timestampMs : null,
          busySkipsPerSecond: this.busySkipTimes.length,
          delegate: this.delegate,
        },
      });
      return;
    }

    if (data.type === "egress-blocked") {
      this.onStatus?.({ state: "privacy-block", message: "Blocked external model request", origin: data.origin });
      return;
    }

    if (data.type === "detect-error" || data.type === "error") {
      this.frameBusy = false;
      if (data.type === "error") this.modelReady = false;
      this.onStatus?.({ state: "error", message: data.error });
    }
  }

  scheduleFrame() {
    if (!this.running) return;
    const generation=this.generation;

    const callback = async (_, metadata) => {
      if (!this.running || generation!==this.generation) return;
      const now = performance.now();
      if (this.sourceClock) this.videoRate.observe(metadata);
      const videoReady = this.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
      const due = this.sourceClock
        ? this.sourceClock.due((metadata?.mediaTime ?? this.video.currentTime) * 1000, now)
        : this.alignFramePacing
        ? this.nextDue === null || now + 2 >= this.nextDue
        : now - this.lastSentAt >= this.minFrameIntervalMs;

      if (this.worker && this.modelReady && videoReady && due) {
        if (this.frameBusy) {
          this.busySkipTimes.push(now);
          this.pruneWindow(this.busySkipTimes, now);
        } else {
          if (this.alignFramePacing) {
            this.nextDue = nextSampleDeadline(this.nextDue, now, this.minFrameIntervalMs);
          }
          this.lastSentAt = now;
          this.frameBusy = true;
          let bitmap;
          try {
            const size=boundedInputSize(this.video.videoWidth,this.video.videoHeight,this.maxInputEdge);
            bitmap = size ? await createImageBitmap(this.video,size) : await createImageBitmap(this.video);
            if (!this.running || generation!==this.generation || !this.worker) {
              bitmap.close?.();
              return;
            }
            this.worker.postMessage({ type: "frame", bitmap, timestampMs: now }, [bitmap]);
            this.sourceClock?.sent(performance.now());
          } catch (error) {
            bitmap?.close?.();
            if (generation!==this.generation) return;
            this.frameBusy = false;
            if (this.running) this.onStatus?.({ state: "error", message: String(error?.message || error) });
          }
        }
      }

      if (generation===this.generation) this.scheduleFrame();
    };

    if ("requestVideoFrameCallback" in HTMLVideoElement.prototype) {
      this.video.requestVideoFrameCallback(callback);
    } else {
      requestAnimationFrame(callback);
    }
  }
}
