// Local laboratory only: the image input must match the project's pinned Google public QA fixture.
import fs from "node:fs";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";

const [candidateUrl, baselineUrl, fixturePath] = process.argv.slice(2);
for (const url of [candidateUrl, baselineUrl]) {
  if (new URL(url).hostname !== "127.0.0.1")
    throw Error("Use loopback servers");
}
const fixture = fs.readFileSync(fixturePath);
const streamHz = Number(process.argv[5] || 30);
if (![30, 60].includes(streamHz)) throw Error("Select 30 or 60 Hz");
const hash = createHash("sha1")
  .update("blob " + fixture.length + "\0")
  .update(fixture)
  .digest("hex");
if (hash !== "69a5241ecb9d326ba7c71573f5b4fc14b12e9ca7")
  throw Error("Unexpected QA image");
const browser = await chromium.launch({
  executablePath: process.env.CANDLE_E2E_CHROMIUM_PATH || undefined,
  args: ["--enable-unsafe-swiftshader"],
});
const results = {
  browser: browser.version(),
  fixture: hash,
  syntheticSourceHz: streamHz,
  viewport: [1440, 900],
};
const summary = (values) => {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  const at = (q) =>
    sorted.length ? +sorted[Math.ceil(sorted.length * q) - 1].toFixed(2) : null;
  return { n: sorted.length, p50: at(0.5), p90: at(0.9) };
};
async function measureView(page, cdp) {
  const times = await page.evaluate(async () => {
    const stamps = [];
    while (stamps.length < 41)
      stamps.push(await new Promise(requestAnimationFrame));
    return stamps.slice(1).map((s, i) => s - stamps[i]);
  });
  return {
    rafIntervalMs: summary(times),
    mainIsolateUsedHeapBytes: (await cdp.send("Runtime.getHeapUsage")).usedSize,
  };
}
try {
  for (const [name, url] of [
    ["baseline", baselineUrl],
    ["studio", candidateUrl],
  ]) {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const page = await ctx.newPage(),
      cdp = await ctx.newCDPSession(page),
      external = new Set();
    ctx.on("request", (r) => {
      const u = new URL(r.url());
      if (/^https?:$/.test(u.protocol) && u.origin !== new URL(url).origin)
        external.add(u.origin);
    });
    await page.goto(url, { waitUntil: "networkidle" });
    const resources = await page.evaluate(() => [
      location.href,
      ...performance.getEntriesByType("resource").map((r) => r.name),
    ]);
    let bytes = 0,
      gzip = 0;
    for (const path of new Set(resources)) {
      const body = await (await ctx.request.get(path)).body();
      bytes += body.length;
      gzip += gzipSync(body).length;
    }
    results[name] = {
      idle: await measureView(page, cdp),
      entry: { requests: new Set(resources).size, bytes, gzipBytes: gzip },
    };
    if (name === "baseline") {
      results.baseline.renderer = await page
        .locator("#target-canvas canvas")
        .evaluate((el) => el.candleRenderStats());
      await ctx.close();
      continue;
    }
    await page.locator("#demo").click();
    const inputLatency = await page.evaluate(async () => {
      const slider = document.querySelector("#slider"),
        marker = document.querySelector("#marker");
      const ms = [];
      for (let i = 0; i < 24; i++) {
        const signed = i % 2 ? -100 : 100;
        slider.value = String(signed);
        const start = performance.now();
        while (parseFloat(marker.style.left) !== (signed > 0 ? 100 : 0)) {
          await new Promise(requestAnimationFrame);
          if (performance.now() - start > 5000)
            throw Error("No visual response");
        }
        ms.push(performance.now() - start);
      }
      return ms;
    });
    results.studio.manualInputToDomMs = summary(inputLatency);
    await page.locator("#demo").click();
    await page.locator("#quality").click();
    const canvas = page.locator("#webgl canvas");
    await canvas.waitFor();
    results.studio.three = await measureView(page, cdp);
    results.studio.renderer = await canvas.evaluate((el) => {
      const gl = el.getContext("webgl2"),
        debug = gl.getExtension("WEBGL_debug_renderer_info");
      return {
        ...el.candleRenderStats(),
        driver: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null,
      };
    });
    await page.locator("#quality").click();
    // Emulate a camera source with a known public image, followed by a blank image.
    // Listen passively to the real local worker. Keep only counts and timings.
    await page.evaluate(
      async ({ data, rate }) => {
        const image = new Image();
        image.src = "data:image/jpeg;base64," + data;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 480;
        const g = canvas.getContext("2d");
        const scale = Math.min(
          canvas.width / image.width,
          canvas.height / image.height,
        );
        window.labPhase = "warmup";
        window.labCounts = {};
        const workerClass = window.Worker;
        window.Worker = class extends workerClass {
          constructor(...args) {
            super(...args);
            this.addEventListener("message", ({ data: d }) => {
              if (d.type !== "result") return;
              const now = performance.now(),
                k = window.labPhase;
              const a = (window.labCounts[k] ??= {
                seen: 0,
                detected: 0,
                first: now,
                last: now,
                ms: [],
                totalMs: [],
              });
              a.seen++;
              a.detected += Number(d.landmarks?.length === 33);
              a.last = now;
              a.ms.push(d.inferenceMs);
              a.totalMs.push(now - d.timestampMs);
            });
          }
        };
        const draw = () => {
          g.fillStyle = "#222";
          g.fillRect(0, 0, 640, 480);
          if (!window.labPhase.startsWith("blank")) {
            const w = image.width * scale,
              h = image.height * scale;
            g.drawImage(image, (640 - w) / 2, (480 - h) / 2, w, h);
          }
        };
        draw();
        navigator.mediaDevices.getUserMedia = async () => {
          const stream = canvas.captureStream(rate);
          window.labInterval = setInterval(draw, 1000 / rate);
          return stream;
        };
      },
      { data: fixture.toString("base64"), rate: streamHz },
    );
    await page.locator("#camera").click();
    await page.waitForFunction(
      () => window.labCounts.warmup?.seen >= 12,
      null,
      { timeout: 40000 },
    );
    for (const phase of ["photo", "blankTransition", "blank"]) {
      await page.evaluate((k) => {
        window.labPhase = k;
      }, phase);
      await page.waitForTimeout(phase === "blankTransition" ? 1500 : 6000);
    }
    await page.locator("#camera").click();
    const counts = await page.evaluate(() => {
      clearInterval(window.labInterval);
      return window.labCounts;
    });
    results.studio.camera = {};
    for (const [phase, a] of Object.entries(counts)) {
      results.studio.camera[phase] = {
        results: a.seen,
        detected: a.detected,
        observedHz: +(((a.seen - 1) * 1000) / (a.last - a.first)).toFixed(2),
        inferenceMs: summary(a.ms),
        captureStampToResultMs: summary(a.totalMs),
      };
    }
    results.studio.history = await page.locator("#records li").count();
    results.studio.externalOrigins = [...external];
    await ctx.close();
  }
  console.log(JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
