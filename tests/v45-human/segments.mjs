// Offline replay only. Decisions stay on the actual release tick.
// Never return points, even when an interval fails more than one criterion.
import {forwardTravel} from "../../src/core/body-direction.js";
import {straightnessScore} from "../../src/core/motion-model.js";

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const reach=s=>distance(s.point,s.origin);

export function failures(e,c,forward,stance) {
  return [
    [e.peakSpeed<c.minPeakSpeed,"peak"],
    [e.durationMs<c.minDurationMs,"duration"],
    [e.durationMs>c.maxDurationMs,"timeout"],
    [e.displacement<c.minDisplacement,"distance"],
    [e.straightness<c.minStraightness,"straightness"],
    [e.extension<c.minExtension,"extension"],
    [!forward,"direction"],
    [!!stance,"stance"]
  ].filter(([bad])=>bad).map(([,reason])=>reason);
}

// Select geometry independently of the annotated windows and expected side.
// Trim the tail at the maximum body-relative advance after speed onset.
// Optionally include one extra frame of history for the trailing median.
export function segment(samples,onset,c,early) {
  let start=Math.max(0,onset-1),end=onset;
  if(early&&start>0&&samples[start-1].bodyPoint.forward<samples[start].bodyPoint.forward)start--;
  for(let j=onset+1;j<samples.length;j++)
    if(samples[j].bodyPoint.forward>samples[end].bodyPoint.forward)end=j;
  return evaluate(samples,start,end,c,onset);
}

function evaluate(samples,start,end,c,onset){
  const a=samples[start],b=samples[end];
  const path=samples.slice(start,end+1);
  const metrics={
    durationMs:b.t-a.t,
    peakSpeed:Math.max(0,...path.slice(1).map(s=>s.speed)),
    displacement:distance(a.point,b.point),
    straightness:straightnessScore(path.map(s=>s.point)),
    extension:reach(b)-reach(a)
  };
  const forward=forwardTravel(a.bodyPoint,b.bodyPoint,c.minDisplacement).ok;
  const veto=samples.slice(Math.min(start,Math.max(0,onset-1))).some(s=>s.bodyPoint.stance);
  return {metrics,blocked:failures(metrics,c,forward,veto),trim:samples.at(-1).t-b.t};
}

// Diagnostic only. At the actual release, could ANY contiguous interval
// spanning speed onset have met every test? No scoring or backdating.
// Include up to four samples before onset, and never count speed from
// the approach outside the selected interval.
export function survey(history,onset,c) {
  let tried=0,passed=0;
  const blocked={};
  for(let start=Math.max(0,onset-4);start<onset;start++){
    for(let end=onset;end<history.length;end++){
      if(end-start<2)continue;
      const candidate=evaluate(history,start,end,c,onset);
      tried++;
      if(!candidate.blocked.length)passed++;
      for(const b of candidate.blocked)blocked[b]=(blocked[b]||0)+1;
    }
  }
  return {tried,passed,blocked};
}

export function auditEngine(Engine,mode) {
  const engine=new Engine();
  for(const d of Object.values(engine.analyzer.detectors)) {
    const update=d.update.bind(d),reset=d.reset.bind(d);
    let history=[],onset=null;
    d.reset=()=>{history=[];onset=null;d.audit=null;d.lastProbe=null;reset();};
    d.update=s=>{
      d.audit=null;
      if(!d.active)history=history.slice(-4);
      history.push(s);
      const prior=d.lastStrikeAt,was=d.active;
      const original=update(s);
      if(!was&&d.active)onset=history.length-1;
      if(!was||d.active||d.lastProbe?.t!==s.t)return original;
      const e=d.lastProbe,c=d.config;
      const forward=forwardTravel(d.bodyStart,s.bodyPoint,c.minDisplacement).ok;
      const originalBlocks=failures(e,c,forward,d.stanceIssue);
      if(Boolean(original)!==(originalBlocks.length===0))throw Error("audit parity");
      if(mode==="audit"){
        d.audit={blocked:originalBlocks,survey:survey(history,onset,c),duration:e.durationMs,peak:e.peakSpeed,
          straightness:e.straightness,extension:e.extension};
        return original;
      }
      const result=segment(history,onset,c,mode==="early");
      d.audit={blocked:result.blocked,trim:result.trim};
      d.lastProbe={...e,...result.metrics,detected:!result.blocked.length};
      if(result.blocked.length){d.lastStrikeAt=prior;return null;}
      d.lastStrikeAt=s.t;
      return d.lastProbe;
    };
  }
  engine.start();
  return engine;
}
