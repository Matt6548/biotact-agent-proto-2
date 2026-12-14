// Denominators and times are those of v42-lab/measure. There are no image or landmark fields.
import {writeFileSync} from "node:fs";

const technical = new Set(["low-frame-rate","invalid-timestamp","tracking-gap","stale-frame"]);
const fresh = x => Number.isFinite(x.age) && x.age >= 0 && x.age <= 180;
const usable = x => x.ready && x.detected && fresh(x);
const clockOK = x => !x.gates.some(key=>technical.has(key));
const inc = (obj,key)=> { obj[key]=(obj[key]??0)+1; };
const ms = n=>Number(n.toFixed(3));

export function partition(samples,start,seconds) {
  const blocks=Array.from({length:seconds},()=>[]);
  const categories={}, overlaps={}, combinations={}, failedOverlaps={};
  let admitted=0, run=0, longest=0, last=null, tail=0, completeAdmitted=0;
  for(const x of samples) {
    const block=blocks[Math.floor((x.t-start)/1000)];
    if(block) block.push(x);
    else tail++;
    if(usable(x)) {
      admitted++;
      if(block) completeAdmitted++;
      run=last===null || x.primed || x.stamp<=last || x.stamp-last>180 ? 1 : run+1;
      longest=Math.max(longest,run);
      last=x.stamp;
    } else {
      run=0;
      last=null;
    }
  }
  const bins=blocks.map(rows=>{
    const n=rows.length;
    const recent=rows.filter(fresh);
    const detected=recent.filter(x=>x.detected && !x.gates.includes("no-pose"));
    const timely=detected.filter(clockOK);
    const qualified=timely.filter(x=>!x.gates.length);
    const ready=rows.filter(usable).length;
    const cause=ready>=20 ? "pass" : n<20 ? "tooFewReplies" : recent.length<20 ? "stale" :
      detected.length<20 ? "undetected" : timely.length<20 ? "clockGate" :
      qualified.length<20 ? "poseQuality" : "ui";
    inc(categories,cause);
    const causes={};
    for(const x of rows) {
      if(usable(x)) continue;
      const reasons=new Set(x.gates);
      if(!fresh(x)) reasons.add("age");
      if(!x.detected) reasons.add("no-pose");
      if(!reasons.size) reasons.add("ui");
      const key=[...reasons].sort().join("+");
      inc(combinations,key);
      inc(causes,key);
      for(const key of reasons) {
        inc(overlaps,key);
        if(cause!=="pass") inc(failedOverlaps,key);
      }
    }
    return {n,recent:recent.length,detected:detected.length,timely:timely.length,
      qualified:qualified.length,ready,cause,causes};
  });
  return {admitted,completeAdmitted,tail,longest,categories,overlaps,failedOverlaps,combinations,bins};
}

export function diagnostic({report:r,raw,activeStart:start,activeEnd:end,recoveryStart,recoveryEnd,out}) {
  const samples=raw.results.filter(x=>x.t>=start && x.t<end);
  const recovery=raw.results.find(x=>x.sourcePhase==="recovery" && x.t>=recoveryStart &&
    x.t<recoveryEnd && usable(x));
  const {bins,...summary}=partition(samples,start,r.seconds);
  const ready=(summary.categories.pass??0);
  const rejected=Object.values(summary.combinations).reduce((a,b)=>a+b,0);
  const primaryCounts=Object.values(summary.categories).reduce((a,b)=>a+b,0);
  const consistent=raw.results.every(x=>x.seenStamp===x.stamp && Number.isFinite(x.liveFPS) &&
    x.ready===x.passed && x.passed===(x.gates.length===0));
  r.breakdown={...summary,usableHz:ms(1000*summary.admitted/r.activeMs),
    usableRecoveryMs:recovery?ms(recovery.t-recoveryStart):null,
    verified:consistent && r.results===summary.completeAdmitted+rejected+summary.tail &&
      primaryCounts===r.seconds && ready===r.timing.useful};
  writeFileSync(out+"/quality.json",JSON.stringify({
    summary:r.breakdown,bins,
    fields:["reply","call","liveFPS","rawQuality","primed","reasons"],
    records:raw.results.map(x=>[x.t,x.stamp,x.liveFPS,x.passed,x.primed,x.gates]),
  }));
  console.log("V44_QUALITY "+JSON.stringify({variant:r.timing.variant,...r.breakdown}));
}
