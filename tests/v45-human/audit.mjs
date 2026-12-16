// Fixed 25 Hz replays only. Reconstruct the selection independently of the
// frozen #60 detectors, then check every raw decision against those detectors.
// Keep all per-frame geometry here in the page. Only export window summaries.
import {forwardTravel} from "../../src/core/body-direction.js";
import {phaseProbe} from "./geometry.mjs";
import {relativeProbe} from "./relative.mjs";

const variants={B:"directed",C:"relative",D:"oriented"};
const hands=["L","R"];
const order=["missing","rearm","endpoint","history","angle","reach","direction",
  "adjacent","settle","globalWait","handWait","tie","event"];
const round=x=>Math.round(x*1000)/1000;

// Each later check must succeed on the SAME pair as every earlier check.
// For each endpoint retain a witness for the deepest gate reached. At an
// equal failed gate retain the sample with the largest margin to its cutoff.
function witness(history,i,h,b,fixed){
  if(fixed && b.angle<135)return {gate:"endpoint",margin:b.angle-135};
  const threshold=b.angle>=135?25:50;
  let best={gate:"history"};
  for(const row of history){
    if(i-row.i<2)continue;
    const a=row.arms[h],angle=b.angle-a.angle,reach=b.reach-a.reach;
    const {advance,transverse,ok}=forwardTravel(a,b,.12);
    const gate=angle<threshold?"angle":reach<.06?"reach":!ok?"direction":"adjacent";
    const margin=gate==="angle"?angle-threshold:gate==="reach"?reach-.06:
      Math.min(b.forward,advance-.12,advance-transverse);
    if(order.indexOf(gate)>order.indexOf(best.gate)||(gate===best.gate&&margin>best.margin))
      best={gate,margin,from:row.i,threshold,angle,reach,advance,transverse};
  }
  return best;
}

function replay(trace,rows,key,start,end){
  const fixed=key==="B",reference=fixed?phaseProbe(true):relativeProbe();
  const state=()=>({pending:false,locked:false,peak:null,last:-Infinity});
  const s={L:state(),R:state()},out=[];
  let history=[],global=-Infinity;
  for(let i=start;i<=end;i++){
    const arms=key==="D"&&rows[i].cue!=="front"?null:trace[i];
    const candidates=[],frame={};
    if(!arms)history=[];
    history=history.filter(row=>i-row.i<=10);
    for(const hand of hands){
      const a=s[hand];
      if(!arms){
        a.pending=false;
        a.peak=null; // B retains its armed state across a gap.
        frame[hand]={gate:"missing"};
        continue;
      }
      const b=arms[hand];
      if(fixed && b.angle<135)a.locked=false;
      if(a.peak!==null||a.locked){
        if(!fixed){
          a.peak=Math.max(a.peak,b.angle);
          if(a.peak-b.angle>=25)a.peak=null;
        }
        frame[hand]={gate:"rearm"};
        a.pending=false;
        continue;
      }
      const w=frame[hand]=witness(history,i,hand,b,fixed);
      const eligible=w.gate==="adjacent";
      if(eligible&&a.pending){
        const growth=b.angle-history.at(-1).arms[hand].angle;
        if(!fixed && b.angle<135 && (growth<0||growth>8)){
          w.gate="settle";
          w.growth=growth;
        }else{
          if(fixed)a.locked=true;
          else a.peak=b.angle;
          if((i-global)*40<300)w.gate="globalWait";
          else if((i-a.last)*40<350)w.gate="handWait";
          else candidates.push(hand);
        }
      }
      a.pending=eligible;
    }
    if(arms)history.push({i,arms});
    const event=candidates.length===1?candidates[0]:null;
    if(event)global=s[event].last=i;
    for(const h of candidates)frame[h].gate=event?"event":"tie";
    if(reference(i*40,arms)!==event || (start===0 && event!==rows[i][variants[key]].side))
      throw Error("detector disagreement "+key+" frame "+i);
    out.push(frame);
  }
  return out;
}

function explain(frames,start,hand){
  const counts={},eligible=[],events=[];
  let best=null,priorPairs=0;
  for(const [j,pair] of frames.entries()){
    const w=pair[hand],i=start+j;
    counts[w.gate]=(counts[w.gate]??0)+1;
    if(w.gate==="event")events.push(i);
    if(order.indexOf(w.gate)>=order.indexOf("adjacent")){
      eligible.push(i);
      if(w.from<start)priorPairs++;
    }
    if(!best || order.indexOf(w.gate)>order.indexOf(best.gate) ||
      (w.gate===best.gate && w.margin>best.margin))best={...w,to:i};
  }
  const detail=Object.fromEntries(Object.entries(best).map(([k,v])=>[k,typeof v==="number"?round(v):v]));
  return {counts,eligible,events,priorPairs,best:detail};
}

export function audit(trace,rows,windows,mode){
  if(trace.length!==rows.length || rows.some((r,i)=>r.i!==i||r.stamp!==i*40))
    throw Error("audit requires ordered 25 Hz observations");
  const result=[];
  for(const key of Object.keys(variants)){
    const all=replay(trace,rows,key,0,trace.length-1);
    for(const [start,end,label] of windows){
      if(!hands.includes(label))continue;
      const hand=mode==="mirror"?(label==="L"?"R":"L"):label;
      const warm=explain(all.slice(start,end+1),start,hand);
      const cold=explain(replay(trace,rows,key,start,end),start,hand);
      result.push({key,start,end,hand,warm,cold});
    }
  }
  return result;
}
