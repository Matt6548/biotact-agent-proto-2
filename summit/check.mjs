// A local, optional rehearsal. It never supplies events to the scored round.
// Cue responses are observations, not labels of the user's true movement.
export const restMs=5000, turnMs=2500, turns=10, runMs=restMs+turns*turnMs;
export function cueAt(ms){
  if(ms<0||ms>=runMs)return null;
  if(ms<restMs)return {index:-1,sign:0,left:restMs-ms};
  const t=ms-restMs,index=Math.floor(t/turnMs);
  return {index,sign:index%2?-1:1,left:turnMs-t%turnMs};
}
export class ResponseCheck{
  constructor(){
    this.started=null;this.first=null;this.last=-Infinity;
    this.rest=0;this.extra=0;this.ready=0;this.total=0;
    this.slots=Array.from({length:turns},()=>({sign:0,seen:0}));
  }
  add(at,sample){
    if(!Number.isFinite(at)||at<=this.last)return;
    this.last=at;this.first??=at;
    const ready=sample.hint==='ready'&&Number.isFinite(sample.late)&&sample.late>=0&&sample.late<=180;
    if(this.started===null){
      if(!ready||at-this.first>=15000)return;
      this.started=at;
    }
    const phase=cueAt(at-this.started);
    if(!phase)return;
    this.total++;
    if(!ready)return;
    this.ready++;
    const sign=sample.g?.sign;
    const hit=sign===1||sign===-1;
    if(phase.index<0){if(hit)this.rest++;return}
    const slot=this.slots[phase.index];slot.seen++;
    if(hit){
      if(slot.sign)this.extra++;
      else slot.sign=sign;
    }
  }
  phase(at){return this.started===null?null:cueAt(at-this.started)}
  report(at){
    if(this.started===null)return this.first!==null&&at-this.first>=15000?{unavailable:true}:null;
    if(at-this.started<runMs)return null;
    let right=0,left=0,opposite=0,blind=0;
    this.slots.forEach(({sign,seen},i)=>{
      if(!seen)blind++;
      if(!sign)return;
      if(sign!==(i%2?-1:1))opposite++;
      else if(sign>0)right++;else left++;
    });
    return {right,left,opposite,blank:turns-right-left-opposite,blind,
      rest:this.rest,extra:this.extra,coverage:Math.round(100*this.ready/this.total)};
  }
}
