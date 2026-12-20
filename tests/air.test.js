import test from "node:test";
import assert from "node:assert/strict";
import {AirFlow,AirCandle,demoFrame} from "../src/air/flow.js";
import {WristSignal} from "../src/features/wrist-feedback.js";

const aspect=16/9;
function run({hz=10,scale=1,ms=400,distance="middle",change=()=>{}}={}) {
  const flow=new AirFlow(), previous=new WristSignal();
  let out=false, top=0;
  const steps=ms*hz/1000;
  for (let i=0;i<=steps;i++) {
    const t=i*1000/hz, frame=demoFrame(i,steps,t);
    for (const p of frame.landmarks) if (p) {
      p.x=.5+(p.x-.5)*scale;
      p.y=.5+(p.y-.5)*scale;
    }
    change(frame,i);
    flow.sample(frame,t,aspect,distance);
    previous.sample(frame,t);
    top=Math.max(top,Math.abs(previous.value(t)));
    if (flow.latest?.out) out=true;
  }
  return {out,peak:flow.peak,top};
}

test("air only: a faster sweep at middle distance extinguishes at 10–30 Hz, slow and far do not",()=>{
  for (const hz of [10,15,20,25,30]) {
    const fast=run({hz}), slow=run({hz,ms:1000}), far=run({hz,distance:"far"});
    assert.ok(fast.out && !slow.out && !far.out);
    assert.ok(fast.peak>far.peak && far.peak>slow.peak);
    assert.ok(Math.abs(fast.peak-run().peak)<.02);
  }
});

test("same movement at half image scale: compare to the unnormalized preview",()=>{
  const a=run(), b=run({scale:.5});
  assert.ok(a.top>b.top);
  assert.ok(Math.abs(a.peak-b.peak)<1e-8 && a.out && b.out);
  assert.equal(run({scale:.2}).peak,0);
});

test("no effect from translating or uniformly rescaling a still body",()=>{
  const r=run({change:({landmarks:l},i)=>{
    l[15].x=.7;
    for (const p of l) if(p) {p.x=p.x*(1-i*.1)+.03*i;p.y*=1-i*.1;}
  }});
  assert.equal(r.peak,0);
});

test("a low, off-axis sweep gives less flow than the same sweep at chest height",()=>{
  const low=run({change:({landmarks:l})=>l[15].y=.94});
  assert.ok(low.peak<run().peak && !low.out);
});

test("a depth approach moves the simulated flame, a pure return does not",()=>{
  function depth(sign) {
    return run({change:(f,i)=>{
      f.landmarks[15].x=.66;
      const w=f.worldLandmarks=[];
      w[11]={x:.2,y:0,z:0};w[12]={x:-.2,y:0,z:0};w[15]={z:sign*i*.11};
    }});
  }
  assert.ok(depth(-1).out);
  assert.equal(depth(1).peak,0);
});

test("no extinguishing on a single glitch, reversal, switching hands, missing wrist or invalid geometry",()=>{
  for (const change of [
    ({landmarks:l},i)=>l[15].x=i===2?.42:.7,
    ({landmarks:l},i)=>l[15].x=i%2?.5:.7,
    ({landmarks:l},i)=>{if(i%2){l[16]=l[15];delete l[15];}},
    ({landmarks:l},i)=>{if(i===2)l[15].visibility=.64;},
    ({landmarks:l},i)=>{if(i===2)l[11].x=NaN;},
    (f,i)=>{if(i===2)f.timestampMs=100;},
  ]) assert.equal(run({change}).out,false);
});

test("stale, repeated and separated samples cannot join two halves of a sweep",()=>{
  for (const offset of [-300,0,181,500]) {
    const f=new AirFlow();
    f.sample(demoFrame(0,2,400),400,aspect,"near");
    f.sample(demoFrame(1,2,500),500,aspect,"near");
    f.sample(demoFrame(2,2,500+offset),500+offset,aspect,"near");
    assert.equal(f.latest,null);
  }
  const f=new AirFlow();
  assert.equal(f.sample(demoFrame(0,3,0),181,aspect,"near"),"late");
  f.sample(demoFrame(1,3,200),200,aspect,"near");
  assert.equal(f.latest,null);
});

