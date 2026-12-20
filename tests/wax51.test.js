import test from "node:test";
import assert from "node:assert/strict";
import {Wick,flameBend} from "../src/air/wick.js";

test("weak air has a clearer, symmetric silhouette without altering measured tilt or saturation",()=>{
  const lit=tilt=>flameBend(Object.freeze({tilt,extinguished:false}),0);
  assert.equal(lit(0),0);
  assert.equal(lit(1),1);
  assert.equal(lit(-1),-1);
  for (let i=1;i<100;i++) {
    const tilt=i/100;
    assert.ok(lit(tilt)>tilt);
    assert.equal(lit(tilt),-lit(-tilt));
    assert.ok(lit(tilt)<lit((i+1)/100));
  }
});

test("a reversal at 10–11 Hz leaves the previous lean continuously, even with skipped paints",()=>{
  for (const hz of [10,11]) for (const direction of [-1,1]) {
    const at=1000/hz;
    function trace(step,extinguish) {
      const wick=new Wick();
      wick.send({at:0,direction,flow:.19,out:false},0,"near");
      const flight=wick.send({at,direction:-direction,flow:.55,out:extinguish},at,"near");
      for(let t=0;t<at+flight;t+=step) wick.draw(t);
      return wick.draw(at+flight);
    }
    const before=trace(8,false), out=trace(8,true), skipped=trace(500,true);
    assert.ok(before.tilt*direction>.1 && !before.extinguished);
    assert.ok(out.extinguished && skipped.extinguished);
    assert.equal(flameBend(out,0),flameBend(before,0));
    assert.ok(Math.abs(flameBend(out,0)-flameBend(skipped,0))<1e-10);
    assert.equal(flameBend(out,.065),-direction);
    assert.equal(out.heat,before.heat);
  }
});

test("relighting only releases existing smoke and never replays the old gust",()=>{
  for(const elapsed of [0,40,600,3000]) {
    const wick=new Wick();
    const at=wick.send({at:0,direction:-1,flow:.55,out:true},0,"near");
    wick.draw(at);
    const start=at+elapsed;
    wick.reset(start);
    const initial=wick.draw(start);
    assert.equal(initial.extinguished,false);
    assert.equal(initial.ignition,0);
    assert.equal(initial.tilt,0);
    if(elapsed===600) {
      assert.deepEqual(initial.trail,{age:.6,emitted:.6,release:0,direction:-1});
      assert.deepEqual(wick.draw(start+190).trail,{age:.79,emitted:.6,release:.5,direction:-1});
    } else assert.equal(initial.trail,undefined);
    const lit=wick.draw(start+380);
    assert.equal(lit.trail,undefined);
    assert.equal(lit.ignition,1);
    assert.equal(lit.flow,0);
  }
});
