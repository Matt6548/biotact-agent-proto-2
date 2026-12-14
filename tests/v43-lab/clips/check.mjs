// Public CC BY-SA clips by Taco Fleur and Evworo (see study notes). No files or
// landmarks returned from the browser. Source PTS, not decode speed, drive replay.
import fs from "node:fs";
import os from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
// Decode and reference windows adapted from #47 708defc, tests/cv-v42/motion.mjs.
import {createHash} from "node:crypto";
import {chromium} from "playwright";
import { passesClipCheck } from './verdict.mjs';
const origin = "http://127.0.0.1:4291";
const output = process.argv[3];
assert.ok(["boxing","motion"].includes(process.argv[2]) && output);
fs.mkdirSync(output,{recursive:true});

const boxing = process.argv[2] === "boxing";
const file = boxing ? process.env.CV_BOXER : process.env.CV_MOVEMENT;
const hash = boxing ? "02d4734eebb771e83991a9e1ba942a3770524adbfc4868719ffca19da3d98520"
  : "1c8370a29c52b5b1538f03f8c63be6cdc9333dea3cbd77cc8f2af0dbe496d5b4";
assert.equal(createHash("sha256").update(fs.readFileSync(file)).digest("hex"), hash);
const dir = fs.mkdtempSync(join(os.tmpdir(), "cv42-"));
let decodedJpegSha256;
const ffmpegVersion = execFileSync('ffmpeg', ['-version'], {encoding:'utf8'}).split('\n')[0];
function decode() {
  // First 405 frames include two frontal sets of three arm raises plus burpees.
  const pts = JSON.parse(execFileSync("ffprobe", ["-v","error","-select_streams","v:0",
    "-show_entries","frame=best_effort_timestamp_time","-of","json",file])).frames;
  const size = boxing ? 428 : 405;
  execFileSync("ffmpeg", ["-loglevel","error","-i",file,"-an","-frames:v",String(size),
    ...(boxing ? ["-vf","scale=640:360"] : []),
    "-vsync","0","-q:v","2","-threads","1",join(dir,"%04d.jpg")]);
  const names = fs.readdirSync(dir).sort();
  assert.equal(names.length,size);
  // SHA-256 of the concatenated lowercase hex SHA-256 values, in frame order.
  decodedJpegSha256 = createHash('sha256').update(names.map(name =>
    createHash('sha256').update(fs.readFileSync(join(dir,name))).digest('hex')).join(''), 'ascii').digest('hex');
  return names.map((name,i)=>({t:Math.round(+pts[i].best_effort_timestamp_time*1000),
    data:fs.readFileSync(join(dir,name),"base64")}));
}

