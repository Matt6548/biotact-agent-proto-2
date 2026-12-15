// Run only in a temporary copy. The original controls, sources and dist stay untouched.
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
if (existsSync('.git') || !existsSync('.v45-experiment')) throw Error('Use run.sh');
const read=p=>readFileSync(p,'utf8');
function patch(file, edits) {
  let code=read(file);
  for(const [before,after] of edits) {
    if(code.split(before).length!==2) throw Error('Anchor mismatch in '+file+' for '+before);
    code=code.replace(before,()=>after);
  }
  writeFileSync(file,code);
}
const incoming='function updateFreePracticeLive({frame,analysis,strike,response,state,strikeCount}){';
patch('src/main.js',[
  ['import { PoseTracker } from "./vision/pose-tracker.js";',
   'import {armMask} from "./core/arm-visibility.js"; import {torsoFrame as assessPose} from "./core/body-direction.js"; import {trackerForLab} from "../tests/bosh-v45-pose/instrument.mjs";'],
  ['options => new PoseTracker({...options, sourcePacing: true,', 'options => trackerForLab({...options, sourcePacing: true,'],
  [incoming, incoming+`
    const record=globalThis.qa.results.at(-1);
    Object.assign(record,{mask:armMask(frame.landmarks),
      posture:frame.worldLandmarks && frame.landmarks ? assessPose(frame.worldLandmarks,frame.landmarks).stance??null : null,
      seenStamp:frame.timestampMs,live:frame.fps,gates:analysis.quality.reasons.slice(),
      primed:!!analysis.trackingPrimed,passed:analysis.quality.ok,stance:analysis.directionReason,
      t:frame.receivedAtMs,age:frame.diagnostics.frameToResultMs,confirmed:!!strike});`]
]);
patch('src/vision/pose-worker.js',[
  ["import {installHandEgressGuard}", "import {readCode} from '../../tests/bosh-v45-pose/marker.mjs';\nimport {installHandEgressGuard}"],
  ['const result=landmarker.detectForVideo(bitmap,data.timestampMs);',
   `const frameProbe={sourceUs:data.sourceTimestampUs, pixel:data.labMarked?readCode(bitmap):null,
      width:bitmap.width,height:bitmap.height,workerStart:performance.timeOrigin+started};
    const inferredAt=performance.now();
    const result=landmarker.detectForVideo(bitmap,data.timestampMs);`],
  ["type:'result',timestampMs:data.timestampMs,inferenceMs:performance.now()-started,",
   "type:'result',frameProbe,workerEnd:performance.timeOrigin+performance.now(),timestampMs:data.timestampMs,inferenceMs:performance.now()-inferredAt,"]
]);
const trajectory=read('tests/v42-lab/movement.mjs').split('function run(');
if(trajectory.length!==2) throw Error('Unexpected movement source');
writeFileSync('tests/v42-lab/trajectory.mjs',trajectory[0]+'\nexport {frame,plan,FreePracticeEngine};\n');
patch('tests/v43-lab/timing/analyze.mjs',[['function motion(samples, start)', 'export function motion(samples, start)']]);
patch('tests/v42-lab/measure.mjs',[
  ['import fs from', "import {audit} from '../bosh-v45-pose/audit.mjs';\nimport fs from"],
  ['seconds = 65,', 'seconds = process.env.MARKED === "1" ? 6 : 65,'],
  ['async ({ data, rate, load, cap }) => {','async ({ data, rate, load, cap, arm, marked }) => {'],
  ['phase: "warm",', 'phase: "warm", arm, marked, captures:[], posts:[],'],
  ['qa.draws.push({ t:',`if (qa.marked) {
              const serial=qa.draws.length+1;
              for(let i=0;i<12;i++){
                g.fillStyle=(serial & (1<<i)) ? "#fff" : "#000";
                g.fillRect(4*i,0,4,4);
              }
            }
            qa.draws.push({ t:`],
  ['const isVideo = input instanceof HTMLVideoElement;', 'const isVideo = input instanceof HTMLVideoElement || (typeof VideoFrame==="function" && input instanceof VideoFrame);'],
  ['stamp: d.timestampMs,', 'stamp: d.timestampMs, frameProbe:d.frameProbe, workerStart:d.frameProbe.workerStart-performance.timeOrigin, workerEnd:d.workerEnd-performance.timeOrigin,'],
  ['qa.pending++;', `msg.labMarked=qa.marked;
                qa.posts.push({post:performance.now(),stamp:msg.timestampMs,sourceUs:msg.sourceTimestampUs});
                qa.pending++;`],
  ['{ data: fixture.toString("base64"), rate, load, cap }','{ data:fixture.toString("base64"),rate,load,cap,arm:process.env.ARM,marked:process.env.MARKED==="1" }'],
  ['results: qa.results,', `results:qa.results, arm:qa.arm, marked:qa.marked, verified:qa.verified, captures:qa.captures,
          terminating:qa.terminating, receiptsAtStop:qa.receiptsAtStop, posts:qa.posts,`],
  ['delete report.raw;', `audit({raw,report,out,activeStart,activeEnd,recoveryStart,recoveryEnd});
      delete report.raw;`],
  ['if (candidate) console.log("V42_CANDIDATE " + JSON.stringify(report));',''],
  ['!r.safetyPass || !r.cadencePass','!r.labPass']
]);
