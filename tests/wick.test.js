import test from "node:test";
import assert from "node:assert/strict";
import {Wick} from "../src/air/wick.js";
import {soundtrack} from "../src/air/score.js";

test("a gust reaches the wick later at longer distances, independent of rendering cadence",()=>{
  for (const [distance,ms] of [["near",24],["middle",55],["far",115]]) {
    for(const skip of [false,true]){
      const w=new Wick();
      w.send({direction:-1,at:100,flow:.55,out:true},100,distance);
      if(!skip) assert.equal(w.draw(99+ms).extinguished,false);
      assert.equal(w.draw(300).extinguished,true);
      assert.equal(w.outAt,100+ms);
      w.reset(490);
      assert.ok(w.draw(500).ignition<.1);
      assert.equal(w.draw(900).ignition,1);
    }
  }
});

test("a reset clears queued air and does not replay a delayed effect",()=>{
  const w=new Wick(), gust={direction:1,at:0,flow:.9,out:true};
  w.send(gust,0,"far");
  w.reset();
  w.send(gust,181,"near");
  assert.equal(w.draw(300).extinguished,false);
});

test("original audio has a full 15-second finite signal without clipping",()=>{
  const audio=soundtrack();
  assert.equal(audio.length,15*24000);
  assert.ok(audio.every(x=>Number.isFinite(x) && Math.abs(x)<1));
  assert.ok(audio.some(x=>Math.abs(x)>.15));
});

test("faster air arrives earlier, without overtaking a pending front",()=>{
  const puff=flow=>({direction:1,flow,at:10,out:false});
  const send=flow=>new Wick().send(puff(flow),10,"far");
  assert.ok(send(.25)>send(.55) && send(.55)>send(.85));
  const w=new Wick();
  const a=w.send(puff(.25),10,"far");
  assert.equal(w.send(puff(.85),15,"far")+5,a);
  assert.equal(w.send({...puff(.85),at:NaN},15,"near"),undefined);
  assert.equal(w.pending.length,2);
});

test("a puff entirely between frames leaves the same lean, glow and return",()=>{
  for(const end of [121,181,256,320,655,1500]) {
    function trace(step) {
      const w=new Wick();
      for (const at of [10,100,195]) if(at<end) w.send({at,direction:-1,flow:.63,out:false},at,"middle");
      for(let t=0;t<end;t+=step) w.draw(t);
      return w.draw(end);
    }
    const a=trace(7), b=trace(2e3);
    for(const key of ["tilt","heat","instability","flow"]) assert.ok(Math.abs(a[key]-b[key])<1e-10,key);
    assert.ok(a.heat>0 && a.heat<1 && !a.extinguished);
  }
});

test("longer airflow cools more, the ember fades and relight warms it gradually",()=>{
  const w=new Wick();
  for (const at of [0,80,160]) w.send({at,direction:1,flow:.65,out:false},at,"middle");
  assert.ok(w.draw(120).heat>w.draw(270).heat);
  assert.ok(w.draw(400).heat<w.draw(950).heat);
  w.send({at:1000,direction:-1,flow:.6,out:true},1000,"middle");
  assert.ok(w.draw(1100).heat>w.draw(1900).heat);
  const before=w.draw(2000).heat;
  w.reset(2000);
  assert.equal(w.draw(2000).heat,before);
  assert.ok(w.draw(2300).heat>before && w.draw(3600).heat>.98);
});
