import test from "node:test";
import assert from "node:assert/strict";
import {cuts,lines,frameAt} from "../src/ink/cuts.js";
import {HIT,RATE,LENGTH,rainScore} from "../src/ink/sound.js";

test("One Day holds the chamber, extends and returns. Every drawing survives a 30 fps export",()=>{
  const seen=new Set();
  for(let n=0;n<30*LENGTH;n++){
    const f=frameAt(n/30);
    seen.add(f.at);
    if(f.t<HIT && f.art==="strike")assert.ok(f.cell<5);
  }
  assert.equal(seen.size,cuts.length);
  assert.deepEqual(cuts.filter(([t,a])=>t>=HIT-.36&&a==="strike").map(c=>c[2]),[2,3,4,5,6,7,8]);
  assert.equal(frameAt(HIT).cell,5);
  assert.equal(frameAt(17.13).cell,3);
  assert.equal(frameAt(1e6).end,true);
  assert.deepEqual(frameAt(NaN),frameAt(0));
});

test("the question, a silent beat and the answer stay in register in three languages",()=>{
  for(let j=0;j<3;j++){
    assert.equal(frameAt(HIT,j).words,"");
    for(const cue of lines) {
      assert.ok(cue[j+2]);
      assert.equal(frameAt(cue[0],j).words,cue[j+2]);
      assert.equal(frameAt(cue[1],j).words,"");
    }
  }
});

test("the foley score is bounded and falls quiet before the stroke",()=>{
  const a=rainScore();
  assert.equal(a.length,LENGTH*RATE);
  assert.ok(a.every(x=>Number.isFinite(x)&&Math.abs(x)<1));
  const energy=t=>a.slice(t*RATE,(t+.13)*RATE).reduce((sum,x)=>sum+x*x,0);
  assert.ok(energy(HIT)>energy(HIT-.59)*10);
  assert.equal(Math.abs(a.at(-1)),0);
});

import {ScreenSweep} from "../src/ink/sweep.js";
test("screen gestures do not resend old gusts, bridge stale data or count an abrupt reversal",()=>{
  for(const sign of [1,-1]){
    const sweep=new ScreenSweep();
    const x=n=>.5+sign*n*.05;
    for(const i of [-3,-2,-1])sweep.move(x(i),.4,(i+3)*35,(i+3)*35);
    assert.ok(sweep.flow.latest);
    assert.equal(sweep.move(x(0),.4,75,75),null);
    assert.equal(sweep.move(x(-1),.4,81,81),null);
    assert.equal(sweep.move(x(-2),.4,112,112),null);
    assert.equal(sweep.move(x(-3),.4,145,326),null);
    assert.equal(sweep.move(x(-4),.4,342,342),null);
    sweep.reset();
    for(let i=0;i<=60;i++)assert.equal(sweep.move(.5,.4,i*10,i*10),null);
  }
});
test("frame bunching in the drawing still allows a complete sweep in either direction",()=>{
  for(const sign of [1,-1]){
    const sweep=new ScreenSweep();
    const dt=[0,14,31,10,27,29,13,20,9,25,22,20,21,22,13,12];
    let t=0,out;
    for(let k=0;k<dt.length;k++){
      t+=dt[k];
      const g=sweep.move(.5+sign*.04*(k-8),.4,t,t+3);
      if(g?.out)out=g;
    }
    assert.equal(out?.direction,sign);
  }
});
