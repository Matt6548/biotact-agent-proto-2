import {test} from "node:test";
import assert from "node:assert/strict";
import {partition} from "./quality.mjs";
const row=(t,opts={})=>({t,stamp:t-20,age:20,detected:true,ready:true,gates:[],...opts});
test("separate empty, stale, absent, time and pose gates, preserve overlaps and tail",()=>{
  const bad=[
    {age:181,gates:["low-frame-rate"]},
    {detected:false,gates:["no-pose"]},
    {gates:["low-frame-rate","poor-framing"]},
    {gates:["arm-occluded","low-visibility"]},
    {},
  ];
  const rows=bad.flatMap((options,i)=>[row(i*1000,{ready:false,...options}),
    ...Array.from({length:19},(_,j)=>row(i*1000+50*(j+1)))]);
  rows.push(...Array.from({length:20},(_,j)=>row(5000+50*j,{age:180})),row(7000));
  const q=partition(rows,0,7);
  assert.deepEqual(q.categories,{stale:1,undetected:1,clockGate:1,poseQuality:1,ui:1,pass:1,tooFewReplies:1});
  assert.equal(q.tail,1);
  assert.equal(q.overlaps["low-frame-rate"],2);
  assert.equal(q.completeAdmitted,115);
  assert.equal(q.admitted,116);
  assert.equal(q.bins[3].causes["arm-occluded+low-visibility"],1);
});
test("continuous segments end on gaps over 180 ms or re-priming, independent of bins",()=>{
  const q=partition([row(818),row(998),row(1002),row(1183),row(1240),row(1280,{primed:true}),row(1300)],0,2);
  assert.equal(q.longest,3);
});
