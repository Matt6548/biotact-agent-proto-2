import test from "node:test";
import assert from "node:assert/strict";
import {describeArm,geometry,phaseProbe,summarize} from "./v45-human/geometry.mjs";
import {score} from "./v45-human/score.mjs";

const flex={angle:90,reach:.28,forward:.19,side:0,vertical:0};
const extend={angle:145,reach:.46,forward:.35,side:0,vertical:.02};
const arms=(L=flex,R=flex)=>({L,R});
const series=(probe,rows)=>rows.map((x,i)=>probe(i*40,x));
const straight=[arms(),arms(),arms(extend),arms(extend),arms(extend)];
test("anatomical angle and invalid elbow",()=>{
  const body={project:()=>extend},s={x:1,y:0,z:0},e={x:0,y:0,z:0};
  assert.ok(Math.abs(describeArm(body,s,e,{x:0,y:1,z:0}).angle-90)<1e-6);
  assert.equal(describeArm(body,s,e,{x:-1,y:0,z:0}).angle,180);
  assert.equal(describeArm(body,s,e,e),null);
  assert.equal(describeArm(body,s,{...e,y:NaN},s),null);
  assert.equal(describeArm({...body,stance:"face-camera"},s,e,s),null);
  assert.equal(geometry({}, {quality:{ok:false}}),null);
});
test("two qualifying frames, no backdating or trailing duplicate, anatomical sides",()=>{
  for(const b of [false,true]){
    assert.deepEqual(series(phaseProbe(b),straight),[null,null,null,"L",null]);
    assert.deepEqual(series(phaseProbe(b),straight.map(x=>arms(x.R,x.L))),[null,null,null,"R",null]);
  }
});
test("sideways extension can trigger A but not B",()=>{
  const rows=straight.map(({L})=>arms({...L,forward:.19,side:L===extend ? .2 : 0}));
  assert.equal(series(phaseProbe(false),rows)[3],"L");
  assert.ok(series(phaseProbe(true),rows).every(x=>!x));
});
test("no event on invalid input, tracking gap or expired preparation",()=>{
  assert.ok(series(phaseProbe(true),[...straight.slice(0,3),null,...straight.slice(2)]).every(x=>!x));
  for(const times of [[0,40,80,261],[0,40,80,80],[0,40,80,70]]){
    const fn=phaseProbe(true);
    const observations=times.map((t,i)=>fn(t,i<times.length-2?arms():arms(extend)));
    assert.ok(observations.every(x=>!x));
  }
  const fn=phaseProbe(true);
  const mid=arms({...extend,angle:130});
  const inputs=[arms(),mid,mid,arms(extend),arms(extend)];
  assert.ok([0,150,300,420,460].map((t,i)=>fn(t,inputs[i])).every(x=>!x));
});
test("no winner for a two-hand tie; refractory time survives loss",()=>{
  const both=arms(extend,extend);
  assert.ok(series(phaseProbe(true),[arms(),arms(),both,both,both]).every(x=>!x));
  const more=[...straight,null,arms(),arms(),arms(extend),arms(extend)];
  assert.deepEqual(series(phaseProbe(true),more).filter(Boolean),["L"]);
});
test("rearm after flexion, allow next eligible movement",()=>{
  assert.deepEqual(series(phaseProbe(true),[...straight,...Array(8).fill(arms()),...straight]).filter(Boolean),["L","L"]);
});
test("phase summaries never bridge tracking loss or confuse mirrored labels",()=>{
  const [a]=summarize([arms(),null,arms(extend)],[[0,2,"L"]],"mirror");
  assert.equal(a.hand,"R");
  assert.equal(a.details.L.n,2);
  assert.equal(a.details.L.pairs,0);
  assert.equal(a.details.L.peak,null);
});
test("the #58 coverage rule also applies to phase events",()=>{
  const probe=phaseProbe(true);
  const rows=[...straight,null,null].map((a,i)=>({i,ready:!!a,mask:0,detected:!!a,stamp:i*40,
    age:25,side:probe(i*40,a),gates:[],releases:{}}));
  const [r]=score(rows,[[0,6,"L"]],"native");
  assert.equal(r.verdict,"insufficient");
  assert.equal(r.matchingEventMs,145);
  assert.equal(r.confirmMs,null);
});
