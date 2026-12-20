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
