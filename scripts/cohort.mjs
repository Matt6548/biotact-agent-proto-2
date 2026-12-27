import {dayOf,parsePilot} from "../arcade/pilot-metrics.js";
const invalid=()=>{throw Error("Invalid or duplicate pilot history");};
export function cohort(entries,today=dayOf(Date.now())){
  const slots=new Set(),histories=new Set();
  const r={target:20,enrolled:0,missing:0,assisted:0,control:0,noInput:0,firstResponse60:0,firstRoundComplete:0,repeatWithInput:0,d7Observed:0,d7Returned:0,d7Unknown:0,thresholdReached:null};
  for(const {slot,kind,raw} of entries){
    if(!Number.isInteger(slot)||slot<1||slot>20||slots.has(slot))invalid();
    slots.add(slot);
    r.enrolled++;
    if(kind==="missing"){r.missing++;r.d7Unknown++;continue;}
    if(!["solo","help"].includes(kind)||typeof raw!=="string"||raw.length>65536)invalid();
    const {firstDay,runs,truncated}=parsePilot(raw);
    const report=JSON.parse(raw),end=report?.exportDay,first=runs[0];
    if(!first||truncated||report?.schema!=="svecha.arcade.pilot.v1"||firstDay!==first.day||
       !Number.isSafeInteger(end)||end>today||runs.some((row,i)=>row.day>end||i&&row.day<runs[i-1].day))invalid();
    // Different exports of the same first round count only once. Flag any
    // exact collisions for manual review instead of inventing identifiers.
    const key=JSON.stringify(first);
    if(histories.has(key))invalid();
    histories.add(key);
    if(kind==="help")r.assisted++;
    if(first.input==="none")r.noInput++;
    if(["keyboard","mixed"].includes(first.input))r.control++;
    if(kind==="solo"&&first.input==="pointer"){
      if(first.firstResponseMs!==null&&first.firstResponseMs<=60000)r.firstResponse60++;
      if(first.outcome==="complete")r.firstRoundComplete++;
    }
    if(runs.slice(1).some(row=>row.input==="pointer"))r.repeatWithInput++;
    if(first.input==="pointer"&&end>firstDay+7){
      r.d7Observed++;
      if(runs.some(row=>row.input==="pointer"&&row.day===firstDay+7))r.d7Returned++;
    }else r.d7Unknown++;
  }
  if(r.enrolled===20)r.thresholdReached=r.firstResponse60>=16;
  return r;
}
