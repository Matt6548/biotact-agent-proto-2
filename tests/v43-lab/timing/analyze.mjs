import { writeFileSync } from 'node:fs';
import { frame, plan, FreePracticeEngine } from '../../v42-lab/trajectory.mjs';
import { PoseTracker } from '../../../src/vision/pose-tracker.js';
import { balance, windowCounts, bitmapSizes } from './gate.mjs';

function p95(values) {
  const sorted = values.filter(Number.isFinite).sort((a,b) => a-b);
  return sorted.length ? +sorted[Math.ceil(sorted.length * .95)-1].toFixed(3) : null;
}

// Replay only the measured time series. No coordinates from the model are used.
// The synthetic reference is independent of success, i.e. a missing action is
// a miss even if the cadence gate correctly rejected the whole slot.
function motion(samples, start) {
  const {slotMs, startMs} = plan.trajectory;
  const scenarios = [
    ['alternating','LRLRLR','LRLRLR'], ['rest','SSS','---'], ['return','T','-'],
    ['occlusion','LR','-R','occlude'], ['exit','RL','-L','drop'],
  ];
  return scenarios.map(([name, slots, expect, fault]) => {
    const engine = new FreePracticeEngine();
    engine.start();
    const hits = new Set();
    let extra = 0, firstMs = null, restoredMs = null, invalid = 0, late = 0, usable = 0, interrupted = 0;
    const loss = startMs + 80, resume = slotMs - 100;
    let last = start;
    for (const {stamp, t, live, age} of samples) {
      const time = stamp - start;
      const index = Math.floor(time / slotMs);
      if (index < 0 || index >= slots.length) continue;
      const elapsed = time - index*slotMs - startMs;
      const inject = fault && time >= loss && time < resume;
      const stale = age > 180;
      if (stale) late++;
      engine.tick(Math.max(0,t-last)/1000);
      last = t;
      const f = frame(slots[index], elapsed, stamp, live, stale ? 'drop' : inject ? fault : null);
      const result = engine.onFrame(f);
      if (!result.analysis.quality.ok) invalid++;
      else usable++;
      if (inject) interrupted++;
      if (fault && time >= resume && restoredMs === null && result.analysis.quality.ok)
        restoredMs = +(t-start-resume).toFixed(2);
      if (!result.strike) continue;
      const side = result.strike.hand === 'left' ? 'L' : 'R';
      const [lo,hi] = plan.releaseAfterStartMs;
      if (inject || stale || hits.has(index) || side !== expect[index] || elapsed < lo || elapsed > hi)
        extra++;
      else {
        hits.add(index);
        if (firstMs === null) firstMs = +(t-start).toFixed(2);
      }
    }
    const missed = expect.replaceAll('-','').length - hits.size;
    return {name,matched:hits.size,missed,extra,firstMs,restoredMs,invalid,late,usable,interrupted,
      pass: !missed && !extra && usable > 0 && (!fault || (interrupted > 0 && restoredMs !== null))};
  });
}