async function replay({frames,clockMode,boxing,mode}) {
  const {PoseTracker, FreePracticeEngine} = window.cvClasses;
  // Approximate centers marked visually before inference. Require both wrists
  // above their respective shoulders, then both below in the next interval.
  const labels = boxing ? [] : [450,1400,2350,11300,12100,12900].map(t=>({t,up:0,down:0,okUp:0,okDown:0}));
  // Selected non-overlapping activity windows, including release. A burst
  // scores at most once. Other parts of the clip are unlabelled, not negatives.
  const bursts = boxing ? [[2600,3350],[3400,4100],[7700,9300],[9800,10400],[13300,14070]]
    .map(([start,end])=>({start,end,valid:0,hits:0,left:0,right:0,run:0,longest:0,arrivals:0})) : [];
  const engine = new FreePracticeEngine();
  engine.start();
  const summary = {sent:0, detected:0, quality:0, validMs:0, rejected:0, strikes:0, events:[], labels, reasons:{}};
  const image = new Image();
  image.readyState = HTMLMediaElement.HAVE_CURRENT_DATA;
  let next, now = 0, t = 0, frameIndex = -1, lastValid = null, pending;
  image.requestVideoFrameCallback = cb => { next = cb; };
  window.bySource = mode !== "product";
  const tracker = new PoseTracker({video:image, maxInputEdge:mode==="bounded"?384:null, onResult(frame) {
    const {analysis, strike} = engine.onFrame(frame);
    summary.detected += Number(!!frame.landmarks);
    summary.rejected += Number(!!frame.diagnostics.poseRejection);
    summary.strikes += Number(!!strike);
    if (strike) summary.events.push({
      sourceMs:t, timestampMs:frame.timestampMs, frameIndex, hand:strike.hand,
      durationMs:strike.durationMs, peakSpeed:strike.peakSpeed, straightness:strike.straightness,
      displacement:strike.displacement, extension:strike.extension,
      sampleCount:strike.sampleCount, confidence:strike.confidence,
    });
    const valid = analysis.quality.ok;
    for (const b of bursts) {
      if (t>=b.start && t<=b.end) {
        b.arrivals++;
        b.run = !valid ? 0 : analysis.trackingPrimed ? 1 : b.run+1;
        b.longest = Math.max(b.longest,b.run);
        if(strike) b[strike.hand]++;
        b.valid += Number(valid);
        b.hits += Number(!!strike);
      }
    }
    if (valid && !analysis.trackingPrimed && lastValid !== null) summary.validMs += frame.timestampMs-lastValid;
    lastValid = valid ? frame.timestampMs : null;
    if (valid) summary.quality++;
    for (const reason of analysis.quality.reasons) summary.reasons[reason]=(summary.reasons[reason]||0)+1;
    const p = frame.landmarks;
    if (!p || ![11,12,15,16].every(i=>p[i].visibility>=.65)) return;
    for (const label of labels) {
      const dt = t-label.t;
      if (Math.abs(dt)<=175 && p[15].y<p[11].y && p[16].y<p[12].y) {
        label.up++;
        if (valid) label.okUp++;
      }
      if (dt>=225 && dt<=580 && p[15].y>p[11].y && p[16].y>p[12].y) {
        label.down++;
        if (valid) label.okDown++;
      }
    }
  }});
  const worker = tracker.worker = tracker.workerFactory();
  function exchange(message, transfer = []) {
    return new Promise((resolve,reject)=>{
      const timeout = setTimeout(()=>reject(Error("Pose timeout")),30000);
      worker.onmessage = ({data})=>{
        clearTimeout(timeout);
        if (data.type==="ready" || data.type==="result") resolve(data);
        else reject(Error(data.type));
      };
      worker.onerror = () => reject(Error("Pose worker failed"));
      worker.postMessage(message, transfer);
    });
  }
  try {
    const ready = await exchange({type:"init",delegate:"CPU"});
    if (ready.delegate !== "CPU") throw Error("CPU required");
    tracker.handleWorkerMessage(ready);
    tracker.worker = {postMessage(msg, transfer) { pending = exchange(msg,transfer); }, terminate() {worker.terminate();}};
    const sizes = new Set();
    const send = tracker.worker.postMessage;
    tracker.worker.postMessage = (msg, transfer) => {
      sizes.add(msg.bitmap.width+"x"+msg.bitmap.height);
      send(msg,transfer);
    };
    tracker.running = true;
    tracker.scheduleFrame();
    // Set only the page test clock. WASM and the actual worker clock are untouched.
    const clock = performance.now;
    try {
      performance.now = () => now;
      for (const [i,source] of frames.entries()) {
        frameIndex = i; // zero-based index in the decoded source sequence
        image.src = "data:image/jpeg;base64,"+source.data;
        await image.decode();
        image.videoWidth = image.naturalWidth;
        image.videoHeight = image.naturalHeight;
        t = source.t;
        // Second counterfactual uses a uniform 29.97 Hz callback clock, keeping
        // the same original media timestamps, frames and annotations.
        now = 1000+(clockMode==="pts" ? t : frames[0].t+i*1000/29.97);
        await next(now,{mediaTime:t/1000});
        if (!pending) continue;
        const data = await pending;
        pending = null;
        summary.sent++;
        now += 25; // fixed budget < shortest source interval, not measured throughput
        tracker.handleWorkerMessage(data);
      }
      summary.sizes=[...sizes];
    } finally { performance.now = clock; }
  } finally { tracker.stop(); }
  if (boxing) return {...summary,bursts,matched:bursts.filter(b=>b.hits>0).length};
  return {...summary, rawCycles:labels.filter(l=>l.up && l.down).length,
    validCycles:labels.filter(l=>l.okUp && l.okDown).length};
}

let frames;
try { frames=decode(); } finally { fs.rmSync(dir,{recursive:true,force:true}); }
const browser = await chromium.launch();
const results=[];
try {
  for (const clockMode of ["pts","uniform"]) {
    for (const mode of ["product","source","bounded"]) {
      const page=await browser.newPage({reducedMotion:"reduce"});
      let errors=0;
      page.on("pageerror",()=>errors++);
      await page.route("**/*",r=>{
        const u=new URL(r.request().url());
        if (/^https?:$/.test(u.protocol) && u.origin!==origin){errors++;return r.abort();}
        return r.continue();
      });
      try {
        await page.goto(origin);
        await page.waitForFunction(()=>!!window.cvClasses);
        const metrics = await page.evaluate(replay,{frames,clockMode,boxing,mode});
        const clip = boxing ? "boxing" : "motion";
        const result = {clip,clockMode,mode,hash,decodedJpegSha256,ffmpegVersion,
          browser:browser.version(),frames:frames.length,...metrics,errors};
        const width = mode==="bounded"?384:640;
        const height = width*(boxing?9/16:3/4);
        assert.deepEqual(result.sizes,[width+"x"+height]);
        results.push(result);
        fs.writeFileSync(join(output,clip+"-"+clockMode+"-"+mode+".json"),JSON.stringify(result,null,2)+"\n");
        console.log("CLIP43",JSON.stringify(result));
      } finally {await page.close();}
    }
  }
} finally {await browser.close();}
for (const row of results) {
  const base = results.find(r=>r.mode==="product" && r.clockMode===row.clockMode);
  if (!passesClipCheck(row, base)) process.exitCode=1;
}
