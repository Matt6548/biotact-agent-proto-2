import test from "node:test";
import assert from "node:assert/strict";
import {score} from "./v45-human/score.mjs";

function trial(n,loss=[],badStance=[],sides={}) {
  const rows=Array.from({length:n},(_,i)=>({
    i,stamp:i*40,age:25,detected:true,ready:!loss.includes(i),mask:0,
    gates:loss.includes(i)?["arm-occluded"]:[],posture:badStance.includes(i)?"face-camera":null,
    side:sides[i]??null,releases:{}
  }));
  return score(rows,[[0,n-1,"R"]],"native")[0];
}

test("same counts as Choku crop 50–61: 8/12 and raw R at offset 7 are insufficient",()=>{
  // Controlled fixture, not a reconstruction of individual lost frames.
  const r=trial(12,[0,1,2,3],[],{7:"R"});
  assert.equal(r.admitted,8);
  assert.equal(r.verdict,"insufficient");
  assert.deepEqual(r.events,[[7,"R"]]);
  assert.equal(r.matchingEventMs,305);
  assert.equal(r.confirmMs,null);
});
test("a matching side does not override a long gap at 80 percent coverage",()=>{
  const r=trial(20,[4,5,6,7],[],{10:"R"});
  assert.equal(r.admitted,16);
  assert.equal(r.verdict,"insufficient");
  assert.equal(r.confirmMs,null);
});
test("insufficient stance coverage prevents confirmation even with a later raw event",()=>{
  const r=trial(10,[],[0,1,2],{4:"R"});
  assert.equal(r.verdict,"stance");
  assert.equal(r.matchingEventMs,185);
  assert.equal(r.confirmMs,null);
});
test("a raw match during a rejected frame cannot confirm an otherwise observable window",()=>{
  for(const r of [trial(10,[4],[],{4:"R"}),trial(10,[],[4],{4:"R"})]){
    assert.equal(r.verdict,"miss");
    assert.equal(r.extra,1);
    assert.equal(r.confirmMs,null);
  }
});
test("retain all raw events, count a later valid match once and preserve extras",()=>{
  const r=trial(10,[2,5],[],{2:"R",3:"L",4:"R",7:"R"});
  assert.equal(r.verdict,"matched");
  assert.equal(r.matchingEventMs,105);
  assert.equal(r.confirmMs,185);
  assert.equal(r.extra,3);
});
test("exact 80 percent with short gaps remains observable",()=>{
  const r=trial(10,[1,6],[],{7:"R"});
  assert.equal(r.verdict,"matched");
  assert.equal(r.confirmMs,305);
  assert.equal(r.extra,0);
});
