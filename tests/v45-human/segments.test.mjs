import test from "node:test";
import assert from "node:assert/strict";
import {StrikeDetector} from "../../src/core/strike-detector.js";
import {segment,failures,survey} from "./segments.mjs";
const c=new StrikeDetector().config;
function trace(values,speeds){
  return values.map((d,i)=>({point:{x:0,y:0,z:-d},origin:{x:0,y:0,z:0},t:40*i,
    speed:speeds[i],bodyPoint:{forward:d,vertical:0,side:0,stance:null}}));
}
const sequence=()=>trace([.2,.22,.32,.45,.31,.24],[0,.5,2.5,3.25,2.6,.4]);
test("direct part ending before release is assessed without assigning earlier confirmation time",()=>{
  const rows=sequence(),copy=structuredClone(rows);
  const a=segment(rows,2,c,false);
  assert.deepEqual(a.blocked,[]);
  assert.equal(a.trim,80);
  assert.equal(a.metrics.durationMs,80);
  assert.deepEqual(rows,copy);
  const s=survey(rows,2,c);
  assert.ok(s.passed>0&&s.passed<s.tried);
});
test("veto a stance issue even after the maximal advance",()=>{
  const rows=sequence();rows.at(-1).bodyPoint.stance="face-camera";
  assert.deepEqual(segment(rows,2,c,true).blocked,["stance"]);
  assert.equal(survey(rows,2,c).passed,0);
});
test("speed from the return leg cannot qualify the outward segment",()=>{
  const rows=sequence();
  rows[2].speed=rows[3].speed=2;
  assert.deepEqual(segment(rows,2,c,true).blocked,["peak"]);
});
test("all vetoes are visible and exact thresholds remain inclusive",()=>{
  const at={peakSpeed:c.minPeakSpeed,durationMs:c.minDurationMs,displacement:c.minDisplacement,
    straightness:c.minStraightness,extension:c.minExtension};
  assert.deepEqual(failures(at,c,true,false),[]);
  assert.deepEqual(failures({peakSpeed:1,durationMs:0,displacement:0,straightness:0,extension:-1},c,false,true),
    ["peak","duration","distance","straightness","extension","direction","stance"]);
  assert.deepEqual(failures({...at,durationMs:651},c,true,false),["timeout"]);
});
test("no preceding sample means no invented start, stillness and return give no passing segments",()=>{
  assert.equal(survey(sequence(),0,c).tried,0);
  for(const path of [[.2,.2,.2,.2],[.5,.4,.3,.2]])
    assert.equal(survey(trace(path,[0,3,3,.4]),1,c).passed,0);
});
test("body moving forwards without relative arm travel still fails",()=>{
  const rows=sequence();
  rows.forEach(row=>{row.bodyPoint.forward=.2;});
  assert.equal(survey(rows,2,c).passed,0);
  assert.ok(segment(rows,2,c,true).blocked.includes("direction"));
});
