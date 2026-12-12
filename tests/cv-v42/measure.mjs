import fs from "node:fs";
import assert from "node:assert/strict";
import { fixture, launch, open, instrument, output } from "./browser.mjs";

const [delegate = "CPU", seconds = "65", repeats = "3"] = process.argv.slice(2);
const duration = Number(seconds);
const first = Number(process.env.CV_FIRST_TRIAL || "1");
assert.ok([1,2,3].includes(first) && first + Number(repeats) <= 4);
assert.ok(["CPU", "GPU"].includes(delegate) && [5, 10, 65].includes(duration) && [1, 3].includes(+repeats));
const data = fixture(process.env.POSE_FIXTURE_PATH,
  "8da0e95f027a4fe298e3554b5728e08961014b651f1160a070f7c58670dbeda9").toString("base64");

function stats(values) {
  const sorted = values.filter(Number.isFinite).sort((a,b) => a-b);
  const q = p => sorted[Math.ceil(sorted.length*p)-1] ?? null;
  return {p50:q(.5), p90:q(.9), p99:q(.99)};
}

function report(raw, mode, trial) {
  const {rows, start, end, blank, recovery, stop, probe} = raw;
  const inside = t => t >= start && t < end;
  const active = rows.filter(r => inside(r.t));
  const callbacks = raw.callbacks.filter(c => inside(c.t));
  const windows = Array.from({length:duration}, () => ({total:0, timely:0, valid:0}));
  let validMs = 0, timely = 0, lastMedia = -Infinity, lastStamp = -Infinity;
  for (const [i, row] of active.entries()) {
    const bin = windows[Math.floor((row.t-start)/1000)];
    const fresh = !row.rejection && row.stamp > lastStamp && row.media > lastMedia &&
      row.t >= row.stamp && row.t-row.stamp <= 180;
    lastStamp = row.stamp;
    lastMedia = row.media;
    if (fresh) timely++;
    if (bin) {
      bin.total++;
      if (fresh) bin.timely++;
      if (row.ok) bin.valid++;
    }
    if (row.ok && !row.primed && active[i-1]?.ok) {
      const delta = row.stamp-active[i-1].stamp;
      if (delta > 0 && delta <= 180) validMs += delta;
    }
  }
  const empty = rows.filter(r => r.phase === "blank" && r.t >= blank+500 && r.t < recovery);
  const back = rows.filter(r => r.phase === "recovery" && r.t < stop && r.geometry);
  const recovered = back.find(r => r.ok);
  const rate = n => n*1000/(end-start);
  const out = {mode, trial, delegate:raw.delegate, activeMs:end-start, results:active.length,
    submitsHz:rate(raw.submits.filter(inside).length), render:raw.render,
    hz:rate(active.length), timelyHz:rate(timely), validHz:rate(active.filter(r=>r.ok).length),
    windows:windows.length, total20:windows.filter(w=>w.total>=20).length,
    timely20:windows.filter(w=>w.timely>=20).length, valid20:windows.filter(w=>w.valid>=20).length,
    validMs, detected:active.filter(r=>r.detected).length, late:active.filter(r=>r.t-r.stamp>180).length,
    rejected:active.filter(r=>r.rejection).length, draws:raw.draws.filter(inside).length,
    callbacks:callbacks.length, busy:callbacks.filter(c=>c.busy).length,
    gap:stats(active.slice(1).map((r,i)=>r.t-active[i].t)), age:stats(active.map(r=>r.t-r.stamp)),
    inference:stats(active.map(r=>r.inference)), bitmap:stats(raw.bitmapMs.filter(b=>inside(b.t)).map(b=>b.ms)),
    delayedAge:probe.t-probe.stamp, delayedGeometry:probe.geometry, delayedAccepted:probe.ok,
    blank:empty.length, blankDetected:empty.filter(r=>r.detected).length,
    recoveryMs:back.length ? back[0].t-recovery : null,
    validRecoveryMs:recovered ? recovered.t-recovery : null,
    safety: raw.opens===1 && raw.workers===1 && raw.terminated===1 && raw.ended &&
      raw.peak===1 && raw.afterStop===0 && !raw.errors.length && raw.delegate===delegate &&
      raw.render?.trackingBudget==="off" && raw.render.cameraFov===46 && raw.submits.some(inside) &&
      raw.render.canvasWidth===731 && raw.render.canvasHeight===604 &&
      !raw.scores && !rows.some(r=>r.strike) &&
      empty.length>0 && !empty.some(r=>r.detected || r.ok) && back.length>0 &&
      (!recovered || recovered.primed) && probe.t-probe.stamp>180 &&
      (mode!=="fresh" || (!probe.geometry && !probe.ok && probe.rejection==="late"))};
  out.cadence = out.activeMs>=duration*1000 && out.hz>=20 && out.timelyHz>=20 &&
    out.timely20===duration && out.valid20===duration && !!recovered;
  return {out, windows};
}

async function run(browser, mode, trial) {
  const {context,page,errors} = await open(browser,mode);
  try {
    await page.locator('#target-canvas[data-renderer-kind="webgl"] canvas').waitFor();
    await page.evaluate(instrument, {data,delegate});
    await page.locator("#primary-action").click();
    await page.waitForFunction(()=>q.rows.length>=25, null, {timeout:60000});
    const start = await page.evaluate(()=>q.switchTo("active"));
    await page.waitForFunction(end=>performance.now()>=end, start+duration*1000, {timeout:(duration+15)*1000});
    const end = await page.evaluate(()=>q.switchTo("delay"));
    await page.waitForFunction(()=>!!q.probe);
    const blank = await page.evaluate(()=>q.switchTo("blank"));
    await page.waitForTimeout(2500);
    const recovery = await page.evaluate(()=>q.switchTo("recovery"));
    await page.waitForTimeout(3500);
    const render = await page.evaluate(()=>document.querySelector("#target-canvas canvas").candleRenderStats());
    await page.locator("#stop-camera").click();
    const stop = await page.evaluate(()=>performance.now());
    await page.waitForTimeout(700);
    const raw = await page.evaluate(stop => {
      clearInterval(q.draw);
      clearInterval(q.load);
      const {tracks,switchTo,...rest} = q;
      return {...rest, ended:tracks.length===1 && tracks.every(t=>t.readyState==="ended"),
        afterStop:q.rows.filter(r=>r.t>stop).length};
    },stop);
    raw.errors.push(...errors);
    Object.assign(raw, {start,end,blank,recovery,stop,render,browser:browser.version()});
    const {out, windows} = report(raw,mode,trial);
    fs.writeFileSync(output+"/"+[delegate,duration,trial,mode].join("-")+".json",JSON.stringify({out,windows,raw}));
    console.log("CV42", JSON.stringify(out));
    if (!out.cadence || !out.safety) process.exitCode = 1;
  } finally { await context.close(); }
}

const browser = await launch();
try {
  const order = ["base","phase","fresh"];
  for (let i=1; i<first; i++) order.push(order.shift());
  for (let trial=first; trial<first+(+repeats); trial++) {
    for (const mode of order) {
      try { await run(browser,mode,trial); }
      catch (e) { console.error(mode,trial,e); process.exitCode=1; }
    }
    order.push(order.shift());
  }
} finally { await browser.close(); }
