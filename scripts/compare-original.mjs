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


// Alternate the order to balance startup and thermal effects across versions.
try {
  results.runs = [];
  for (let repeat = 0; repeat < 3; repeat++) {
    const versions = [["v4", baselineUrl], ["v41", candidateUrl]];
    for (const [version, url] of repeat % 2 ? versions.reverse() : versions) {
      const ctx = await browser.newContext({viewport: {width: 1440, height: 900}});
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      const external = new Set();
      ctx.on("request", r => {
        const u = new URL(r.url());
        if (/^https?:$/.test(u.protocol) && u.origin !== new URL(url).origin) external.add(u.origin);
      });
      await page.goto(url, {waitUntil: "networkidle"});
      const resources = await page.evaluate(() => [location.href, ...performance.getEntriesByType("resource").map(r=>r.name)]);
      let bytes = 0, gzipBytes = 0;
      for (const path of new Set(resources)) {
        const data = await (await ctx.request.get(path)).body();
        bytes += data.length;
        gzipBytes += gzipSync(data).length;
      }
      const idle = await measureView(page, cdp);
      const stage = await page.locator(".scene").boundingBox();
      const renderer = await page.locator("#target-canvas canvas").evaluate(el => {
        const gl = el.getContext("webgl2");
        const debug = gl.getExtension("WEBGL_debug_renderer_info");
        return {...el.candleRenderStats(), driver: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null};
      });
      await installFixtureCamera(page, fixture, streamHz);

      await page.locator("#primary-action").click();
      await page.waitForFunction(() => window.labCounts.warmup?.seen >= 5, null, { timeout: 90000 });
      await page.evaluate(() => { window.labPhase = "photo"; });
      await page.waitForTimeout(65000);
      const sample = await page.evaluate(() => {
        window.labPhase = "done";
        clearInterval(window.labInterval);
        return window.labCounts.photo;
      });
      const delegate = await page.locator("#model-backend").textContent();
      await page.locator("#stop-camera").click();
      const run = {version, repeat: repeat + 1, stage, renderer, delegate, idle, entry: {bytes, gzipBytes}, results: sample.seen, detected: sample.detected,
        observedHz: +((sample.seen-1)*1000/(sample.last-sample.first)).toFixed(2),
        inferenceMs: summary(sample.ms), captureStampToResultMs: summary(sample.totalMs), externalOrigins: [...external]};
      console.error(JSON.stringify(run));
      results.runs.push(run);
      await ctx.close();
    }
  }
  console.log(JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
