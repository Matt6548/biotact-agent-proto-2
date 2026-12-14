import { LiveTrainingAnalyzer } from "../features/live-training.js";

const route = [-1, 0, 1, 0];
export const modes = ["free", "steady", "route"];
export const historyKey = "svecha.studio.sessions.v1";
const maxGapMs = 180; // Same discontinuity boundary as the default Pose analyzer.

export class StudioInput {
  constructor() {
    this.analyzer = new LiveTrainingAnalyzer({positionOnly:true});
  }

  read(frame) {
    const { quality } = this.analyzer.analyze(frame);
    if (!quality.ok || !Number.isFinite(frame.fps)) {
      const reasons = quality.reasons;
      if (reasons.includes("no-pose")) return { hint: "noPose" };
      if (reasons.includes("arm-occluded")) return { hint: "arms" };
      if (reasons.includes("poor-framing")) return { hint: "framing" };
      if (reasons.includes("low-frame-rate")) return { hint: "slow" };
      return { hint: "unclear" };
    }
    const [ls, rs, lw, rw] = [11, 12, 15, 16].map((i) => frame.landmarks[i]);
    if (
      ![ls, rs, lw, rw].every(
        (p) =>
          Number.isFinite(p?.x) &&
          Number.isFinite(p?.y) &&
          Number.isFinite(p.visibility) &&
          p.visibility >= 0.65 &&
          p.x >= 0.04 &&
          p.x <= 0.96 &&
          p.y >= 0.04 &&
          p.y <= 0.96,
      )
    )
      return { hint: "framing" };
    const span = Math.abs(ls.x - rs.x);
    if (span < 0.06) return { hint: "faceCamera" };
    // Screen-mirrored horizontal offset of the wrist midpoint in shoulder widths.
    const position = (ls.x + rs.x - lw.x - rw.x) / (2 * span);
    return { hint: "tracking", position: Math.max(-1, Math.min(1, position)) };
  }
}

export class StudioPractice {
  constructor(mode = "free") {
    if (!modes.includes(mode)) throw new RangeError("Unknown practice mode");
    this.mode = mode;
    this.validMs = 0;
    this.completed = 0;
    this.heldMs = 0;
    this.lastTime = null;
    this.previousInZone = false;
  }

  get target() {
    return this.mode === "route" ? route[this.completed % route.length] : 0;
  }

  // Adapt the exercise duration only. The acceptance region and all CV gates stay fixed.
  get goalMs() {
    return 1200 + Math.min(4, Math.floor(this.completed / 2)) * 300;
  }

  interrupt() {
    this.lastTime = null;
    this.heldMs = 0;
    this.previousInZone = false;
  }

  update(position, time) {
    if (!Number.isFinite(position) || !Number.isFinite(time)) {
      this.interrupt();
      return;
    }
    const delta = this.lastTime === null ? 0 : time - this.lastTime;
    if (delta < 0 || delta > maxGapMs) {
      this.interrupt();
      return;
    }
    this.validMs += delta;
    this.lastTime = time;
    if (this.mode === "free") return;
    const zone =
      Math.abs(position) <= 0.2
        ? 0
        : position <= -0.38
          ? -1
          : position >= 0.38
            ? 1
            : null;
    const inZone = zone === this.target;
    this.heldMs = inZone && this.previousInZone ? this.heldMs + delta : 0;
    this.previousInZone = inZone;
    if (this.heldMs >= this.goalMs) {
      this.completed += 1;
      this.heldMs = 0;
      this.previousInZone = false;
    }
  }
}

function sessionRow(row) {
  if (
    !row ||
    !modes.includes(row.mode) ||
    !Number.isSafeInteger(row.at) ||
    row.at <= 0 ||
    row.at > 8640000000000000 ||
    !Number.isSafeInteger(row.seconds) ||
    row.seconds < 1 ||
    !Number.isSafeInteger(row.completed) ||
    row.completed < 0
  )
    return null;
  return {
    at: row.at,
    mode: row.mode,
    seconds: row.seconds,
    completed: row.completed,
  };
}

export function readHistory(storage) {
  try {
    const rows = JSON.parse(storage.getItem(historyKey) || "[]");
    return Array.isArray(rows)
      ? rows.slice(-30).map(sessionRow).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

export function saveSession(storage, practice, source, at = Date.now()) {
  if (source !== "camera") return false;
  const row = sessionRow({
    at,
    mode: practice.mode,
    seconds: Math.floor(practice.validMs / 1000),
    completed: practice.completed,
  });
  if (!row) return false;
  try {
    storage.setItem(
      historyKey,
      JSON.stringify([...readHistory(storage), row].slice(-30)),
    );
    return true;
  } catch {
    return false;
  }
}
