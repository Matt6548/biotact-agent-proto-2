import { forwardTravel } from "./body-direction.js";
import { straightnessScore } from "./motion-model.js";

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const validPoint = (point) => point && [point.x, point.y, point.z].every(Number.isFinite);

export class StrikeDetector {
  constructor({
    startSpeed = 1.8,
    releaseSpeed = 0.9,
    minPeakSpeed = 2.2,
    minDurationMs = 55,
    maxDurationMs = 650,
    refractoryMs = 350,
    minDisplacement = 0.12,
    minStraightness = 0.78,
    minExtension = 0.06,
  } = {}) {
    this.config = { startSpeed, releaseSpeed, minPeakSpeed, minDurationMs, maxDurationMs, refractoryMs, minDisplacement, minStraightness, minExtension };
    this.reset();
  }

  configure(overrides = {}) {
    Object.assign(this.config, overrides);
    this.reset();
  }

  reset() {
    this.active = false;
    this.startedAt = 0;
    this.lastStrikeAt = -Infinity;
    this.peakSpeed = 0;
    this.path = [];
    this.lastPoint = null;
    this.lastBody = null;
    this.bodyStart = null;
    this.stanceIssue = null;
    this.directionMetrics = null;
    this.startReach = null;
  }

  update({ t, speed, point, origin = null, bodyPoint = null }) {
    this.directionMetrics = null;
    const { startSpeed, releaseSpeed, minPeakSpeed, minDurationMs, maxDurationMs, refractoryMs,
      minDisplacement, minStraightness, minExtension } = this.config;
    if (!Number.isFinite(t) || !Number.isFinite(speed) || speed < 0 || !validPoint(point)) {
      this.reset();
      return null;
    }

    const precedingPoint = this.lastPoint;
    const precedingBody = this.lastBody;
    this.lastBody = bodyPoint;
    this.lastPoint = point;

    if (!this.active) {
      if (speed >= startSpeed && t - this.lastStrikeAt >= refractoryMs) {
        this.active = true;
        this.startedAt = t;
        this.bodyStart = precedingBody ?? bodyPoint;
        this.stanceIssue = this.bodyStart?.stance || bodyPoint?.stance;
        this.peakSpeed = speed;
        this.path = precedingPoint ? [precedingPoint, point] : [point];
        this.startReach = validPoint(origin) ? distance(point, origin) : null;
      }
      return null;
    }

    this.stanceIssue ||= bodyPoint?.stance;
    this.peakSpeed = Math.max(this.peakSpeed, speed);
    this.path.push(point);
    const durationMs = t - this.startedAt;

    if (durationMs > maxDurationMs) {
      this.active = false;
      this.path = [];
      this.peakSpeed = 0;
      this.startReach = null;
      return null;
    }

    if (speed <= releaseSpeed) {
      const displacement = distance(this.path[0], point);
      const straightness = straightnessScore(this.path);
      const extension = this.startReach !== null && validPoint(origin)
        ? distance(point, origin) - this.startReach : null;
      const enoughMotion = this.peakSpeed >= minPeakSpeed && durationMs >= minDurationMs &&
        displacement >= minDisplacement && straightness >= minStraightness &&
        (extension === null || extension >= minExtension);
      // Only the generic low-level detector supports point-only inputs.
      // LiveTrainingAnalyzer requires the body frame on every accepted sample.
      if (enoughMotion && this.bodyStart && bodyPoint)
        this.directionMetrics = forwardTravel(this.bodyStart,bodyPoint,minDisplacement);
      if (this.directionMetrics && this.stanceIssue) {
        this.directionMetrics.ok = false;
        this.directionMetrics.reason = this.stanceIssue;
      }
      const detected = enoughMotion && ((!this.bodyStart && !bodyPoint) || this.directionMetrics?.ok);
      const event = {
        detected,
        t,
        durationMs,
        peakSpeed: this.peakSpeed,
        straightness,
        displacement,
        extension,
        sampleCount: this.path.length,
        // A bounded signal-quality indicator, NOT a calibrated probability of a punch.
        confidence: Math.min(1, Math.max(0, .35 * straightness +
          .35 * Math.min(1, displacement / .30) +
          .30 * Math.min(1, this.peakSpeed / (minPeakSpeed * 1.5)))),
      };
      this.active = false;
      this.path = [];
      this.peakSpeed = 0;
      this.startReach = null;
      if (event.detected) {
        this.lastStrikeAt = t;
        return event;
      }
    }
    return null;
  }
}
