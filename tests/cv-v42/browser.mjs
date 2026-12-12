import fs from "node:fs";
import { createHash } from "node:crypto";
import { chromium } from "playwright";
import assert from "node:assert/strict";

export const output = process.env.CV_OUTPUT || "test-results/v42";
fs.mkdirSync(output, { recursive: true });

export function fixture(path, sha) {
  const buf = fs.readFileSync(path);
  assert.equal(createHash("sha256").update(buf).digest("hex"), sha);
  return buf;
}

export async function launch() {
  return chromium.launch({ executablePath: process.env.CANDLE_E2E_CHROMIUM_PATH,
    args: ["--enable-unsafe-swiftshader"] });
}

export async function open(browser, mode) {
  const origin = "http://127.0.0.1:" + (mode === "base" ? 4280 : 4281);
  const context = await browser.newContext({ viewport: {width:1440,height:900} });
  const page = await context.newPage();
  const errors = [];
  context.on("request", req => {
    if (/^https?:/.test(req.url()) && new URL(req.url()).origin !== origin) errors.push("egress");
  });
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    return /^https?:$/.test(url.protocol) && url.origin !== origin ? route.abort() : route.continue();
  });
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(value => { window.cvMode = value; }, mode);
  await page.goto(origin);
  await page.waitForFunction(() => !!window.cvClasses);
  const flags = await page.evaluate(() => {
    const t = new cvClasses.PoseTracker({video:{}});
    return [t.alignFramePacing, !!t.delivery];
  });
  assert.deepEqual(flags, [mode === "phase", mode === "fresh"]);
  return {page, context, errors};
}

// Runs in the page. Only numeric and categorical diagnostics leave the browser.
export async function instrument({data, delegate}) {
  const image = new Image();
  image.src = "data:image/jpeg;base64," + data;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext("2d");
  const scale = Math.min(640/image.width, 480/image.height);
  const w = image.width * scale, h = image.height * scale;
  const q = window.q = {phase:"warm", draws:[], callbacks:[], rows:[], submits:[], workers:0, terminated:0,
    opens:0, pending:0, peak:0, errors:[], loads:0, tracks:[], bitmapMs:[], scores:0};
  function draw() {
    ctx.fillStyle = "#222";
    ctx.fillRect(0,0,640,480);
    if (q.phase !== "blank") ctx.drawImage(image, (640-w)/2, (480-h)/2, w, h);
    q.draws.push(performance.now());
  }
  q.switchTo = phase => {
    q.phase = phase;
    const t = performance.now();
    draw();
    return t;
  };
  navigator.mediaDevices.getUserMedia = async () => {
    q.opens++;
    const stream = canvas.captureStream(30);
    q.tracks.push(...stream.getTracks());
    draw();
    q.draw = setInterval(draw, 1000/30);
    return stream;
  };
  const proto = HTMLVideoElement.prototype;
  const original = proto.requestVideoFrameCallback;
  proto.requestVideoFrameCallback = function(cb) {
    return original.call(this, (now, meta) => {
      q.media = meta.mediaTime;
      q.callbacks.push({t:performance.now(), busy:q.pending, presented:meta.presentedFrames});
      cb(now, meta);
    });
  };
  const capture = window.createImageBitmap;
  window.createImageBitmap = async (...args) => {
    const t = performance.now();
    const source = {phase:q.phase, media:q.media};
    const bitmap = await capture(...args);
    if (args[0] instanceof HTMLVideoElement) {
      q.bitmapMs.push({t, ms:performance.now()-t});
      q.source = source;
    }
    return bitmap;
  };
  window.Worker = class extends Worker {
    constructor(...args) {
      super(...args);
      q.workers++;
      this.addEventListener("message", ({data}) => {
        if (data.type === "ready") q.delegate = data.delegate;
        if (["error","detect-error","egress-blocked"].includes(data.type)) q.errors.push(data.type);
        if (data.type === "result") {
          q.pending--;
          q.last = {stamp:data.timestampMs, detected:!!data.landmarks, ...q.source};
        }
      });
    }
    postMessage(msg, ...args) {
      if (msg.type === "init") msg = {...msg,delegate};
      if (msg.type === "frame") q.peak = Math.max(q.peak, ++q.pending);
      return super.postMessage(msg, ...args);
    }
    terminate() { q.terminated++; super.terminate(); }
  };
  const engine = cvClasses.FreePracticeEngine.prototype;
  const onFrame = engine.onFrame;
  engine.onFrame = function(frame) {
    const t = performance.now();
    const out = onFrame.call(this, frame);
    q.rows.push({...q.last, t, inference:frame.diagnostics.inferenceMs, fps:frame.fps,
      rejection:frame.diagnostics.poseRejection, geometry:!!frame.landmarks,
      ok:!!out.analysis?.quality.ok, reasons:out.analysis?.quality.reasons,
      primed:!!out.analysis?.trackingPrimed, strike:!!out.strike});
    return out;
  };
  // One delayed genuine worker completion outside the measurement window.
  const tracker = cvClasses.PoseTracker.prototype;
  const receive = tracker.handleWorkerMessage;
  tracker.handleWorkerMessage = function(data) {
    if (data.type === "result" && q.phase === "delay" && !q.injected && data.landmarks) {
      q.injected = true;
      setTimeout(() => {
        receive.call(this, data);
        q.probe = q.rows.at(-1);
      }, 220);
      return;
    }
    receive.call(this, data);
  };
  q.load = setInterval(() => {
    const start = performance.now();
    while (performance.now() - start < 8) {}
    q.loads++;
  }, 33);
  const score = document.querySelector("#score");
  new MutationObserver(() => { if (score.textContent !== "—") q.scores++; })
    .observe(score, {childList:true,subtree:true,characterData:true});
}
