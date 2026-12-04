import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {anchors,letterbox,inverseBox,iou,nms,decode,shadowEvidence,shadowOutput} from './math.mjs';
test('2016 SSD anchors, order and grid transitions',()=>{
 const a=anchors();assert.equal(a.length,2016);assert.deepEqual(a[0],[.5/24,.5/24]);assert.deepEqual(a[1],a[0]);assert.deepEqual(a[1152],[.5/12,.5/12]);assert.deepEqual(a.at(-1),[11.5/12,11.5/12]);
});
test('full frame inverse transform landscape portrait square odd dimensions',()=>{
 for(const [w,h] of [[640,480],[480,360],[320,240],[480,640],[192,192],[641,479]]){
 const m=letterbox(w,h);const b=inverseBox([m.left,m.top,m.left+m.w,m.top+m.h],m);b.forEach((x,i)=>assert.ok(Math.abs(x-[0,0,w,h][i])<1e-9));
 }
});
test('IoU uses xyxy not width/height confusion, NMS removes duplicate but keeps distinct',()=>{
 assert.equal(iou([10,10,20,20],[15,10,25,20]),1/3);
 assert.equal(iou([10,10,20,20],[20,10,30,20]),0);
 assert.deepEqual(nms([{box:[10,10,20,20],score:.9},{box:[11,11,21,21],score:.8},{box:[40,10,50,20],score:.7}]).map(v=>v.score),[.9,.7]);
});
test('decode known artificial tensor to original-frame coordinates',()=>{
 const r=new Float32Array(2016*18),s=new Float32Array(2016).fill(-100);
 const i=2*(24*12+12);r.set([0,0,24,24],i*18);s[i]=2;
 const m=letterbox(640,480),out=decode(r,s,m);
 assert.equal(out.length,1);assert.equal(out[0].anchor,i);assert.ok(out[0].score>.8);
 assert.ok(out[0].box.every((x,j)=>Math.abs(x-[293.3333333333,213.3333333333,373.3333333333,293.3333333333][j])<1e-6));
});
test('invalid tensors fail closed, never silently become no palms',()=>{
 const r=new Float32Array(2016*18),s=new Float32Array(2016).fill(-100);
 assert.throws(()=>decode(r,s.subarray(1),letterbox(640,480)));
 s[0]=NaN;assert.throws(()=>decode(r,s,letterbox(640,480)));s[0]=2;
 assert.throws(()=>decode(r,s,letterbox(640,480)));
});
const primary={session:1,frame:2,captureMs:100,boxes:[[0,0,10,10]]};
const probe={session:1,frame:2,captureMs:100,completeMs:125,status:'ok',boxes:[[0,0,10,10]]};
const evidence=(p=probe,now=130,a=primary)=>shadowEvidence({primary:a,probe:p,now});
test('only same capture consistent evidence can preserve primary event; cannot create one',()=>{
 assert.equal(evidence(),'one-consistent');assert.deepEqual(shadowOutput(false,false,evidence()),{event:false,preview:false});
 assert.deepEqual(shadowOutput(true,true,evidence()),{event:true,preview:true});
});
test('missing, late, wrong session/frame, unavailable or uncertain never clears',()=>{
 for(const [p,now] of [[null,130],[{...probe,session:2},130],[{...probe,frame:1},130],[{...probe,captureMs:99},130],[probe,201],[probe,124],[{...probe,status:'error'},130],[{...probe,boxes:[]},130],[{...probe,boxes:[[100,100,110,110]]},130],[{...probe,boxes:[[0,0,NaN,10]]},130]]){
 const e=evidence(p,now);assert.equal(e,'uncertain');assert.deepEqual(shadowOutput(true,true,e),{event:false,preview:false});
 }
});
test('multiple detections veto even if primary missed second',()=>{
 for(const [a,p] of [[primary,{...probe,boxes:[[0,0,10,10],[20,0,30,10]]}],[{...primary,boxes:[[0,0,10,10],[20,0,30,10]]},probe]]){
 const e=evidence(p,130,a);assert.equal(e,'multiple-or-uncertain');assert.deepEqual(shadowOutput(true,true,e),{event:false,preview:false});
 }
});
test('model and runtime approval is deliberately closed',()=>{
 const m=JSON.parse(fs.readFileSync(new URL('./manifest.json',import.meta.url)));
 assert.equal(m.status,'HOLD_PENDING_BOSH_AND_OWNER_APPROVAL');for(const k of ['allowModelDownload','allowDependencyInstall','allowInference'])assert.equal(m[k],false);
 assert.equal(m.model.weightsVerified,false);assert.equal(m.runtime.verified,false);assert.equal(m.runtime.integrity,null);
});
