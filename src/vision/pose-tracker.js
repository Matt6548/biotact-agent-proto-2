import {boundedInputSize} from './input-size.js';
import { PoseDelivery } from "./pose-delivery.js";
// Anchor the studio's sampling clock to deadlines, so late camera callbacks do not
// shift every later deadline. Missed periods never accumulate a burst of work.
export function nextSampleDeadline(previous, now, interval) {
  if (previous === null || now - previous >= interval) return now + interval;
  return previous + interval;
}

export class PoseTracker {
  constructor({ video, onResult, onStatus, workerFactory = null, workerInit = {}, maxInputEdge = null,
    alignFramePacing = false, guardPoseResults = false }) {
    this.video = video;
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
    // Independent of scheduling. The injected worker has its own protocol.
    this.delivery = guardPoseResults && workerFactory === null ? new PoseDelivery() : null;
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
        width: { ideal: 1280 },
        height: { ideal: 720 },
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
    this.nextDue = null;
    this.delivery?.reset();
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

  pruneWindow(values, now, exclusiveStart = false) {
    while (values.length && (exclusiveStart ? now - values[0] >= 1000 : now - values[0] > 1000)) values.shift();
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
      const now = performance.now();
      const rejection = this.delivery?.receive(data, now) ?? null;
      if (rejection !== "unexpected") this.frameBusy = false;
      if(data.delegateChanged&&data.delegate==="CPU"){
        this.delegate="CPU";
        this.frameTimes=[];
        this.busySkipTimes=[];
        // Empty transition frame resets the hand analyzer in onResult below.
        this.onStatus?.({state:"ready",mode:"hands",delegate:"CPU",
          message:"Hand model ready · CPU",fallback:"slow-gpu",
          initMs:Number.isFinite(data.switchInitMs)?data.switchInitMs:null});
      }
      if (!rejection) this.frameTimes.push(now);
      this.pruneWindow(this.frameTimes, now, !!this.delivery);
      this.pruneWindow(this.busySkipTimes, now);

      this.onResult?.({
        ...data,
        // No usable sample time. Both analyzers must see loss, including in the
        // studio where an old finite timestamp would bypass StudioInput.read.
        ...(rejection ? { landmarks: null, worldLandmarks: null, timestampMs: NaN } : {}),
        fps: this.frameTimes.length,
        diagnostics: {
          ...(this.delivery ? { poseRejection: rejection } : {}),
          inferenceMs: Number.isFinite(data.inferenceMs) ? data.inferenceMs : null,
          frameToResultMs: Number.isFinite(data.timestampMs) ? Math.max(0,now-data.timestampMs) : null,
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
      this.delivery?.reset();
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
      const videoReady = this.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
      const due = this.alignFramePacing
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
          try {
            const mediaTime = this.delivery ? metadata?.mediaTime ?? this.video.currentTime : null;
            const size=boundedInputSize(this.video.videoWidth,this.video.videoHeight,this.maxInputEdge);
            const bitmap = size ? await createImageBitmap(this.video,size) : await createImageBitmap(this.video);
            if (!this.running || generation!==this.generation || !this.worker) {
              bitmap.close?.();
              return;
            }
            const frame = { type: "frame", bitmap, timestampMs: now };
            if (this.delivery) frame.requestId = this.delivery.send(now, mediaTime);
            try {
              this.worker.postMessage(frame, [bitmap]);
            } catch (error) {
              bitmap.close?.();
              this.delivery?.reset();
              throw error;
            }
          } catch (error) {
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
