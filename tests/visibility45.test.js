import test from "node:test";
import assert from "node:assert/strict";
import {armMask} from "../src/core/arm-visibility.js";
import {ArmHint,originalHint} from "../src/features/original-progress.js";
import {localize} from "../src/original-language.js";
import {visibilityStats} from "./bosh-v45-pose/visibility.mjs";
import {score} from "./v45-human/score.mjs";
import {clips} from "./v45-human/inputs.mjs";

const sample=i=>({i,stamp:i*40,age:25,detected:true,ready:true,mask:0,gates:[],releases:{}});
test("all four joint thresholds, exact overlaps, no pose and stance reported separately",()=>{
  const rows=Array.from({length:16},(_,i)=>{
    const points=Array.from({length:33},(_,j)=>({visibility:j>=13&&j<=16&&(i & 1<<(j-13)) ? .649999 : .65}));
    assert.equal(armMask(points),i);
    return {...sample(i),mask:i,ready:i===0,posture:i===0?"face-camera":null};
  });
  rows.push({...sample(28),age:181,mask:armMask(null),ready:false,detected:false});
  const r=visibilityStats(rows);
  assert.deepEqual(r.below,[8,8,8,8]);
  assert.deepEqual(r.masks,Array(16).fill(1));
  assert.deepEqual([r.n,r.unknown,r.usable,r.gaps,r.late,r.stance["face-camera"]],[17,1,0,1,1,1]);
  assert.throws(()=>visibilityStats([{mask:16}]));
});
test("stable anatomical hint in three languages, never stale or carried across loss",()=>{
  const lost=["arm-occluded"],h=new ArmHint();
  for(const [mask,word] of [[1,"left elbow"],[2,"right elbow"],[4,"left wrist"],[8,"right wrist"]]){
    for(const t of [0,120,239])assert.equal(h.update(mask,t,lost),lost);
    const reasons=h.update(mask,240,lost);
    const ru=originalHint(reasons);
    assert.ok(localize("en",ru).includes(word));
    assert.notEqual(localize("uz",ru),ru);
    assert.equal(originalHint([...reasons,"poor-framing"]),originalHint(["poor-framing"]));
    assert.equal(h.update(mask,422,lost),lost);
    assert.deepEqual(h.update(mask,540,[...lost,"stale-frame"]),[...lost,"stale-frame"]);
    assert.equal(h.update(mask,670,lost),lost);
    assert.equal(h.update(15,750,lost),lost);
  }
  assert.deepEqual(lost,["arm-occluded"]);
});
test("a blind negative is unknown, wrong side and duplicates remain extra, mirror inverts labels",()=>{
  for(const clip of clips) {
    const rows=Array.from({length:clip.frames},(_,i)=>sample(i));
    for(let i=0;i<20;i++)Object.assign(rows[i],{ready:false,gates:["low-frame-rate"]});
    const [, [start,,hand]]=clip.windows;
    rows[start].side=rows[start+1].side=hand;
    rows[start+2].side=hand==="L"?"R":"L";
    const w=score(rows,clip.windows,"native"), m=score(rows,clip.windows,"mirror");
    assert.equal(w[0].verdict,"insufficient");
    assert.equal(w[1].extra,2);
    assert.equal(w[1].confirmMs,25);
    assert.equal(m[1].confirmMs,105);
    assert.equal(w.at(-1).verdict,"quiet");
    assert.throws(()=>score(rows,clip.windows.slice(1),"native"));
  }
});
