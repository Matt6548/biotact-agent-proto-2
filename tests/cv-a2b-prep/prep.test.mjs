import test from 'node:test';import assert from 'node:assert/strict';
import {schedule,descriptorHash,expectedHash} from './schedule.mjs';
import {clip,matchVisible,compareTensor,ContinuousShadow,decide} from './metrics.mjs';
test('exact A1 sequence descriptor digest and original hidden negative',()=>{
 const r=schedule();assert.equal(r.length,656);assert.equal(descriptorHash(r),expectedHash);assert.equal(r.filter(x=>x.label==='hidden-never-seen-motion').length,22);assert.ok(r.filter(x=>x.label==='hidden-never-seen-motion').every(x=>x.expectedHands===2&&x.second===.25&&x.occlusion===.65));
});
test('distinct matching never allows one box to count twice',()=>{
 const truth=[{observable:true,box:[0,0,10,10]},{observable:true,box:[1,0,11,10]}];
 assert.equal(matchVisible(truth,[[0,0,10,10]]).matched,1);assert.equal(matchVisible(truth,[[0,0,10,10],[1,0,11,10]]).allDistinct,true);
 assert.equal(matchVisible([{observable:false}],[]).unobservable,1);
 assert.equal(matchVisible(truth,[[30,30,40,40],[40,40,50,50]]).allDistinct,false);
});
test('clip edge, reject empty, nonfinite and invalid tensors',()=>{
 assert.deepEqual(clip([-5,5,8,20],10,10),[0,5,8,10]);assert.equal(clip([-5,0,-1,10],10,10),null);
 assert.throws(()=>compareTensor([NaN],[1]));assert.throws(()=>compareTensor([1],[1,2]));
 assert.equal(compareTensor([1],[1.0005]).pass,true);assert.equal(compareTensor([1],[1.1]).pass,false);
});
function hand(s){const p=Array.from({length:21},()=>({x:.4,y:.5,z:0}));p[0].y+=.09*s;p[9].y-=.09*s;p[5].x-=.075*s;p[17].x+=.075*s;return p;}
function frame(a,i,s,clear=true){const t=i*100,p={session:1,frame:i,captureMs:t,boxes:[[0,0,10,10]]};return a.feed({primary:p,probe:clear?{...p,status:'ok',completeMs:t+5}:null,now:t+10,hands:[hand(s)],fps:10});}
test('continuous shadow preserves fresh gesture but missing evidence during approach breaks trajectory',()=>{
 const seq=[1,1.2,1.44,1.44,1.2,1],a=new ContinuousShadow(),b=new ContinuousShadow();
 assert.equal(seq.map((s,i)=>frame(a,i,s)).filter(r=>r.strike).length,1);
 assert.equal(seq.map((s,i)=>frame(b,i,s,i!==2)).filter(r=>r.strike).length,0);
});
test('bounded reject rule cannot be rescued by all-reject, or missing labels and parity',()=>{
 const rows=[320,480,640].map(edge=>({edge,complete:true,parityPass:true,privacyPass:true,labelsFrozen:true,hiddenObservable:22,hiddenDistinct:22,hiddenEvents:0,hiddenPreviews:0,normalPass:3,smallPass:3,costMeasured:true,probeP90Ms:12}));
 assert.equal(decide(rows),'CANDIDATE_FOR_BOSH_REVIEW_NOT_INTEGRATION');
 for(const delta of [{hiddenDistinct:20},{hiddenEvents:1},{hiddenPreviews:1},{normalPass:0}])assert.equal(decide([{...rows[0],...delta},...rows.slice(1)]),'REJECT_A2_FIXED_GATE');
 assert.equal(decide([{...rows[0],labelsFrozen:false},...rows.slice(1)]),'HOLD_INCOMPLETE_OR_PARITY');
 assert.equal(decide([{...rows[0],probeP90Ms:16},...rows.slice(1)]),'HOLD_COST');assert.equal(decide(rows.slice(1)),'HOLD_INCOMPLETE');
});