export function analyze({ variant, raw, report:r, out, activeStart:start, activeEnd:end }) {
  const inside = t => t >= start && t < end;
  const rows = raw.decisions.filter(x => inside(x.call));
  const posted = raw.decisions.filter(x => x.kind === 'sent');
  const sends = new Map(posted.map(x => [x.call,x]));
  const calls = raw.callbacks.filter(x => inside(x.t));
  const tracker = new PoseTracker({});
  const replies = raw.results.map(x => x.t);
  const samples = raw.results.filter(x => inside(x.t)).map(x => ({
    ...x, ...windowCounts(tracker,replies,x.t), post:sends.get(x.stamp)?.post,
  }));
  const counts = balance(rows);
  const all = balance(raw.decisions);
  const duplicate = posted.filter((x,i) => i && x.mediaMs <= posted[i-1].mediaMs).length;
  const peak = posted.reduce((n,x) => Math.max(n, posted.filter(y => y.post <= x.post && y.post > x.post-1000).length),0);
  const pairs = raw.results.filter(x => sends.has(x.stamp));
  const matchedReplies = new Set(pairs.map(x => x.stamp)).size;
  const cancelled = raw.decisions.filter(x => x.cancelled).length;
  const invalidPosts = posted.filter((x,i) => !Number.isFinite(x.post) ||
    !Number.isFinite(x.mediaMs) || x.post < x.call || (i && x.post <= posted[i-1].post)).length;
  const minPostGap = posted.slice(1).reduce((m,x,i) => Math.min(m,x.post-posted[i].post), Infinity);
  const overs = samples.filter(x => x.live >= 20 && x.lab < 20).length;
  const timings = {
    bitmap:p95(raw.bitmaps.filter(x => inside(x.t)).map(x => x.ms)),
    prepare:p95(samples.map(x => x.post - x.stamp)),
    toWorker:p95(samples.map(x => x.workerStart - x.post)),
    model:p95(samples.map(x => x.inference)),
    fromWorker:p95(samples.map(x => x.t - x.workerEnd)),
    renderSubmit:p95(raw.renderCalls.filter(x => inside(x.t)).map(x => x.ms)),
    age:p95(samples.map(x => x.age)),
  };
  const replay = motion(samples,start);
  const series = Array.from({length:r.seconds}, (_,i) => {
    const block = samples.filter(x => Math.floor((x.t-start)/1000) === i);
    return [block.length,block.filter(x => x.ready && x.detected && x.age <= 180).length];
  });
  const useful = series.filter(([,ready]) => ready >= 20).length;
  r.motionPass = replay.every(x => x.pass);
  const input = bitmapSizes(raw.bitmaps,variant);
  const sourceGate = variant === 'source' || variant === 'bounded';
  r.timingPass = input.pass && input.count >= raw.results.length && (variant === 'control' || (
    counts.balanced && all.balanced && all.inputs === raw.callbacks.length &&
    !invalidPosts && sends.size === posted.length && matchedReplies === raw.results.length &&
    all.error === 0 && all.sent >= raw.results.length && all.sent-raw.results.length <= 1 &&
    Object.values(timings).every(Number.isFinite) &&
    (!sourceGate || (!duplicate && peak <= 30 && minPostGap >= 25))
  ));
  const summary = {variant, input, detected:r.detected, hz:+r.hz.toFixed(4), secondsAt20:r.secondsAt20, useful,
    readyHz:+r.readyHz.toFixed(4), samples:samples.length, callbacks:calls.length,
    recoveryMs:r.recoveryMs, late:r.late, overs, duplicate, peak, p95:timings,
    counts, all, matchedReplies, cancelled, invalidPosts, minPostGap, safety:r.safetyPass, timing:r.timingPass, cadence:r.cadencePass, replay};
  if (variant === 'control') {
    for (const key of ['counts','all','matchedReplies','cancelled','invalidPosts','minPostGap','peak','duplicate'])
      summary[key] = null;
  }
  r.timing = summary;
  // Numeric and enum fields only. No source images, model coordinates or DOM data.
  writeFileSync(out+'/clock.json', JSON.stringify({
    start,end,summary,series,decisions:raw.decisions,
    bitmaps:raw.bitmaps.map(x => [x.t,x.ms,x.w,x.h]),
    allReplies:raw.results.map(x => [x.stamp,x.t,x.inference,x.workerStart,x.workerEnd]),
    columns:['call','reply','age','inference','workerStart','workerEnd','live','lab','ready'],
    samples:samples.map(x => [x.stamp,x.t,x.age,x.inference,x.workerStart,x.workerEnd,x.live,x.lab,+x.ready]),
    mediaCallbacks:raw.callbacks.map(x => [x.t,x.mediaTime*1000,x.presented]),
    renderCalls:raw.renderCalls,
  }));
  console.log('V43_TIMING '+JSON.stringify(summary));
}
