// QA only. Inject at the Pose result boundary, never into detector internals.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { FreePracticeEngine } from "../../src/features/free-practice.js";

const sha = (url) =>
  createHash("sha256").update(readFileSync(url)).digest("hex");
const source = new URL("./movement-plan.json", import.meta.url);
const plan = JSON.parse(readFileSync(source, "utf8"));
const {
  slotMs,
  startMs,
  extensionMs,
  holdMs,
  returnMs,
  travelM,
  rampFraction: r,
} = plan.trajectory;

// Unit-area trapezoidal velocity with smooth position and short ramps.
function reach(u) {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (u < r) return (u * u) / (2 * r * (1 - r));
  if (u > 1 - r) return 1 - reach(1 - u);
  return (u - r / 2) / (1 - r);
}

function frame(action, elapsed, timestampMs, fps, fault) {
  if (fault === "drop") return { timestampMs, fps };
  const landmarks = Array(33).fill(null);
  const worldLandmarks = Array(33).fill(null);
  function joint(i, x, y, z) {
    worldLandmarks[i] = { x, y, z };
    const k = 1 / (2.4 + z);
    landmarks[i] = {
      x: 0.5 + 1.1 * x * k,
      y: 0.68 + 1.5 * y * k,
      z: z * k,
      visibility: 0.98,
    };
  }
  const outward = action === "T" ? 1 : reach(elapsed / extensionMs);
  const returning = reach((elapsed - extensionMs - holdMs) / returnMs);
  for (const [i, side] of ["L", "R"].entries()) {
    const sign = i === 0 ? -1 : 1;
    const active = action === side || action === "B" || action === "T";
    const d = 0.19 + (active ? travelM * (outward - returning) : 0);
    // Bent elbow follows a two-link arc. Keep shoulder and hip fixed.
    joint(23 + i, sign * 0.14, 0, 0);
    joint(11 + i, sign * 0.19, -0.48, 0);
    joint(
      13 + i,
      sign * 0.19,
      -0.48 + Math.sqrt(0.31 ** 2 - (d / 2) ** 2),
      -d / 2,
    );
    joint(15 + i, sign * 0.19, -0.48, -d);
    if (active && fault === "occlude") landmarks[15 + i].visibility = 0.1;
  }
  return { landmarks, worldLandmarks, timestampMs, fps };
}

function run({ id, hz, slots, phaseMs = 0, expect, fault, reason, rejectAll }) {
  const engine = new FreePracticeEngine();
  engine.start();
  const events = [],
    violations = new Set(),
    rejections = {};
  const check = (ok, name) => {
    if (!ok) violations.add(name);
  };
  const dt = 1000 / hz;
  const brokenIndex = Math.round((startMs + 133 - phaseMs) / dt);
  let frames = 0,
    invalid = 0,
    matched = 0,
    offset = 0,
    previous = 0;
  for (let i = 0; ; i++) {
    const time = i * dt + phaseMs;
    const slot = Math.floor(time / slotMs);
    if (slot >= slots.length) break;
    const elapsed = time - slot * slotMs - startMs;
    const injection = i === brokenIndex ? fault : null;
    // The gap test keeps the geometry sequence but inserts a clock stall.
    if (injection?.startsWith("gap"))
      offset = previous + Number(injection.slice(3)) - (1000 + time);
    let ts = 1000 + time + offset;
    if (injection === "duplicate") ts = previous;
    if (injection === "rewind") ts = previous - dt;
    if (i) engine.tick(Math.max(0, ts - previous) / 1000);
    previous = ts;
    const result = engine.onFrame(
      frame(slots[slot], elapsed, ts, hz, injection),
    );
    frames++;
    const { quality, trackingPrimed, trackingReset } = result.analysis;
    const expectedReason = rejectAll || (injection && reason);
    if (!quality.ok) {
      invalid++;
      for (const key of quality.reasons)
        rejections[key] = (rejections[key] ?? 0) + 1;
      check(
        !result.strike &&
          !result.response &&
          trackingReset &&
          result.state === "framing",
        "unsafe-invalid-frame",
      );
    }
    if (expectedReason)
      check(
        !quality.ok && quality.reasons.includes(expectedReason),
        "missed-rejection",
      );
    else check(quality.ok, "unexpected-rejection");
    if (reason && i === brokenIndex + 1)
      check(trackingPrimed && !result.strike, "recovery");
    check(
      result.strike ? result.response?.visualImpulse > 0 : !result.response,
      "response",
    );
    if (result.strike) {
      const hand = result.strike.hand === "left" ? "L" : "R";
      const target = expect[slot];
      const [lo, hi] = plan.releaseAfterStartMs;
      const match =
        (target === hand || target === "*") &&
        elapsed >= lo &&
        elapsed <= hi &&
        !events.some((e) => e.slot === slot && e.match);
      if (match) matched++;
      events.push({ slot, hand, releaseMs: +elapsed.toFixed(2), match });
    }
    check(result.strikeCount === events.length, "counter");
  }
  const expected = expect.replaceAll("-", "").length;
  check(matched === expected, "miss");
  check(events.length === matched, "extra");
  check(engine.stop().lastSessionCount === events.length, "session-count");
  return {
    id,
    hz,
    frames,
    invalid,
    rejections,
    expected,
    matched,
    missed: expected - matched,
    extra: events.length - matched,
    events,
    violations: [...violations],
    pass: !violations.size,
  };
}

const cases = plan.cases.map(run);
const totals = {
  passed: cases.filter((x) => x.pass).length,
  cases: cases.length,
};
for (const key of [
  "expected",
  "matched",
  "missed",
  "extra",
  "frames",
  "invalid",
])
  totals[key] = cases.reduce((s, c) => s + c[key], 0);
const result = {
  scope: plan.scope,
  timing:
    "releaseMs from motion onset on the synthetic trajectory clock, excluding injected stall. No wall-clock inference or camera latency.",
  node: process.version,
  planSha256: sha(source),
  scriptSha256: sha(new URL(import.meta.url)),
  totals,
  cases,
};
const out = JSON.stringify(result, null, 2) + "\n";
if (process.argv[2]) writeFileSync(process.argv[2], out);
else process.stdout.write(out);
console.error(totals);
if (totals.passed !== cases.length) process.exitCode = 1;
