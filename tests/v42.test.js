import test from "node:test";
import assert from "node:assert/strict";
import { OriginalProgress, clearPractice, originalHint, recentSessions, savePractice } from "../src/features/original-progress.js";
import { localize } from "../src/original-language.js";
import { TrackingRenderBudget } from "../src/render/tracking-render-budget.js";

function frame(log, timestampMs, fields = {}, now = timestampMs) {
  log.observe({timestampMs, fps:20, valid:true, ...fields}, now);
}

test("only consecutive accepted Pose intervals enter the journal", () => {
  const log = new OriginalProgress();
  for (let t=0; t<=1000; t+=50) frame(log,t,{confirmed:t===100});
  assert.equal(log.seconds,1);
  assert.equal(log.movements,1);
  frame(log,1050,{valid:false,confirmed:true});
  frame(log,1100);
  frame(log,1150,{fps:19,confirmed:true});
  frame(log,1200);
  frame(log,1500);
  log.interrupt();
  frame(log,1550);
  assert.equal(log.validMs,1000);
  assert.equal(log.movements,1);
});

test("duplicates, rewinds, future and stale results cannot extend tracked time", () => {
  const log = new OriginalProgress();
  frame(log,10);
  for (const [t,now] of [[10,21],[4,22],[NaN,23],[25,24],[50,231]]) {
    frame(log,t,{confirmed:true},now);
  }
  frame(log,250);
  frame(log,300);
  assert.equal(log.validMs,50);
  assert.equal(log.movements,0);
});

test("stall outranks low cadence, recovery and interruption clear the warning", () => {
  const log = new OriginalProgress();
  for (let t=0;t<=3000;t+=100) frame(log,t,{fps:10});
  assert.equal(log.status(3000),"slow");
  assert.equal(log.status(4001),"stalled");
  frame(log,4100);
  assert.equal(log.status(4100),"receiving");
  log.interrupt();
  assert.equal(log.status(8000),"waiting");
});

test("position, low rate, lightweight and stall suggestions have RU, UZ, EN copy", () => {
  for (const key of ["no-pose","poor-framing","arm-occluded","low-visibility","low-frame-rate","tracking-gap",""]) {
    for (const state of ["slow","stalled","receiving"]) {
      const hint = originalHint(key?[key]:[], state, false);
      for (const lang of ["uz","en"]) assert.doesNotMatch(localize(lang,hint),/[а-яё]/i);
    }
  }
  assert.notEqual(originalHint([],"slow",true),originalHint([],"slow",false));
  assert.equal(originalHint(["no-pose"],"slow"),originalHint(["no-pose"],"receiving"));
});

class Memory extends Map {
  get length() {return this.size;}
  key(i) {return Array.from(this.keys())[i];}
  setItem(k,v) {this.set(k,v);}
  getItem(k) {return this.get(k);}
  removeItem(k) {this.delete(k);}
}
test("journal caps independent keys at 30 and clears only candle aggregates", () => {
  const storage = new Memory([["svecha.studio.language","uz"],["svecha.original.budget","true"]]);
  savePractice(storage,{seconds:0,movements:1});
  assert.equal(recentSessions(storage).length,0);
  for (let i=1;i<=40;i++) savePractice(storage,{seconds:i,movements:2,landmarks:[]});
  assert.equal(recentSessions(storage).length,30);
  assert.equal(storage.size,32);
  for (const value of [...storage.values()].slice(2)) {
    assert.deepEqual(Object.keys(JSON.parse(value)),["at","seconds","movements"]);
  }
  clearPractice(storage);
  assert.deepEqual([...storage.values()],["uz","true"]);
});
test("invalid dates, corrupt records and nonnumeric totals are ignored", () => {
  const storage = new Memory();
  for (const [i,v] of ["{",null,{at:1e16,seconds:1,movements:1},{at:1,seconds:"10",movements:1}].entries()) {
    storage.setItem("svecha.original.session.v1."+i,JSON.stringify(v));
  }
  assert.deepEqual(recentSessions(storage),[]);
});
test("fixed profiles are idempotent, preserve original defaults and reset on stop", () => {
  const budget = new TrackingRenderBudget();
  assert.equal(budget.active,false);
  for(const [name,px,fps] of [["balanced",300000,24],["low",150000,20],["minimum",75000,15]]) {
    assert.equal(budget.setActive(true,name),true);
    assert.deepEqual(budget.tier,{name,maxPixels:px,renderFps:fps});
    assert.equal(budget.setActive(true,name),false);
  }
  budget.setActive(false);
  assert.equal(budget.active,false);
  budget.setActive(true);
  assert.equal(budget.tier.name,"balanced");
});

test("a silent worker interval does not count toward three seconds of low cadence", () => {
  const log = new OriginalProgress();
  for (const t of [0,200,400]) frame(log,t,{fps:5,valid:false});
  assert.equal(log.status(3999),"stalled");
  frame(log,4000,{fps:5,valid:false});
  assert.equal(log.status(4000),"receiving");
  for (let t=4200;t<=7000;t+=200) frame(log,t,{fps:5,valid:false});
  assert.equal(log.status(7000),"slow");
  assert.equal(log.validMs,0);
});
