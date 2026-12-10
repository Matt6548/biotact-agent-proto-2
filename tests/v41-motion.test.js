import test from 'node:test';
import assert from 'node:assert/strict';
import {PoseTracker} from '../src/vision/pose-tracker.js';
import {LiveTrainingAnalyzer} from '../src/features/live-training.js';
import {StudioInput,StudioPractice} from '../src/studio/practice.js';
test('default Pose is phase aligned; explicitly injected Hand factory remains legacy',()=>{
 assert.equal(new PoseTracker({video:{}}).alignFramePacing,true);
 assert.equal(new PoseTracker({video:{},workerFactory:()=>({})}).alignFramePacing,false);
 assert.equal(new PoseTracker({video:{},alignFramePacing:false}).alignFramePacing,false);
});
test('late, duplicate, future and invalid Pose results deliver neutral geometry; Hand unchanged',()=>{
 const rows=[],t=new PoseTracker({video:{},onResult:r=>rows.push(r)});
 t.handleWorkerMessage({type:'ready',mode:'pose',delegate:'CPU'});
 const now=performance.now(),pts=Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility:.99}));
 const send=stamp=>t.handleWorkerMessage({type:'result',timestampMs:stamp,landmarks:pts,worldLandmarks:pts});
 send(now-200);send(now-10);send(now-10);send(now+10000);send(NaN);
 assert.deepEqual(rows.map(r=>r.diagnostics.stalePoseResult),[true,false,true,true,true]);
 assert.deepEqual(rows.map(r=>!!r.landmarks),[false,true,false,false,false]);
 const valid=rows[1];valid.fps=30;
 const a=new LiveTrainingAnalyzer(),studio=new StudioInput(),practice=new StudioPractice('steady');
 a.analyze(valid);practice.update(0,0);practice.update(0,40);
 const late=rows[2];late.fps=30;
 assert.equal(a.analyze(late).trackingReset,true);
 const obs=studio.read(late);assert.equal(obs.position,undefined);practice.update(obs.position,late.timestampMs);assert.equal(practice.heldMs,0);
 t.handleWorkerMessage({type:'ready',mode:'hands',delegate:'CPU'});send(now-200);
 assert.equal(rows.at(-1).landmarks,pts);
});
test('recovery from late delivery primes the original analyzer without a strike',()=>{
 const a=new LiveTrainingAnalyzer(),rows=[],t=new PoseTracker({video:{},onResult:r=>rows.push(r)});
 t.handleWorkerMessage({type:'ready',mode:'pose',delegate:'CPU'});
 const now=performance.now(),pts=Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility:.99}));
 for(const stamp of [now-200,now-10])t.handleWorkerMessage({type:'result',timestampMs:stamp,landmarks:pts,worldLandmarks:pts});
 const out=rows.map(r=>a.analyze({...r,fps:30}));assert.equal(out[0].trackingReset,true);assert.equal(out[1].trackingPrimed,true);assert.equal(out[1].strike,null);
});
