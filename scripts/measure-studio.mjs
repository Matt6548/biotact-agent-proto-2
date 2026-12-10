// Local laboratory only: the image input must match the project's pinned Google public QA fixture.
import fs from "node:fs";
import { installFixtureCamera, measureView, summary } from "./camera-benchmark.mjs";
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
    await installFixtureCamera(page, fixture, streamHz);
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
