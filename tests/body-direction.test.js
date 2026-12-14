import test from "node:test";
import assert from "node:assert/strict";
import { forwardTravel, torsoFrame } from "../src/core/body-direction.js";
import { FreePracticeEngine } from "../src/features/free-practice.js";
import { originalHint } from "../src/features/original-progress.js";
import { localize } from "../src/original-language.js";
import { SourceGate } from "../src/vision/source-pacing.js";

function sample(i,x=0) {
  const landmarks = Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility:.99}));
  const worldLandmarks = Array(33).fill(null);
  for (const [k,w] of [[11,-.25],[12,.25],[23,-.16],[24,.16]])
    worldLandmarks[k]={x:w,y:k<20 ? .2 : .68,z:0};
  worldLandmarks[15]={x:-.25,y:.2,z:-.15-x};
  worldLandmarks[16]={x:.25,y:.2,z:-.15};
  return {landmarks,worldLandmarks,timestampMs:i*33,fps:30};
}
const path=[0,0,0,.08,.16,.24,.32,.4,.4,.4,.4,.4];
function run(change) {
  const engine=new FreePracticeEngine();
  engine.start();
  const rows=path.map((x,i)=>{
    const f=sample(i,x);
    change(f,i,x);
    return engine.onFrame(f);
  });
  return {rows,hits:rows.filter(r=>r.strike).length};
}

test("old lateral-only fixture fails closed, including missing hips",()=>{
  for(const missing of [true,false]){
    const {rows,hits}=run(({worldLandmarks:w},i,x)=>{
      if(missing)w[23]=w[24]=null;
      w[15]={x,y:.2,z:0};
    });
    assert.equal(hits,0);
    if(missing)assert.ok(rows.every(r=>r.analysis.quality.reasons.includes("body-geometry")));
    else assert.ok(rows.some(r=>r.analysis.directionReason==="not-forward"));
  }
});

test("an observed lean vetoes the full attempt even when upright at release",()=>{
  const {rows,hits}=run(({worldLandmarks:w},i)=>{
    if(i===6) w[23].z=w[24].z=1;
  });
  assert.ok(rows.every(r=>r.analysis.quality.ok));
  assert.ok(rows.some(r=>r.analysis.directionMetrics?.reason==="stand-upright"));
  assert.equal(hits,0);
});

test("a late response cannot trigger a real flame impulse before the journal rejects it",()=>{
  for(const age of [180,181,NaN,-1]){
    const {rows,hits}=run((f,i)=>{if(i===8)f.diagnostics={frameToResultMs:age};});
    assert.equal(hits,age===180?1:0);
    if(age!==180){
      assert.ok(rows[8].analysis.quality.reasons.includes("stale-frame"));
      assert.equal(rows[8].response,null);
      assert.equal(rows[9].analysis.trackingPrimed,true);
    }
  }
});

test("body travel uses a strict cone and the original travel floor",()=>{
  const start={side:0,vertical:0,forward:0};
  for(const [side,vertical,forward,ok] of [[.12,.16,.2,false],[.12,.16,.21,true],[0,0,.119,false],[0,0,.12,true],[0,0,-.3,false]]){
    assert.equal(forwardTravel(start,{side,vertical,forward},.12).ok,ok);
  }
});

test("singular, occluded or non-finite torso cannot establish a normal",()=>{
  for(const f of [w=>w[11]=w[12],w=>w[11].x=NaN,w=>w[23]=null,
    (w,l)=>l[24].visibility=.6,w=>{w[23]=w[11];w[24]=w[12];}]){
    const {worldLandmarks:w,landmarks:l}=sample(0);
    f(w,l);
    assert.equal(torsoFrame(w,l).reason,"body-geometry");
  }
});

test("mirrored input preserves front, veto side-on posture",()=>{
  for(const reflection of [1,-1]){
    assert.equal(run(({worldLandmarks:w})=>{for(const p of w)if(p)p.x*=reflection;}).hits,1);
    const r=run(({worldLandmarks:w})=>{for(const p of w)if(p)[p.x,p.z]=[-p.z,p.x];});
    assert.equal(r.hits,0);
    assert.ok(r.rows.every(row=>row.analysis.directionReason==="face-camera"));
  }
});

test("every new guidance reason is distinct in all three languages",()=>{
  for(const key of ["body-geometry","stand-upright","face-camera","not-forward","stale-frame"]){
    const ru=originalHint([key],"receiving",true);
    assert.equal(new Set(["ru","en","uz"].map(lang=>localize(lang,ru))).size,3);
    assert.doesNotMatch(localize("uz",ru),/[а-яё]/i);
  }
});

test("source pacing consumes duplicate and busy inputs, limits real posts across seconds",()=>{
  const gate=new SourceGate();
  assert.equal(gate.due(NaN,0),false);
  assert.equal(gate.due(0,0),true);
  assert.equal(gate.due(0,50),false);
  const posts=[];
  for(let ms=51;ms<4500;ms+=5){
    if(gate.due(ms,ms)){
      const post=ms+(ms%3);
      posts.push(post);
      gate.sent(post);
      assert.ok(posts.filter(t=>post-t<1000).length<=30);
      if(posts.length>1)assert.ok(post-posts.at(-2)>=25);
    }
  }
  assert.equal(posts.filter(t=>t<1051).length,30);
  assert.equal(gate.due(3,5000),false);
});
