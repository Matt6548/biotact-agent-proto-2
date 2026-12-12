// Derived from tests/bosh-v41/measure.mjs at a5f0c487d5a3ad8ceff5470f76e999a5e03e7b6c
// and its #39 predecessor at 62c20769621adcaceba742ff3ee5cee608a7808b.
import fs from "node:fs";
import { createHash } from "node:crypto";
import { chromium } from "playwright";
// V4.2 repeats the fixed, controlled-load original profile of BOSH #41.
// Each run opens a fresh context. The final lightweight case uses the #40 choice.
const mode = "root",
  rate = 30,
  seconds = 65,
  load = 1,
  cap = 0;
const out = process.argv[2];
if (!out || fs.existsSync(out + "/matched.json"))
  throw new Error("Choose a fresh output directory");
fs.mkdirSync(out, { recursive: true });
const profiles = {
  control: { port: 4270, maxPixels: Infinity, tier: "off" },
  balanced: { port: 4271, maxPixels: 300000, tier: "balanced" },
  low: { port: 4272, maxPixels: 150000, tier: "low" },
  minimum: { port: 4273, maxPixels: 75000, tier: "minimum" },
  lite: { port: 4270, maxPixels: 0, tier: "css" },
};
// CI can also exercise a deployed-on-loopback candidate alone, with its actual
// product switch. V42_TIER is an assertion only, never a forced renderer tier.
const candidate = process.env.V42_CANDIDATE === "1";
if (candidate) {
  const expectedTier = process.env.V42_TIER || "minimum";
  if (!["balanced", "low", "minimum"].includes(expectedTier)) {
    throw new Error("Unknown V42_TIER");
  }
  profiles.candidate = { ...profiles[expectedTier], port: 4270 };
}
const order = candidate
  ? [["candidate"]]
  : [
      ["control", "balanced", "low", "minimum", "lite"],
      ["lite", "minimum", "low", "balanced", "control"],
      ["low", "lite", "balanced", "control", "minimum"],
    ];
const fixture = fs.readFileSync(process.env.POSE_FIXTURE_PATH),
  blob = createHash("sha1")
    .update("blob " + fixture.length + "\0")
    .update(fixture)
    .digest("hex");
if (blob !== "69a5241ecb9d326ba7c71573f5b4fc14b12e9ca7")
  throw Error("fixture mismatch");
