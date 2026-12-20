import test from "node:test";
import assert from "node:assert/strict";
import {duration,passes,pose,simulation,stop,wick} from "../src/still/rig.js";
import {score,rate} from "../src/still/score.js";

const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,[a,b].join(" / "));

test("all eight bone lengths, stance and protected wick gap through 2641 poses",()=>{
  const planted=pose(0).front.end;
  for(let i=0;i<=duration*240;i++){
    const p=pose(i/240);
    for(const arm of [p.guard,p.punch]){
      near(dist(arm.base,arm.joint),.322);
      near(dist(arm.joint,arm.end),.362);
    }
    for(const leg of [p.front,p.back]){
      near(dist(leg.base,leg.joint),.47);
      near(dist(leg.joint,leg.end),.45);
    }
    near(dist(planted,p.front.end),0);
    const {pitch:a,back:{end:b}}=p;
    near(b.x+.176*Math.cos(a)-.072*Math.sin(a),-.243);
    near(b.y-.072*Math.cos(a)-.176*Math.sin(a),0);
    assert.ok(Math.max(p.punch.end.x,p.guard.end.x)+.06<wick.x-.08);
  }
});
test("hip rotation leads the shoulder, interrupted motion returns smoothly to guard",()=>{
  const p=pose(5.87);
  assert.ok(p.hips>p.ribs && p.ribs>p.hand);
  const q=pose(6.55);
  assert.ok(q.hand<q.ribs && q.ribs<q.hips);
  let last=pose(stop);
  for(let i=1;i<=180;i++){
    const next=pose(stop+i/240);
    assert.ok(next.punch.end.x<=last.punch.end.x+.0002);
    assert.ok(dist(last.punch.end,next.punch.end)<.011);
    last=next;
  }
  for(const key of ["head","pelvis","wrist"])near(dist(pose(0)[key],pose(duration)[key]),0);
});
test("two reaches, one extinction, no clock-triggered flame on a frozen rig",()=>{
  const sim=simulation();
  assert.ok(sim.at(passes[0].end).state.tilt>.45);
  assert.equal(sim.at(passes[0].end).state.extinguished,false);
  assert.equal(sim.impulses.filter(i=>i.out).length,1);
  assert.equal(sim.at(stop-.02).state.extinguished,false);
  assert.equal(sim.at(stop+.02).state.extinguished,true);
  assert.ok(sim.at(stop+2.99).state.extinguished);
  assert.ok(sim.at(stop+3.05).state.ignition<1);
  assert.equal(sim.at(stop+3.5).state.ignition,1);
  const frozen=simulation(()=>pose(2));
  assert.equal(frozen.impulses.length,0);
  assert.equal(frozen.at(stop+.45).state.extinguished,false);
});
test("seeking backwards and render cadence do not alter the wick",()=>{
  const sim=simulation(),key=sim.at(6.182);
  for(const hz of [10,11,24,30,60,120]){
    for(let i=0;i<=hz*duration;i++)sim.at(i/hz);
    assert.deepEqual(sim.at(6.182),key);
  }
});
test("original score is bounded and fades at both ends",()=>{
  const a=score();
  assert.equal(a.length,duration*rate);
  assert.ok(a.every(v=>Number.isFinite(v)&&Math.abs(v)<=1));
  near(a[0],0);assert.ok(Math.abs(a.at(-1))<.001);
});
