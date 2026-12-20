import test from "node:test";
import assert from "node:assert/strict";
import {AirFlow} from "../src/air/flow.js";

const aspect=16/9, rates=[10,11,15,20,30];
const {sin,cos,hypot,sqrt}=Math;

// Orthographic camera. Rotate the entire skeleton, then scale and translate
// its image. Two rigid .29 segments meet at each articulated elbow.
function pose(t,{hand=11,mirror=1,motion,rotate=true,cropped=false}={}) {
  const q=.5-.5*cos(Math.PI*Math.min(1,t/.4)), phase=2*q-1;
  const yaw=rotate ? .64*phase : 0;
  const pitch=rotate && !cropped ? .36*phase : 0;
  const roll=rotate && !cropped ? .22*phase : 0;
  const landmarks=[], worldLandmarks=[];
  function add(i,x,y,z) {
    [x,z]=[x*cos(yaw)-z*sin(yaw),z*cos(yaw)+x*sin(yaw)];
    [y,z]=[y*cos(pitch)-z*sin(pitch),z*cos(pitch)+y*sin(pitch)];
    [x,y]=[x*cos(roll)-y*sin(roll),y*cos(roll)+x*sin(roll)];
    const scale=.46-.09*phase;
    worldLandmarks[i]={x:mirror*(x+.2*phase),y:y+.05*phase,z:z+.6*phase};
    landmarks[i]={x:.5+mirror*(scale*x+.09*phase),y:.32+scale*y*aspect,visibility:1};
  }
  for (const i of [11,12]) {
    const sign=i===11 ? 1 : -1;
    const shoulder=.2*sign;
    const dx=sign*(.08-(motion==="sweep" && i===hand ? .4*q : 0));
    const dy=.12, dz=-.12-(motion==="reach" && i===hand ? .4*q : 0);
    const bend=sqrt(.29**2-(dx*dx+dy*dy+dz*dz)/4)/hypot(dy,dz);
    add(i,shoulder,0,0);
    add(i+2,shoulder+dx/2,dy/2-bend*dz,dz/2+bend*dy);
    add(i+4,shoulder+dx,dy,dz);
    if (!cropped) add(i+12,.16*sign,.52,0);
  }
  return {timestampMs:1000*t,landmarks,worldLandmarks};
}

function series(options={},change=()=>{}) {
  const flow=new AirFlow(), hz=options.hz??10;
  let out=false, last=null;
  for(let j=0;j<=Math.ceil(hz*.4);j++) {
    const f=pose(j/hz,options);
    change(f,j);
    flow.sample(f,f.timestampMs+25,aspect,"middle");
    out||=!!flow.latest?.out;
    if (flow.latest) last=flow.latest;
  }
  return {peak:flow.peak,out,last};
}

test("rigid torso yaw, lean, roll, translation and zoom cannot create a gust",()=>{
  for(const hz of rates) for (const mirror of [-1,1]) for(const cropped of [false,true]) {
    assert.equal(series({hz,mirror,cropped}).peak,0);
    assert.equal(series({hz,mirror,cropped,rotate:false}).peak,0);
  }
});

test("an independent sweep or forward reach during a turn survives at either hand and reflection",()=>{
  for(const hz of rates) for(const hand of [11,12]) for(const mirror of [-1,1])
    for(const cropped of [false,true]) for(const motion of ["sweep","reach"]) {
      const opts={hz,hand,mirror,cropped,motion};
      const moving=series(opts), fixed=series({...opts,rotate:false});
      assert.ok(moving.out && fixed.out,JSON.stringify(opts));
      assert.ok(Math.abs(moving.peak-fixed.peak)<1e-10);
      if (motion==="sweep") assert.equal(moving.last.direction,mirror*(hand===11 ? 1 : -1));
    }
});

test("only relative path and elapsed seconds are added to the public gust",()=>{
  const {last}=series({motion:"sweep"});
  assert.deepEqual(Object.keys(last).sort(),["at","direction","duration","flow","out","travel"]);
  assert.ok(Math.abs(last.duration-.4)<1e-10 && Math.abs(last.travel-1)<1e-10);
});

test("geometry loss or a gap cannot bridge two fragments of a gesture",()=>{
  for (const change of [
    f=>f.landmarks[15].visibility=.649,
    f=>f.landmarks[23].visibility=.649,
    f=>f.worldLandmarks[11].x=NaN,
    f=>f.worldLandmarks[24]=null,
    f=>f.worldLandmarks[15]=null,
    f=>f.worldLandmarks=null,
    f=>f.worldLandmarks[13].z+=1,
  ]) assert.equal(series({motion:"sweep"},(f,j)=>{if (j===2) change(f);}).out,false);
  assert.equal(series({motion:"sweep"},(f,j)=>{if (j>=2) f.timestampMs+=81;}).out,false);
  assert.ok(series({motion:"sweep"},f=>{
    f.landmarks[15].visibility=.65;
    f.landmarks[13].visibility=0;
  }).out);
});

test("image-only fallback removes roll without suppressing a real sweep",()=>{
  function roll(f,j) {
    f.worldLandmarks=null;
    const angle=.25*(j-2);
    for(const p of f.landmarks) if(p) {
      const x=p.x-.5, y=(p.y-.32)/aspect;
      p.x=.5+x*cos(angle)-y*sin(angle);
      p.y=.32+aspect*(x*sin(angle)+y*cos(angle));
    }
  }
  assert.equal(series({rotate:false},roll).peak,0);
  assert.ok(series({rotate:false,motion:"sweep"},roll).out);
});

test("depth-only wrists drifting together during yaw stay quiet, an independent reach survives",()=>{
  function partial(reach) {
    return series({cropped:true},({worldLandmarks:w,landmarks:l},j)=>{
      const width=l[11].x-l[12].x;
      for(const i of [11,12]) {
        l[i+4].x=l[i].x+width*(j-2)*.16;
        l[i+4].y=l[i].y+width*.3*aspect;
        w[i+4]={z:w[i].z-.12-(reach && i===11 ? j*.1 : 0)};
      }
    });
  }
  assert.equal(partial(false).peak,0);
  assert.ok(partial(true).out);
});
