import test from "node:test";
import assert from "node:assert/strict";
import {WristRecovery} from "../src/air/recovery.js";
import {AirFlow} from "../src/air/flow.js";

function seen(c,x,y,side=0,t=0){
  const hand={x,y};
  return c.observe("ready",t,side?[null,hand]:[hand,null],{[15+side]:hand});
}
test("Air recovery uses the mirrored edge of either wrist, after two misses only",()=>{
  for(const side of [0,1])for(const [x,y,key] of [[.94,.4,"moveRight"],[.01,.5,"moveLeft"],
      [.5,.01,"lowerHand"],[.5,.91,"liftHand"],[.5,.5,"wrist"]]){
    const c=new WristRecovery();
    assert.equal(seen(c,x,y,side),"ready");
    assert.equal(c.observe("wrist",100),"wrist");
    assert.equal(c.observe("wrist",200),key);
    assert.equal(seen(c,.5,.5,1-side,300),"ready");
    c.observe("wrist",400);
    assert.equal(c.observe("wrist",500),"wrist");
  }
});
test("Air edge hints expire and never bridge invalid time, lost shoulders, two wrists or a reset",()=>{
  for(const action of ["shoulders","late","gap","reset","both","silence","duplicate","timeout"]){
    const c=new WristRecovery();
    seen(c,.95,.5);
    c.observe("wrist",100);
    if(action==="reset")c.reset();
    else if(action==="both")c.observe("ready",160,[{},{}]);
    else if(action==="silence")c.observe("wrist",281);
    else if(action==="duplicate")c.observe("wrist",100);
    else if(action==="timeout")for(let n=200;n<=800;n+=100)c.observe("wrist",n);
    else c.observe(action,160);
    assert.equal(c.observe("wrist",action==="timeout"?900:300),"wrist",action);
  }
});
test("Air re-entry at the opposite edge cannot create wind across a loss",()=>{
  const flow=new AirFlow(),c=new WristRecovery();
  for(const [t,x] of [[0,.93],[95,null],[190,null],[285,.07]]){
    const p=x===null?null:{x,y:.4,z:null,width:.3};
    const status=flow.observe([p,null],t,t,"near");
    const hint=c.observe(status,t,[p,null],{15:p});
    if(t===190)assert.equal(hint,"moveRight");
    assert.equal(flow.latest,null);
    assert.equal(flow.peak,0);
  }
});
