// Diagnostic comparators only. No application import and no access to cue labels.
import {torsoFrame,forwardTravel} from "../../src/core/body-direction.js";

const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const sides=["L","R"];

export function describeArm(body,shoulder,elbow,wrist){
  if(!body?.project||body.stance||![shoulder,elbow,wrist].every(finite))return null;
  const upper=dist(shoulder,elbow),lower=dist(elbow,wrist),reach=dist(shoulder,wrist);
  if(Math.min(upper,lower)<1e-6)return null;
  const cosine=(upper**2+lower**2-reach**2)/(2*upper*lower);
  const angle=Math.acos(Math.min(1,Math.max(-1,cosine)))*180/Math.PI;
  const {forward,side,vertical}=body.project(wrist,shoulder);
  if(![cosine,angle,reach,forward,side,vertical].every(Number.isFinite))return null;
  return {angle,reach,forward,side,vertical};
}

export function geometry(frame,analysis){
  if(!analysis.quality.ok||!frame.worldLandmarks||!frame.landmarks)return null;
  const age=frame.diagnostics?.frameToResultMs;
  if(!Number.isFinite(age)||age<0||age>180)return null;
  const world=frame.worldLandmarks,body=torsoFrame(world,frame.landmarks);
  const result={};
  for(const [offset,key] of sides.entries()){
    result[key]=describeArm(body,world[11+offset],world[13+offset],world[15+offset]);
    if(!result[key])return null;
  }
  return result;
}

export function phaseProbe(requireForward){
  let history=[],previous=null,global=-Infinity;
  const last={L:-Infinity,R:-Infinity},pending={},armed={L:true,R:true};
  function clear(){
    history=[];
    for(const hand of sides)pending[hand]=false;
  }
  return (time,arms)=>{
    if(!Number.isFinite(time)||!arms){clear();previous=null;return null;}
    if(previous!==null&&(time<=previous||time-previous>180)){
      clear();previous=null;return null;
    }
    previous=time;
    history=history.filter(x=>time-x.time<=400);
    const candidates=[];
    for(const hand of sides){
      const b=arms[hand];
      if(b.angle<135)armed[hand]=true;
      const eligible=armed[hand]&&b.angle>=135&&history.some(row=>{
        const a=row.arms[hand];
        return time-row.time>=80&&b.angle-a.angle>=25&&b.reach-a.reach>=.06&&
          (!requireForward||forwardTravel(a,b,.12).ok);
      });
      if(eligible&&pending[hand]){
        if(time-global>=300&&time-last[hand]>=350)candidates.push(hand);
        // Consume the attempt even on a tie or during refractory time.
        armed[hand]=false;
      }
      pending[hand]=eligible;
    }
    history.push({time,arms});
    if(candidates.length!==1)return null;
    const winner=candidates[0];
    global=last[winner]=time;
    return winner;
  };
}

// Retrospective window summaries only. Gaps break a pair. No world points
// or per-frame motion trajectories are exported by the browser.
export function summarize(trace,windows,mode){
  const round=n=>Math.round(n*1000)/1000;
  return windows.map(([start,end,label])=>{
    const hand=mode==="mirror"?({L:"R",R:"L"}[label]??label):label;
    const details={};
    for(const key of sides){
      let n=0,pairs=0,best=null,maxAdvance=null,maxAngle=null;
      for(let j=start;j<=end;j++){
        const b=trace[j]?.[key];
        if(!b)continue;
        n++;maxAngle=Math.max(maxAngle??-Infinity,b.angle);
        for(let k=j-1;k>=Math.max(start,j-10);k--){
          const a=trace[k]?.[key];
          if(!a)break;
          if(j-k<2)continue;
          pairs++;
          const {advance,transverse}=forwardTravel(a,b,.12);
          maxAdvance=Math.max(maxAdvance??-Infinity,advance);
          const angle=b.angle-a.angle;
          if(!best||angle>best.angle)
            best={from:k,to:j,angle,reach:b.reach-a.reach,advance,transverse,vertical:b.vertical-a.vertical};
        }
      }
      details[key]={n,pairs,maxAngle:maxAngle===null?null:round(maxAngle),
        maxAdvance:maxAdvance===null?null:round(maxAdvance),
        peak:best&&Object.fromEntries(Object.entries(best).map(([k,v])=>[k,round(v)]))};
    }
    return {start,end,hand,details};
  });
}
