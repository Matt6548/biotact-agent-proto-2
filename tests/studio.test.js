import test from "node:test";
import assert from "node:assert/strict";
import {
  StudioInput,
  StudioPractice,
  saveSession,
  readHistory,
  historyKey,
} from "../src/studio/practice.js";
import { words } from "../src/studio/words.js";

function pose(offset = 0, timestampMs = 1000) {
  const landmarks = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.55,
    z: 0,
    visibility: 0.99,
  }));
  landmarks[11].x = 0.4;
  landmarks[12].x = 0.6;
  landmarks[15].x = 0.4 - offset;
  landmarks[16].x = 0.6 - offset;
  return {
    landmarks,
    worldLandmarks: landmarks.map((p) => ({ ...p })),
    timestampMs,
    fps: 30,
  };
}

test("mirrored shoulder-relative positions match all 27 synthetic labelled examples", () => {
  for (const centre of [0.41, 0.5, 0.59])
    for (const span of [0.16, 0.2, 0.24])
      for (const expected of [-0.5, 0, 0.5]) {
        const f = pose();
        [f.landmarks[11].x, f.landmarks[12].x] = [
          centre - span / 2,
          centre + span / 2,
        ];
        f.landmarks[15].x = f.landmarks[11].x - expected * span;
        f.landmarks[16].x = f.landmarks[12].x - expected * span;
        assert.ok(
          Math.abs(new StudioInput().read(f).position - expected) < 1e-6,
        );
      }
});

for (const [name, change] of Object.entries({
  absent: (f) => {
    f.landmarks = null;
  },
  slow: (f) => {
    f.fps = 19;
  },
  invalidRate: (f) => {
    f.fps = NaN;
  },
  occluded: (f) => {
    f.landmarks[15].visibility = 0.64;
  },
  invalidWrist: (f) => {
    f.landmarks[15].x = NaN;
  },
  narrow: (f) => {
    f.landmarks[11].x = 0.59;
  },
  edge: (f) => {
    f.landmarks[16].x = 0.99;
  },
  missingWorld: (f) => {
    f.worldLandmarks = null;
  },
}))
  test("no motion output for " + name, () => {
    const f = pose();
    change(f);
    assert.equal(new StudioInput().read(f).position, undefined);
  });

test("route advances only on a continuous valid hold, then changes cue", () => {
  const p = new StudioPractice("route");
  for (let t = 0; t <= 800; t += 40) p.update(-1, t);
  p.update(undefined, 840);
  for (let t = 880; t <= 1680; t += 40) p.update(-1, t);
  assert.equal(p.completed, 0);
  for (let t = 1720; t <= 2080; t += 40) p.update(-1, t);
  assert.equal(p.completed, 1);
  assert.equal(p.target, 0);
  for (let t = 2120; t <= 4000; t += 40) p.update(-1, t);
  assert.equal(p.completed, 1);
});

test("time gaps, reversed timestamps and invalid values cannot finish holds", () => {
  const p = new StudioPractice("steady");
  for (const t of [0, 40, 80, 5000, 5040, 5010, 5050]) p.update(0, t);
  assert.equal(p.validMs, 80);
  assert.equal(p.heldMs, 0);
  p.update(NaN, 5090);
  assert.equal(p.lastTime, null);
});

test("adaptive dwell extends after two holds, caps at 2.4 seconds", () => {
  const p = new StudioPractice("steady");
  for (let t = 0; t <= 2600; t += 40) p.update(0, t);
  assert.equal(p.completed, 2);
  assert.equal(p.goalMs, 1500);
  for (let t = 2640; t <= 60000; t += 40) p.update(0, t);
  assert.equal(p.goalMs, 2400);
});

test("free practice tracks reliable time without targets", () => {
  const p = new StudioPractice();
  for (let t = 0; t <= 3000; t += 100) p.update(0.6, t);
  assert.equal(p.validMs, 3000);
  assert.equal(p.completed, 0);
});

function memory() {
  const data = new Map();
  return { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
}

test("history stores at most 30 aggregate camera rows and excludes untracked and demo time", () => {
  const s = memory(),
    p = new StudioPractice("steady");
  assert.equal(saveSession(s, p, "camera"), false);
  p.validMs = 1234;
  assert.equal(saveSession(s, p, "demo"), false);
  for (let i = 1; i <= 32; i++)
    assert.equal(saveSession(s, p, "camera", i), true);
  const rows = readHistory(s);
  assert.equal(rows.length, 30);
  assert.deepEqual(rows[0], {
    at: 3,
    mode: "steady",
    seconds: 1,
    completed: 0,
  });
});

test("history validates dates, discards extra data, tolerates storage denial and malformed JSON", () => {
  const s = memory(),
    row = { at: 12, mode: "free", seconds: 4, completed: 0 };
  s.setItem(
    historyKey,
    JSON.stringify([
      { ...row, at: Number.MAX_SAFE_INTEGER },
      { ...row, extra: "discard" },
    ]),
  );
  assert.deepEqual(readHistory(s), [row]);
  s.setItem(historyKey, "{");
  assert.deepEqual(readHistory(s), []);
  assert.deepEqual(readHistory(null), []);
  const p = new StudioPractice();
  p.validMs = 2000;
  assert.equal(saveSession(null, p, "camera"), false);
});

test("all three languages cover the same interface", () => {
  for (const dict of Object.values(words)) {
    assert.deepEqual(Object.keys(dict).sort(), Object.keys(words.en).sort());
    assert.ok(
      Object.values(dict).every((s) => typeof s === "string" && s.trim()),
    );
  }
});

test("studio frame pacing preserves phase under jitter and discards missed periods", async () => {
  const {nextSampleDeadline} = await import("../src/vision/pose-tracker.js");
  const period = 1000 / 30;
  let deadline = null;
  let sent = 0;
  for (let i = 0; i < 120; i++) {
    const now = i * period + (i % 2 ? 0.8 : 0);
    if (deadline === null || now + 2 >= deadline) {
      deadline = nextSampleDeadline(deadline, now, period);
      sent++;
    }
  }
  assert.equal(sent, 120);
  assert.equal(nextSampleDeadline(deadline, 20000, period), 20000 + period);
  deadline = null;
  sent = 0;
  for (let i = 0; i < 240; i++) {
    const now = i * period / 2;
    if (deadline === null || now + 2 >= deadline) {
      deadline = nextSampleDeadline(deadline, now, period);
      sent++;
    }
  }
  assert.equal(sent, 120);
});
