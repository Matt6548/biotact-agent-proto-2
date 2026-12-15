import test from "node:test";
import assert from "node:assert/strict";
import {holdout,segment} from "./v45-human/holdout.mjs";
import {clips} from "./v45-human/inputs.mjs";
import {checkTimeline,totals} from "./v45-human/summary.mjs";
import {score} from "./v45-human/score.mjs";

function rows(n){
  return Array.from({length:n},(_,i)=>({i,stamp:i*40,age:25,detected:true,ready:true,
    posture:null,mask:0,gates:[],releases:{},side:null}));
}

test("registered source windows partition 770 frames with five L, four R and 24 negatives",()=>{
  let count=0;
  const windows=holdout.flatMap(clip=>{
    const part=segment(clip);
    count+=part.frames;
    const samples=rows(part.frames);
    for(const [start,,label] of part.windows){
      if(["L","R"].includes(label))samples[start].side=label;
    }
    return score(samples,part.windows,"native");
  });
  assert.equal(count,770);
  assert.deepEqual(totals(windows),{L:{expected:5,matched:5},R:{expected:4,matched:4},
    misses:0,unresolvedPositive:0,wrongHandEvents:0,negatives:24,quiet:24,
    unresolvedNegative:0,rawNegativeEvents:0,extras:0});
});

test("the back-facing excerpt starts cold at source frame 400 and ends at 511",()=>{
  const s=segment(holdout[2]);
  assert.equal(s.offset,400);
  assert.equal(s.frames,112);
  assert.deepEqual(s.windows,[[0,15,"turn"],[16,35,"back"],[36,57,"back"],[58,80,"back"],[81,111,"back"]]);
  assert.throws(()=>segment({...holdout[2],frames:511}),/outside/);
  for(const clip of clips)assert.deepEqual(segment(clip),{offset:0,frames:clip.frames,windows:clip.windows});
});

test("insufficient negatives never inflate quiet and their events remain visible",()=>{
  const samples=rows(50);
  samples[1].side="R";
  samples[11].side="L";
  samples[12].side="R";
  samples[41].side="R";
  for(const row of samples.slice(20))row.ready=false;
  const w=score(samples,[[0,9,"L"],[10,19,"R"],[20,29,"R"],[30,39,"back"],[40,49,"back"]],"native");
  assert.deepEqual(totals(w),{L:{expected:1,matched:0},R:{expected:2,matched:1},
    misses:1,unresolvedPositive:1,wrongHandEvents:2,negatives:2,quiet:0,
    unresolvedNegative:2,rawNegativeEvents:1,extras:3});
});

test("fixed-clock replay rejects duplicated indices, missing frames and malformed start times or ages",()=>{
  checkTimeline(rows(4),4);
  assert.throws(()=>checkTimeline(rows(3),4),/frame count/);
  for(const changes of [{i:1},{stamp:40},{stamp:NaN},{age:null},{age:Infinity}]){
    const samples=rows(4);
    Object.assign(samples[2],changes);
    assert.throws(()=>checkTimeline(samples,4),/invalid observation at 2/);
  }
});
