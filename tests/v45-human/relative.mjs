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

// E only. A sampled local maximum must agree across all three measures.
// Both real endpoints must qualify against the same earlier observation.
function qualifies(row,t,h,b){
  const a=row.arms[h];
  return t-row.t>=80&&b.angle-a.angle>=(b.angle>=135?25:50)&&
    b.reach-a.reach>=.06&&forwardTravel(a,b,.12).ok;
}
function prepared(history,t,h,b){
  const p=history.at(-1),q=history.at(-2);
  if(!q||t-p.t>50.001||p.t-q.t>50.001)return false;
  const top=p.arms[h];
  const approach=q.arms[h];
  return history.some(row=>row.t<q.t && approach.reach-row.arms[h].reach>=.06 &&
    approach.forward>row.arms[h].forward && approach.angle>row.arms[h].angle &&
    qualifies(row,p.t,h,top)&&qualifies(row,t,h,b));
}
function turning(history,h,b){
  const top=history.at(-1).arms[h],q=history.at(-2).arms[h];
  return ["angle","reach","forward"].every(k=>q[k]<top[k]&&top[k]>b[k]);
}

export function relativeProbe({turn=false}={}){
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
      const eligible=history.some(row=>qualifies(row,t,h,b));
      if(eligible&&pending[h]&&prev){
        const growth=b.angle-prev.arms[h].angle;
        const slowing=growth>=0&&growth*40<=8*(t-prev.t);
        if((!turn||prepared(history,t,h,b))&&(b.angle>=135||slowing||(turn&&turning(history,h,b)))){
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
  const c=relativeProbe(),d=relativeProbe(),e=relativeProbe({turn:true});
  return (t,arms,frame)=>{
    const cue=arms?headCue(frame):"noArm";
    return {cue,turn:e(t,arms),relative:c(t,arms),oriented:d(t,cue==="front"?arms:null)};
  };
}
