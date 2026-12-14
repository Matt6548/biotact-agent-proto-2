// Overlay only on a disposable git archive of PR #50. No hooks in the real build.
import { readFileSync as read, writeFileSync as write, existsSync, copyFileSync } from "node:fs";
import { join } from "node:path";
const [arm,root]=process.argv.slice(2);
if (!["base50","direction","source","integrated"].includes(arm) || !root ||
    existsSync(".git") || !existsSync(".timing-archive"))
  throw Error("Use tests/v44-lab/timing/run.sh");
const source=arm==="source" || arm==="integrated";
const direction=arm==="direction" || arm==="integrated";
const files=[];
if(source) files.push("vision/pose-tracker.js","vision/source-pacing.js");
if(direction) files.push("features/live-training.js","core/strike-detector.js","core/body-direction.js");
for(const file of files) copyFileSync(join(root,"src",file),join("src",file));

function patch(file,edits) {
  let code=read(file,"utf8");
  for(const [from,to] of edits) {
    if(code.split(from).length!==2) throw Error("Unexpected anchor in "+file+": "+from);
    code=code.replace(from,()=>to);
  }
  write(file,code);
}
const tracker="new PoseTracker({...options, workerInit: originalWorkerOptions(target)})";
const incoming="function updateFreePracticeLive({frame,analysis,strike,response,state,strikeCount}){";
patch("src/main.js",[
  [tracker,source ? tracker.replace("...options,", "...options, sourcePacing: true,") : tracker],
  [incoming,incoming+`
    const received = globalThis.qa.results.at(-1);
    received.seenStamp=frame.timestampMs;
    received.liveFPS=frame.fps;
    received.gates=analysis.quality.reasons.slice();
    received.passed=analysis.quality.ok;
    received.primed=!!analysis.trackingPrimed;`],
]);

const guard="if (!this.running || generation!==this.generation) return;";
const start="if (this.worker && this.modelReady && videoReady && due) {";
const send='this.worker.postMessage({ type: "frame", bitmap, timestampMs: now }, [bitmap]);';
const failure="if (generation!==this.generation) return;\n            this.frameBusy";
patch("src/vision/pose-tracker.js",[
  ["import {boundedInputSize}", "import {outcome} from '../../tests/v43-lab/timing/gate.mjs';\nimport {boundedInputSize}"],
  [guard,`const mediaClock = 1000*globalThis.qa.callbacks.at(-1).mediaTime;
      if (!this.running || generation!==this.generation) {
        globalThis.qa.decisions.push({mediaMs:mediaClock,call:performance.now(),kind:'notReady'});
        return;
      }`],
  [start,`const row = {mediaMs:mediaClock,call:now,kind:outcome(this.worker && this.modelReady && videoReady,due,this.frameBusy)};
      globalThis.qa.decisions.push(row);
      `+start],
  ["bitmap.close?.();","row.kind='notReady'; row.cancelled=true; bitmap.close?.();"],
  [send,"row.post=performance.now(); "+send+" row.kind='sent';"],
  [failure,"row.kind='error'; "+failure],
]);
patch("src/vision/pose-worker.js",[
  ["type:'result',timestampMs:data.timestampMs","type:'result',workerStart:performance.timeOrigin+started,workerEnd:performance.timeOrigin+performance.now(),timestampMs:data.timestampMs"],
]);
const renderer="src/render/candle-renderer.js";
const submit="this.renderer.render(this.scene, this.camera);";
const render=read(renderer,"utf8");
if(render.split(submit).length!==3) throw Error("Unexpected renderer");
write(renderer,render.replaceAll(submit,`{
  const t=performance.now();
  ${submit}
  globalThis.qa?.renderCalls?.push({t,ms:performance.now()-t});
}`));

const trajectory=read("tests/v42-lab/movement.mjs","utf8").split("function run(");
if(trajectory.length!==2) throw Error("Unexpected trajectory");
write("tests/v42-lab/trajectory.mjs",trajectory[0]+"\nexport { frame, plan, FreePracticeEngine };\n");
patch("tests/v43-lab/timing/analyze.mjs",[
  ["variant === 'source' || variant === 'bounded'", "variant === 'source' || variant === 'integrated'"],
  ["V43_TIMING ", "V44_TIMING "],
]);
patch("tests/v42-lab/measure.mjs",[
  ["import fs from", "import { analyze } from '../v43-lab/timing/analyze.mjs';\nimport { diagnostic } from '../v44-lab/timing/quality.mjs';\nimport fs from"],
  ['phase: "warm",', 'phase: "warm", decisions: [], renderCalls: [],'],
  ["stamp: d.timestampMs,", "stamp: d.timestampMs, workerStart:d.workerStart-performance.timeOrigin, workerEnd:d.workerEnd-performance.timeOrigin,"],
  ["results: qa.results,","results: qa.results, decisions:qa.decisions, renderCalls:qa.renderCalls,"],
  ["delete report.raw;",`analyze({variant:'${arm}',raw,report,out,activeStart,activeEnd});
      diagnostic({raw,report,out,activeStart,activeEnd,recoveryStart,recoveryEnd});
      delete report.raw;`],
  ['if (candidate) console.log("V42_CANDIDATE " + JSON.stringify(report));',''],
  ["!r.safetyPass || !r.cadencePass", "!r.safetyPass || !r.cadencePass || !r.timingPass || !r.motionPass || !r.breakdown.verified"],
]);
