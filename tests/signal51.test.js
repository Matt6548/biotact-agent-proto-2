import test from "node:test";
import assert from "node:assert/strict";
import {AirFlow} from "../src/air/flow.js";
import {smallInFrame,wrists} from "../src/air/body.js";
import {Wick} from "../src/air/wick.js";

const aspect=16/9;
function arm(t,travel,{hand=11,mirror=1,cropped=false}={}) {
  const landmarks=[],worldLandmarks=[];
  for(const id of [11,12]) {
    const side=id===11 ? 1 : -1;
    function add(index,x,y,z){
      worldLandmarks[index]={x:mirror*x,y,z};
      landmarks[index]={x:.5+mirror*x*.5,y:.32+y*aspect*.5,visibility:1};
    }
    const shoulder=side*.2;
    add(id,shoulder,0,0);
    if(!cropped)add(id+12,side*.16,.52,0);
    if(id!==hand)continue;
    const dx=side*(.08-.4*travel);
    add(id+2,shoulder+dx/2,.31,.01);
    add(id+4,shoulder+dx,.12,-.12);
  }
  return {timestampMs:t,landmarks,worldLandmarks};
}
const send=(f,p,delay=25)=>f.sample(p,p.timestampMs+delay,aspect,"middle");

test("a sparse co-moving forearm starts a bounded lean before a missed peak on either side",()=>{
  for(const hz of [10,11])for(const hand of [11,12])for(const mirror of [1,-1])for(const cropped of [false,true]){
    const f=new AirFlow(), w=new Wick(), opts={hand,mirror,cropped}, dt=1000/hz;
    send(f,arm(0,0,opts));
    send(f,arm(dt,.25,opts));
    const gust=f.latest;
    assert.ok(gust && gust.flow>.02 && gust.flow<=.14 && !gust.out);
    assert.equal(gust.direction,mirror*(hand===11?1:-1));
    assert.ok(Math.abs(gust.duration-dt/1000)<1e-9);
    assert.ok(Math.abs(gust.travel-.25)<1e-9);
    w.send(gust,gust.at,"middle");
    assert.ok(w.draw(dt*3+25).tilt*gust.direction>.05);
    assert.equal(send(f,arm(dt*3,.9,opts)),"gap");
    assert.equal(f.latest,null);
    send(f,arm(dt*4,1,opts));
    assert.equal(f.latest,null);
    assert.ok(Math.abs(w.draw(1800).tilt)<.001);
    assert.equal(w.outAt,null);
  }
});

test("an unsupported wrist jump, pose inconsistency, reversal or stale input gets no early cue",()=>{
  for(const change of [
    (a,b)=>{b.landmarks[13].visibility=.649;},
    (a,b)=>{b.worldLandmarks[13]=a.worldLandmarks[13];},
    (a,b)=>{b.worldLandmarks[13].x+=.15;},
    (a,b)=>{b.worldLandmarks[13].z+=.3;},
    (a,b)=>{b.worldLandmarks[13].x=NaN;},
    (a,b)=>{b.landmarks[15].x=a.landmarks[15].x;},
    (a,b)=>{b.landmarks[15].x=a.landmarks[15].x+.04;},
    (a,b)=>{b.worldLandmarks[15]=null;},
    (a,b)=>{b.landmarks[23].visibility=.4;},
    (a,b)=>{b.timestampMs=181;},
    (a,b)=>{b.timestampMs=0;},
    (a,b)=>{b.timestampMs=50;},
    (a,b)=>{b.landmarks[15].visibility=.649;},
    ()=>181,
  ]) {
    const f=new AirFlow(),a=arm(0,0),b=arm(100,.25);
    const delay=change(a,b);
    send(f,a);
    send(f,b,delay);
    assert.equal(f.latest,null,String(change));
    assert.equal(f.peak,0);
  }
});

test("the early cue cannot extinguish even at high speed or alter the subsequent confirmed gust",()=>{
  const a=new AirFlow(),b=new AirFlow();
  for(const [i,travel] of [0,.25,.55,.83,1].entries()){
    const p=arm(i*100,travel);
    send(a,p);
    p.landmarks[13].visibility=.5;
    send(b,p);
    if(i===1){
      assert.equal(a.latest.out,false);
      assert.equal(b.latest,null);
    }else assert.deepEqual(a.latest,b.latest);
  }
  assert.equal(a.peak,b.peak);
  const f=new AirFlow();
  send(f,arm(0,0));
  send(f,arm(150,.75));
  assert.ok(f.latest && f.latest.flow<=.14 && !f.latest.out);
});

test("a narrow shoulder span prompts reframing only with both shoulders in view",()=>{
  const packet=arm(0,0);
  const a=packet.landmarks[11],b=packet.landmarks[12];
  a.x=.535;b.x=.465;
  assert.ok(smallInFrame(packet,aspect));
  assert.equal(wrists(packet,aspect),null);
  a.visibility=.649;
  assert.equal(smallInFrame(packet,aspect),false);
  a.visibility=1;
  a.x=.55;
  assert.equal(smallInFrame(packet,aspect),false);
  assert.ok(wrists(packet,aspect));
  assert.equal(smallInFrame(packet,NaN),false);
});
