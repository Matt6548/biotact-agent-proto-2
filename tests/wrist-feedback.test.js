import test from "node:test";
import assert from "node:assert/strict";
import { WristSignal } from "../src/features/wrist-feedback.js";

function frame(timestampMs,x,shift=0,visibility=.9) {
  const landmarks=[];
  landmarks[11]={x:.3+shift,y:.3,visibility:1};
  landmarks[15]={x:x+shift,y:.3,visibility};
  return {landmarks,timestampMs,fps:15};
}

test("one wrist is enough for preview, torso translation and tiny jitter are ignored",()=>{
  const w=new WristSignal();
  w.sample(frame(0,.4),0);
  w.sample(frame(67,.401,.1),67);
  assert.equal(w.value(67),0);
  w.sample(frame(134,.5,.1),134);
  assert.equal(w.value(134),-1);
  assert.equal(w.value(314),0);
  w.clear();
  assert.equal(w.value(140),0);
});

test("hidden, stale, repeated and discontinuous samples never bridge motion",()=>{
  for (const [input,now] of [[frame(67,.6,0,.64),67],[frame(67,.6),248],
    [frame(0,.6),0],[frame(200,.6),200],[frame(60,.6),59]]) {
    const w=new WristSignal();
    w.sample(frame(0,.3),0);
    w.sample(input,now);
    assert.equal(w.value(now),0);
  }
});
