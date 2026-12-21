import {test} from "node:test";
import assert from "node:assert/strict";
import {SweepCoach} from "../src/air/sweep.js";
const sway={tilt:.24,extinguished:false},out={tilt:1,extinguished:true};

test("screen guidance waits for actual delivery, then for the final outcome",()=>{
  const c=new SweepCoach();
  c.begin(.15,.4,0);c.move(.55,.4);c.sent(200);c.end(195);
  assert.equal(c.read(sway,1,"middle",199),undefined);
  assert.equal(c.read(sway,0,"middle",200),undefined);
  assert.equal(c.read(sway,1,"middle",350),undefined);
  assert.equal(c.read(out,0,"middle",360),"success");
  assert.equal(c.bent,false);
  assert.equal(c.read(out,0,"middle",370),undefined);
});
test("two separate real gestures in either order, no credit for an unattended effect",()=>{
  for(const first of [sway,out]){
    const c=new SweepCoach();
    assert.equal(c.read(out,0,"near",0),undefined);
    const play=state=>{
      c.begin(.8,.4,0);c.move(.5,.4);c.sent(180);c.end(400);
      return c.read(state,0,"middle",410);
    };
    assert.equal(play(first),first===out?"success":"lean");
    assert.equal(play(first===out?sway:out),"both");
    c.reset();
    assert.equal(play(out),"success");
  }
});
test("a tap or a missed swipe never inherits the previous flame's residual tilt",()=>{
  const c=new SweepCoach();
  for(const [y,x,ms,expected] of [[.4,.2,450,"short"],[.4,.8,100,"rush"],[.8,.8,400,"aim"]]){
    c.begin(.2,y,0);c.move((.2+x)/2,y);c.move(x,y);c.end(ms);
    assert.equal(c.read(sway,0,"near",ms),expected);
  }
  assert.equal(c.bent,false);
});
test("distance hints, cancellation and clearing do not register a second gesture",()=>{
  const c=new SweepCoach();
  c.begin(.2,.4,0);c.sent(100);c.end(600);
  assert.equal(c.read(sway,0,"far",640),"distant");
  c.begin(.2,.4,800);c.cancel();
  assert.equal(c.read(out,0,"far",950),undefined);
  assert.equal(c.out,false);
  c.reset();
  assert.equal(c.bent,false);
});
