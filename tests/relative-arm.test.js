import test from "node:test";
import assert from "node:assert/strict";
import {armComparison,headCue,relativeProbe} from "./v45-human/relative.mjs";
import {phaseProbe} from "./v45-human/geometry.mjs";

const rest={angle:43,reach:.21,forward:.20,vertical:0,side:0};
const short={...rest,angle:107,reach:.48,forward:.45};
const arm=(L=rest,R=rest)=>({L,R});
const seq=[arm(),arm(),arm(short),arm(short),arm(short)];
const play=(fn,rows)=>rows.map((x,i)=>fn(i*40,x));
function frame({mirror=1,face="front",rear=false}={}){
  const w=[],p=[];
  const joint=(i,x,y,z)=>{w[i]={x:x*mirror,y,z};p[i]={visibility:.99};};
  const sign=rear?-1:1;
  for(const k of [0,1]){
    const x=(2*k-1)*sign;
    joint(11+k,.2*x,-.5,0);
    joint(23+k,.15*x,0,0);
    joint(7+k,.08*x,-.68,0);
  }
  joint(0,face==="side" ? .1 : 0,-.68,face==="front"?-.1:face==="away" ? .1 : 0);
  return {landmarks:p,worldLandmarks:w};
}
test("short relative extension is recovered without an absolute 135 degree angle",()=>{
  assert.deepEqual(play(phaseProbe(true),seq).filter(Boolean),[]);
  assert.deepEqual(play(relativeProbe(),seq),[null,null,null,"L",null]);
  assert.deepEqual(play(relativeProbe(),seq.map(x=>arm(rest,x.L))).filter(Boolean),["R"]);
});
test("fast growth is not a settled endpoint and return is not an approach",()=>{
  const grow=[...seq.slice(0,3),arm({...short,angle:119}),arm({...short,angle:110})];
  assert.ok(play(relativeProbe(),grow).every(x=>!x));
  assert.ok(play(relativeProbe(),seq.slice().reverse()).every(x=>!x));
});
test("a sideways displacement or small angle change does not qualify",()=>{
  for(const changed of [{side:.3},{angle:90},{reach:.23},{forward:.28}]){
    const s=arm({...short,...changed});
    assert.ok(play(relativeProbe(),[arm(),arm(),s,s]).every(x=>!x));
  }
});
test("loss, tie, stale timestamp and reversed clock cannot bridge confirmations",()=>{
  for(const rows of [[...seq.slice(0,3),null,arm(short)],seq.map(x=>arm(x.L,x.L))])
    assert.ok(play(relativeProbe(),rows).every(x=>!x));
  for(const time of [80,70,261,NaN]){
    const probe=relativeProbe();
    play(probe,seq.slice(0,3));
    assert.equal(probe(time,arm(short)),null);
  }
});
test("head orientation across mirrors, backward posture and side view",()=>{
  for(const mirror of [-1,1]){
    assert.equal(headCue(frame({mirror})),"front");
    assert.equal(headCue(frame({mirror,rear:true,face:"away"})),"away");
    assert.equal(headCue(frame({mirror,face:"side"})),"unknown");
  }
});
test("absent or invalid face observations remain unknown",()=>{
  for(const value of [0,.6499,1.1,Infinity,NaN]){
    const f=frame();f.landmarks[7].visibility=value;
    assert.equal(headCue(f),"unknown");
  }
  const f=frame();f.worldLandmarks[8].z=NaN;
  assert.equal(headCue(f),"unknown");
  assert.equal(headCue({}),"unknown");
});
test("D vetoes a rear head cue for the same arm observations; no inference from missing face",()=>{
  for(const mirror of [-1,1])for(const [face,expected] of [["front",1],["away",0],["side",0]]){
    const compare=armComparison();
    const rows=seq.map((a,i)=>compare(i*40,a,frame({mirror,face,rear:face==="away"})));
    assert.equal(rows.filter(x=>x.relative).length,1);
    assert.equal(rows.filter(x=>x.oriented).length,expected);
    if(face==="side")assert.ok(rows.every(x=>x.cue==="unknown"));
  }
});
test("a turned head alone is not proof of torso orientation",()=>{
  assert.equal(headCue(frame({rear:false,face:"side"})),"unknown");
  // Counterexample with conflicting head and shoulder evidence, not a camera claim.
  assert.equal(headCue(frame({rear:true,face:"front"})),"front");
});
test("head loss before the decision clears only D's preparation",()=>{
  const compare=armComparison();
  const rows=seq.map((a,i)=>compare(i*40,a,i===2?{}:frame()));
  assert.deepEqual(rows.map(x=>x.relative).filter(Boolean),["L"]);
  assert.equal(rows.filter(x=>x.oriented).length,0);
});
