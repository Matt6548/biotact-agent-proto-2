import test from "node:test";
import assert from "node:assert/strict";
import {audit} from "./v45-human/audit.mjs";
import {phaseProbe} from "./v45-human/geometry.mjs";
import {relativeProbe} from "./v45-human/relative.mjs";

const rest={angle:60,reach:.2,forward:.15,side:0,vertical:0};
const full={...rest,angle:145,reach:.46,forward:.4};
const pair=(L=rest,R=rest)=>({L,R});
const start=[pair(),pair()],reach=[pair(full),pair(full)];

function observed(trace,away=[]){
  const b=phaseProbe(true),c=relativeProbe(),d=relativeProbe();
  return trace.map((arms,i)=>{
    const stamp=i*40,cue=away.includes(i)?"unknown":"front";
    return {i,stamp,cue,directed:{side:b(stamp,arms)},relative:{side:c(stamp,arms)},
      oriented:{side:d(stamp,cue==="front"?arms:null)}};
  });
}
function check(trace,from=0,away=[]){
  return audit(trace,observed(trace,away),[[from,trace.length-1,"L"]],"native");
}

test("confirmation can depend entirely on the frames preceding the label",()=>{
  for(const {warm,cold} of check([...start,...reach],2)){
    assert.deepEqual(warm.events,[3]);
    assert.equal(warm.priorPairs,2);
    assert.deepEqual(cold.events,[]);
    assert.equal(cold.best.gate,"history");
  }
});
test("a single eligible endpoint is not a confirmation",()=>{
  for(const {warm} of check([...start,reach[0],pair()])){
    assert.deepEqual(warm.eligible,[2]);
    assert.equal(warm.best.gate,"adjacent");
    assert.deepEqual(warm.events,[]);
  }
});
test("each pair must meet angle, distance and direction simultaneously",()=>{
  const rows=[pair({...rest,reach:.45}),pair({...rest,angle:142}),pair(full),pair(full)];
  for(const {warm} of check(rows)){
    assert.equal(warm.best.gate,"reach");
    assert.equal(warm.best.reach,.01);
    assert.deepEqual(warm.events,[]);
  }
  for(const [change,expected] of [[{angle:70},"angle"],[{side:.4},"direction"]]){
    for(const {warm,key} of check([...start,pair({...full,...change})]))
      assert.equal(warm.best.gate,key==="B"&&change.angle?"endpoint":expected);
  }
});
test("head loss clears D while B and C retain the previous eligible sample",()=>{
  const items=check([...start,...reach],0,[2]);
  assert.deepEqual(items.map(x=>x.warm.events),[[3],[3],[]]);
  assert.equal(items[2].warm.counts.missing,1);
});
test("both arms, short extension, ambiguity and repeated attempts preserve raw decisions",()=>{
  const short={...full,angle:113};
  assert.deepEqual(check([...start,pair(short),pair({...short,angle:125})])
    .map(x=>x.warm.best.gate),["endpoint","settle","settle"]);
  for(const {warm} of check([...start,pair(full,full),pair(full,full)]))
    assert.equal(warm.counts.tie,1);
  for(const {warm} of check([...start,...reach,...start,...reach]))
    assert.equal(warm.counts.globalWait,1);
  for(const {warm} of check([...start,...reach,...start,...start,...start,...reach]))
    assert.equal(warm.counts.handWait,1);
});
test("fixed timeline, mirror labels and detector agreement are mandatory",()=>{
  const arms=[...start,...reach].map(a=>pair(a.R)),rows=observed(arms);
  assert.deepEqual(audit(arms,rows,[[0,3,"R"]],"mirror").map(x=>x.hand),["L","L","L"]);
  rows[3].relative.side="R";
  assert.throws(()=>audit(arms,rows,[],"native"),/disagreement C/);
  rows[1].stamp=0;
  assert.throws(()=>audit(arms,rows,[],"native"),/ordered/);
});
test("state and eligibility agree with the frozen detectors over irregular observations",()=>{
  let seed=218;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
  const sample=()=>({...rest,angle:45+130*random(),reach:.15+.4*random(),
    forward:.45*random(),side:random()*.1});
  const trace=Array.from({length:4000},()=>random()<.04?null:pair(sample(),sample()));
  const rows=observed(trace,trace.flatMap((_,i)=>random()<.07?[i]:[]));
  const windows=Array.from({length:100},(_,i)=>[40*i,40*i+39,i%2?"R":"L"]);
  assert.equal(audit(trace,rows,windows,"native").length,300);
});
