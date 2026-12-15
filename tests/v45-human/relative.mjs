// Research only. A head cue is a separate observation, not proof of torso
// orientation. No point coordinates or face measurements leave the replay.
import {forwardTravel,torsoFrame} from "../../src/core/body-direction.js";
const hands=["L","R"];

export function headCue(frame){
  const {worldLandmarks:w,landmarks:p}=frame;
  if(!w||!p)return "unknown";
  for(const i of [0,7,8]){
    const visibility=p[i]?.visibility;
    if(!Number.isFinite(visibility)||visibility<.65||visibility>1||
       ![w[i]?.x,w[i]?.y,w[i]?.z].every(Number.isFinite))return "unknown";
  }
  const basis=torsoFrame(w,p);
  if(!basis.project||basis.stance)return "unknown";
  const mid={};
  for(const k of ["x","y","z"])mid[k]=(w[7][k]+w[8][k])/2;
  const {forward,side,vertical}=basis.project(w[0],mid);
  if(!Number.isFinite(forward)||Math.abs(forward)<=Math.hypot(side,vertical))return "unknown";
  return forward>0?"front":"away";
}

export function relativeProbe(){
  const last={L:-Infinity,R:-Infinity},pending={},peak={};
  let history=[],lastEvent=-Infinity;
  function reset(){
    history=[];
    for(const h of hands){pending[h]=false;peak[h]=null;}
  }
  reset();
  return (t,arms)=>{
    const prev=history.at(-1);
    if(!arms||!Number.isFinite(t)||prev&&(t<=prev.t||t-prev.t>180)){
      reset();
      return null;
    }
    history=history.filter(x=>t-x.t<=400);
    const winners=[];
    for(const h of hands){
      const b=arms[h];
      if(peak[h]!==null){
        peak[h]=Math.max(peak[h],b.angle);
        if(peak[h]-b.angle>=25)peak[h]=null;
        pending[h]=false;
        continue;
      }
      const eligible=history.some(row=>{
        const a=row.arms[h];
        return t-row.t>=80&&b.angle-a.angle>=(b.angle>=135?25:50)&&
          b.reach-a.reach>=.06&&forwardTravel(a,b,.12).ok;
      });
      if(eligible&&pending[h]&&prev){
        const growth=b.angle-prev.arms[h].angle;
        const slowing=growth>=0&&growth*40<=8*(t-prev.t);
        if(b.angle>=135||slowing){
          peak[h]=b.angle;
          if(t-lastEvent>=300&&t-last[h]>=350)winners.push(h);
        }
      }
      pending[h]=eligible;
    }
    history.push({t,arms});
    if(winners.length!==1)return null;
    const h=winners[0];
    last[h]=lastEvent=t;
    return h;
  };
}

export function armComparison(){
  const c=relativeProbe(),d=relativeProbe();
  return (t,arms,frame)=>{
    const cue=arms?headCue(frame):"noArm";
    return {cue,relative:c(t,arms),oriented:d(t,cue==="front"?arms:null)};
  };
}