test("visual spring returns to rest without producing a hit, an old extinguishing event is inert",()=>{
  for(const sign of [-1,1]) {
    const c=new AirCandle(), gust={at:0,flow:.38,direction:sign,out:false};
    c.update(0,gust);
    assert.ok(c.update(80,gust).tilt*sign>.2);
    for(let t=100;t<=1100;t+=20)c.update(t,gust);
    assert.ok(Math.abs(c.tilt)<.001);
    assert.equal(c.update(1200,{...gust,out:true}).extinguished,false);
    assert.equal(c.update(1300,{...gust,at:1300,out:true}).extinguished,true);
    c.reset();
    assert.equal(c.update(1400,null).extinguished,false);
  }
});

test("isolated depth jumps and small consecutive depth changes on a still image stay quiet",()=>{
  const still=run({change:(f,i)=>{
    f.landmarks[15].x=.66;
    const w=f.worldLandmarks=[];
    w[11]={x:.2,y:0,z:0};w[12]={x:-.2,y:0,z:0};
    w[15]={z:[0,-.14,0,-.06,-.13][i]};
  }});
  assert.equal(still.peak,0);
  assert.equal(run({change:(f,i)=>{f.landmarks[15].x=i===1?.5:.7;}}).peak,0);
});

test("10 and 11 Hz: 100 starting phases and both wrists, including a missing middle observation",()=>{
  for (const hz of [10,11]) for (const hand of [15,16]) {
    function extinguishes(phase,ms,distance,drop=null) {
      const f=new AirFlow();
      for (let i=-2;i<Math.ceil(ms*hz/1000)+3;i++) {
        if (i===drop) continue;
        const t=i*1000/hz+phase;
        const frame=demoFrame(Math.max(0,Math.min(ms,t)),ms,t+1000);
        if (hand===16) {
          const wrist=frame.landmarks[15];
          frame.landmarks[16]={...wrist,x:1-wrist.x};
          delete frame.landmarks[15];
        }
        f.sample(frame,t+1025,aspect,distance);
        if (f.latest?.out) return true;
      }
      return false;
    }
    for(let n=0;n<100;n++) {
      const phase=n*10/hz;
      assert.equal(extinguishes(phase,400,"middle"),true);
      assert.equal(extinguishes(phase,1000,"middle"),false);
      assert.equal(extinguishes(phase,400,"far"),false);
      // The gap exceeds 180 ms. Never fill it with a synthetic point.
      assert.equal(extinguishes(phase,400,"middle",2),false);
    }
  }
});

test("two large false changes in depth with a stationary image do not blow out the flame",()=>{
  for (const hz of [10,15,20,25,30]) {
    const result=run({hz,change:(frame,i)=>{
      frame.landmarks[15].x=.70;
      const w=frame.worldLandmarks=[];
      w[11]={x:.2,y:0,z:0};w[12]={x:-.2,y:0,z:0};
      w[15]={z:i===1?-.12:i===2?-.24:0};
    }});
    assert.equal(result.peak,0);
  }
});

test("nothing travels across a 200 ms observation gap",()=>{
  const f=new AirFlow();
  f.sample(demoFrame(0,4,0),0,aspect,"middle");
  f.sample(demoFrame(1,4,100),100,aspect,"middle");
  assert.equal(f.sample(demoFrame(3,4,300),300,aspect,"middle"),"gap");
  assert.equal(f.latest,null);
});

test("dragging only near the wick works in both directions, taps and off-axis drags do not",()=>{
  function sweep(y,seconds,direction=1) {
    const f=new AirFlow();
    let out=false;
    for (let i=0;i<=12;i++) {
      f.pointer(.5+direction*.6*(i/12-.5),y,seconds*1000*i/12,"middle");
      if (f.latest?.out) out=true;
    }
    return out;
  }
  for (const d of [1,-1]) {
    assert.ok(sweep(.4,.4,d));
    assert.ok(!sweep(.95,.4,d));
    assert.ok(!sweep(.4,1.4,d));
  }
  const f=new AirFlow();
  f.pointer(.5,.4,0,"near");
  assert.equal(f.peak,0);
});