const browser = await chromium.launch({
  executablePath: process.env.CANDLE_E2E_CHROMIUM_PATH || undefined,
  args: ["--enable-unsafe-swiftshader"],
});
const q = (a, p) => {
  a = a.filter(Number.isFinite).sort((x, y) => x - y);
  return a.length ? a[Math.ceil(a.length * p) - 1] : null;
};
const summary = (a) => ({
  n: a.length,
  p50: q(a, 0.5),
  p90: q(a, 0.9),
  p99: q(a, 0.99),
});
const reports = [];
try {
  for (const [index, sequence] of order.entries()) {
    for (const version of sequence) {
      const { port, maxPixels, tier } = profiles[version];
      const origin = "http://127.0.0.1:" + port,
        ctx = await browser.newContext({
          viewport: { width: 1440, height: 900 },
        }),
        page = await ctx.newPage(),
        external = [],
        errors = [];
      ctx.on("request", (r) => {
        const u = new URL(r.url());
        if (/^https?:$/.test(u.protocol) && u.origin !== origin)
          external.push(u.origin);
      });
      await ctx.route("**/*", (r) => {
        const u = new URL(r.request().url());
        return /^https?:$/.test(u.protocol) && u.origin !== origin
          ? r.abort()
          : r.continue();
      });
      page.on("pageerror", (e) => errors.push(e.message));
      if (version === "lite")
        await page.addInitScript(() =>
          localStorage.setItem("svecha.original.lightweight", "true"),
        );
      if (candidate)
        await page.addInitScript(() =>
          localStorage.setItem("svecha.original.budget", "true"),
        );
      await page.goto(origin + "/");
      if (candidate && !(await page.locator("#auto-budget").isChecked()))
        throw new Error("The product ignored the saved budget choice");
      if (version === "lite")
        await page
          .locator('#target-canvas[data-renderer-kind="fallback"]')
          .waitFor();
      else
        await page
          .locator('#target-canvas[data-renderer-kind="webgl"] canvas')
          .waitFor({ timeout: 30000 });
      await page.evaluate(
        async ({ data, rate, load, cap }) => {
          const img = new Image();
          img.src = "data:image/jpeg;base64," + data;
          await img.decode();
          const canvas = document.createElement("canvas");
          canvas.width = 640;
          canvas.height = 480;
          const g = canvas.getContext("2d"),
            fit = Math.min(640 / img.width, 480 / img.height);
          const qa = (window.qa = {
            phase: "warm",
            draws: [],
            callbacks: [],
            raf: [],
            results: [],
            opens: 0,
            workers: 0,
            terminated: 0,
            attempts: [],
            workerErrors: [],
            pending: 0,
            maxPending: 0,
            tracks: [],
            loads: [],
            bitmaps: [],
            delegate: null,
            scoreChanges: 0,
          });
          function draw() {
            g.fillStyle = "#222";
            g.fillRect(0, 0, 640, 480);
            if (qa.phase !== "blank")
              g.drawImage(
                img,
                (640 - img.width * fit) / 2,
                (480 - img.height * fit) / 2,
                img.width * fit,
                img.height * fit,
              );
            qa.draws.push({ t: performance.now(), phase: qa.phase });
          }
          qa.setPhase = (phase) => {
            qa.phase = phase;
            draw();
          };
          draw();
          navigator.mediaDevices.getUserMedia = async () => {
            qa.opens++;
            const stream = canvas.captureStream(rate);
            qa.tracks.push(...stream.getTracks());
            qa.drawTimer = setInterval(draw, 1000 / rate);
            return stream;
          };
          const original = HTMLVideoElement.prototype.requestVideoFrameCallback;
          if (original)
            HTMLVideoElement.prototype.requestVideoFrameCallback = function (
              cb,
            ) {
              return original.call(this, (now, meta) => {
                qa.callbacks.push({
                  t: now,
                  phase: qa.phase,
                  mediaTime: meta.mediaTime,
                  presented: meta.presentedFrames,
                  displayDelay: now - meta.expectedDisplayTime,
                  busy: qa.pending,
                });
                cb(now, meta);
              });
            };
          const cb = window.createImageBitmap.bind(window);
          window.createImageBitmap = async function (input, ...args) {
            const t = performance.now(),
              phase = qa.phase;
            const isVideo = input instanceof HTMLVideoElement;
            if (
              isVideo &&
              cap &&
              Math.max(input.videoWidth, input.videoHeight) > cap
            ) {
              const scale = cap / Math.max(input.videoWidth, input.videoHeight);
              args = [
                {
                  resizeWidth: Math.round(input.videoWidth * scale),
                  resizeHeight: Math.round(input.videoHeight * scale),
                  resizeQuality: "medium",
                },
              ];
            }
            const b = await cb(input, ...args);
            if (isVideo)
              qa.bitmaps.push({
                t,
                phase,
                ms: performance.now() - t,
                w: b.width,
                h: b.height,
              });
            return b;
          };
          const Native = window.Worker;
          window.Worker = class extends Native {
            constructor(...args) {
              super(...args);
              qa.workers++;
              this.addEventListener("message", ({ data: d }) => {
                if (d.type === "ready") qa.delegate = d.delegate;
                if (d.type === "egress-blocked") qa.attempts.push(d.origin);
                if (["error", "detect-error"].includes(d.type))
                  qa.workerErrors.push(d.type);
                if (d.type === "result") {
                  const t = performance.now(),
                    p = this.qaFrame;
                  qa.pending = Math.max(0, qa.pending - 1);
                  qa.results.push({
                    t,
                    phase: qa.phase,
                    sourcePhase: p?.phase,
                    stamp: d.timestampMs,
                    inference: d.inferenceMs,
                    age: t - d.timestampMs,
                    postAge: p ? t - p.post : null,
                    detected: d.landmarks?.length === 33,
                  });
                }
              });
            }
            postMessage(msg, ...args) {
              if (msg.type === "init") {
                msg = { ...msg, delegate: "CPU" };
                // PoseTracker has installed its onmessage before init, so read the UI after its synchronous callback.
                this.addEventListener("message", ({ data }) => {
                  if (data.type === "result")
                    qa.results.at(-1).ready =
                      document.querySelector("#camera-card").dataset.pose ===
                      "ready";
                });
              }
              if (msg.type === "frame") {
                qa.pending++;
                qa.maxPending = Math.max(qa.maxPending, qa.pending);
                this.qaFrame = {
                  phase: qa.bitmaps.at(-1)?.phase ?? qa.phase,
                  post: performance.now(),
                };
              }
              return super.postMessage(msg, ...args);
            }
            terminate() {
              qa.terminated++;
              return super.terminate();
            }
          };
          const raf = (t) => {
            qa.raf.push({ t, phase: qa.phase });
            if (!qa.done) requestAnimationFrame(raf);
          };
          requestAnimationFrame(raf);
          if (load)
            qa.loadTimer = setInterval(() => {
              const s = performance.now();
              while (performance.now() - s < 8) {}
              qa.loads.push(performance.now() - s);
            }, 33);
          const score = document.querySelector("#score");
          if (score)
            new MutationObserver(() => {
              if (score.textContent !== "—") qa.scoreChanges++;
            }).observe(score, {
              childList: true,
              subtree: true,
              characterData: true,
            });
        },
        { data: fixture.toString("base64"), rate, load, cap },
      );
      const startSelector = "#primary-action",
        stopSelector = "#stop-camera";
      await page.locator(startSelector).click();
      await page.waitForFunction(
        () => window.qa.results.length >= 25,
        {},
        { timeout: 60000 },
      );
      const activeStart = await page.evaluate(() => {
        qa.setPhase("photo");
        return performance.now();
      });
      await page.waitForTimeout(seconds * 1000);
      const activeRender = await page.evaluate(
        () =>
          document
            .querySelector("#target-canvas canvas")
            ?.candleRenderStats?.() ?? null,
      );
      const graphicsGrade = candidate
        ? await page.locator("#graphics-grade").textContent()
        : null;
      const activeEnd = await page.evaluate(() => {
        const t = performance.now();
        qa.setPhase("blank");
        return t;
      });
      await page.waitForTimeout(2500);
      const neutral = await page.evaluate(() => ({
        marker: document.querySelector("#marker")?.style.left ?? null,
        score: document.querySelector("#score")?.textContent ?? null,
      }));
      const recoveryStart = await page.evaluate(() => {
        qa.setPhase("recovery");
        return performance.now();
      });
      await page.waitForTimeout(3500);
      const recoveryEnd = await page.evaluate(() => performance.now());
      await page.locator(stopSelector).evaluate((button) =>
        button.addEventListener(
          "click",
          () => {
            qa.beforeStop = qa.results.length;
          },
          { once: true, capture: true },
        ),
      );
      await page.locator(stopSelector).click();
      const beforeStop = await page.evaluate(() => qa.beforeStop);
      await page.waitForTimeout(700);
      const raw = await page.evaluate(() => {
        qa.done = true;
        clearInterval(qa.drawTimer);
        clearInterval(qa.loadTimer);
        return {
          results: qa.results,
          callbacks: qa.callbacks,
          draws: qa.draws,
          raf: qa.raf,
          bitmaps: qa.bitmaps,
          loads: qa.loads,
          opens: qa.opens,
          workers: qa.workers,
          terminated: qa.terminated,
          maxPending: qa.maxPending,
          attempts: qa.attempts,
          workerErrors: qa.workerErrors,
          delegate: qa.delegate,
          tracksEnded: qa.tracks.every((t) => t.readyState === "ended"),
          scoreChanges: qa.scoreChanges,
          render:
            [...document.querySelectorAll("canvas")]
              .find((c) => typeof c.candleRenderStats === "function")
              ?.candleRenderStats() ?? null,
        };
      });
      const photo = raw.results.filter(
          (x) => x.t >= activeStart && x.t < activeEnd,
        ),
        gaps = photo.slice(1).map((x, i) => x.t - photo[i].t),
        eligible = photo.filter((x) => x.age <= 180 && x.detected);
      // The #41 denominator is one trailing second per observation, including warmup at the left edge.
      const rolling = photo.map(
        (x) => raw.results.filter((y) => y.t <= x.t && y.t > x.t - 1000).length,
      );
      const blank = raw.results.filter(
        (x) =>
          x.sourcePhase === "blank" &&
          x.t >= activeEnd + 500 &&
          x.t < recoveryStart,
      );
      const recovered = raw.results.filter(
        (x) =>
          x.sourcePhase === "recovery" &&
          x.detected &&
          x.t >= recoveryStart &&
          x.t < recoveryEnd,
      );
      const capture = raw.callbacks.filter(
          (x) => x.t >= activeStart && x.t < activeEnd,
        ),
        raf = raw.raf.filter((x) => x.t >= activeStart && x.t < activeEnd);
      const report = {
        repeat: index + 1,
        version,
        mode,
        rate,
        seconds,
        load,
        cap,
        fixture: blob,
        browser: browser.version(),
        delegate: raw.delegate,
        activeMs: activeEnd - activeStart,
        results: photo.length,
        hz: (photo.length * 1000) / (activeEnd - activeStart),
        validRateWindows: rolling.filter((v) => v >= 20).length,
        rateWindows: rolling.length,
        detected: photo.filter((x) => x.detected).length,
        eligible: eligible.length,
        late: photo.filter((x) => x.age > 180).length,
        gap: summary(gaps),
        inference: summary(photo.map((x) => x.inference)),
        age: summary(photo.map((x) => x.age)),
        bitmap: summary(
          raw.bitmaps
            .filter((x) => x.t >= activeStart && x.t < activeEnd)
            .map((x) => x.ms),
        ),
        callbackGap: summary(
          capture.slice(1).map((x, i) => x.t - capture[i].t),
        ),
        callbacks: capture.length,
        busyCallbacks: capture.filter((x) => x.busy).length,
        rafGap: summary(raf.slice(1).map((x, i) => x.t - raf[i].t)),
        sourceDraws: raw.draws.filter(
          (x) => x.t >= activeStart && x.t < activeEnd,
        ).length,
        blankFrames: blank.length,
        blankDetected: blank.filter((x) => x.detected).length,
        recovered: recovered.length,
        recoveryMs: recovered.length ? recovered[0].t - recoveryStart : null,
        neutral,
        opens: raw.opens,
        workers: raw.workers,
        terminated: raw.terminated,
        maxPending: raw.maxPending,
        tracksEnded: raw.tracksEnded,
        lateAfterStop: raw.results.length - beforeStop,
        scoreChanges: raw.scoreChanges,
        render: raw.render,
        external,
        attempts: raw.attempts,
        errors,
        workerErrors: raw.workerErrors,
        loadSamples: raw.loads.length,
        raw,
      };
      report.safetyPass =
        report.opens === 1 &&
        report.workers === 1 &&
        report.terminated === 1 &&
        report.maxPending <= 1 &&
        report.tracksEnded &&
        report.lateAfterStop === 0 &&
        !external.length &&
        !errors.length &&
        !raw.attempts.length &&
        !raw.workerErrors.length &&
        report.blankFrames > 0 &&
        report.blankDetected === 0 &&
        report.recovered > 0 &&
        report.scoreChanges === 0;
      report.activeRender = activeRender;

      report.activePixels = activeRender
        ? activeRender.canvasWidth * activeRender.canvasHeight
        : 0;
      report.budgetPass =
        version === "lite"
          ? activeRender === null &&
            raw.render === null &&
            (await page
              .locator('#target-canvas[data-renderer-kind="fallback"]')
              .isVisible())
          : activeRender?.trackingBudget === tier &&
            report.render?.trackingBudget === "off" &&
            report.activePixels > 0 &&
            report.activePixels <= maxPixels;
      if (candidate) {
        report.graphicsGrade = graphicsGrade;
        report.budgetPass = report.budgetPass && graphicsGrade === tier;
        report.age.p95 = q(
          photo.map((x) => x.age),
          0.95,
        );
        report.inference.p95 = q(
          photo.map((x) => x.inference),
          0.95,
        );
        report.gap.p95 = q(gaps, 0.95);
      }
      report.safetyPass =
        report.safetyPass &&
        report.budgetPass &&
        report.activeMs >= seconds * 1000 &&
        raw.delegate === "CPU";
      report.cadencePass = report.hz >= 20;
      report.eligibleHz = (1000 * eligible.length) / report.activeMs;
      report.freshRateWindows = photo.filter(
        (item, i) => item.detected && item.age <= 180 && rolling[i] >= 20,
      ).length;
      // The second denominator counts 65 complete wall-clock seconds, including empty ones.
      const blocks = Array.from({ length: seconds }, () => ({
        results: 0,
        ready: 0,
      }));
      for (const item of photo) {
        const block = blocks[Math.floor((item.t - activeStart) / 1000)];
        if (!block) continue;
        block.results++;
        if (item.ready) block.ready++;
      }
      report.fullSeconds = blocks.length;
      report.secondsAt20 = blocks.filter((b) => b.results >= 20).length;
      report.secondsReadyAt20 = blocks.filter((b) => b.ready >= 20).length;
      report.readyResults = photo.filter((item) => item.ready).length;
      report.readyHz = (report.readyResults * 1000) / report.activeMs;
      report.readyDuringBlank = blank.filter((item) => item.ready).length;
      report.readyRecovery = recovered.filter((item) => item.ready).length;
      report.minimumPerSecond = Math.min(...blocks.map((b) => b.results));
      report.safetyPass =
        report.safetyPass &&
        report.readyDuringBlank === 0 &&
        photo.every((r) => typeof r.ready === "boolean");
      delete report.raw;
      reports.push(report);
      fs.writeFileSync(
        out + "/matched.json",
        JSON.stringify(reports, null, 2) + "\n",
      );
      console.log(
        "V42",
        report.repeat,
        version,
        report.hz,
        report.validRateWindows,
        report.rateWindows,
        report.activePixels,
        report.safetyPass,
        report.cadencePass,
      );
      if (candidate) console.log("V42_CANDIDATE " + JSON.stringify(report));
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}
if (reports.some((r) => !r.safetyPass || !r.cadencePass)) process.exitCode = 1;
