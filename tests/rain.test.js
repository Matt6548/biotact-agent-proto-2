import test from "node:test";
import assert from "node:assert/strict";
import {rainFlame} from "../src/air/rain.js";
import {Wick} from "../src/air/wick.js";

test("Rain follows delayed gusts in both directions, with no time-dependent score",()=>{
  for(const direction of [-1,1]){
    const wick=new Wick();
    wick.reset(0);
    const arrival=wick.send({flow:.34,direction,out:false,at:0},0,"middle");
    assert.equal(rainFlame(wick.draw(arrival-1),0,0).angle,0);
    const sample=wick.draw(arrival+100);
    const before={...sample};
    const view=rainFlame(sample,0,0);
    assert.equal(Math.sign(view.angle),direction);
    assert.ok(view.glow>.5);
    assert.deepEqual(sample,before);
    assert.equal(wick.outAt,null);
  }
});
test("Rain keeps the outgoing flare short and ignites from zero without clearing the smoke",()=>{
  const wick=new Wick();
  const arrival=wick.send({flow:1,direction:-1,out:true,at:10},10,"near")+10;
  assert.ok(rainFlame(wick.draw(arrival),0,0).glow>0);
  assert.equal(rainFlame(wick.draw(arrival+155),0,.155).glow,0);
  wick.reset(arrival+550);
  const restart=wick.draw(arrival+550);
  assert.equal(restart.trail.direction,-1);
  assert.equal(rainFlame(restart,0,0).glow,0);
  assert.ok(rainFlame(wick.draw(arrival+950),0,0).glow>.5);
});
