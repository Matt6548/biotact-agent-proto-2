// Opt-in, anonymous summaries. No raw events, coordinates, identifiers or network.
export const PILOT_KEY="svecha.arcade.pilot.v1";
export const MAX_RUNS=60;
export const dayOf=ms=>Math.floor(ms/86400000);
const modes=["none","pointer","keyboard","mixed"];
const outcomes=["complete","stopped","left"];
export const blank=()=>({version:1,firstDay:null,truncated:false,runs:[]});
const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const maxMs=24*60*60*1000;
function validatedRun(r){
  if(!r||!integer(r.day,0,100000)||!integer(r.activeMs,0,maxMs)||
     !integer(r.attempts,0,100000)||!integer(r.candles,0,3)||
     !modes.includes(r.input)||!outcomes.includes(r.outcome)||
     ![r.firstResponseMs,r.firstOutMs].every(v=>v===null||integer(v,0,r.activeMs))||
     (r.candles===3)!==(r.outcome==="complete")||
     (r.firstOutMs!==null)!==(r.candles>0)||
     (r.firstOutMs!==null&&(r.firstResponseMs===null||r.firstResponseMs>r.firstOutMs))||
     (r.attempts===0)!==(r.input==="none")||
     (!r.attempts&&(r.firstResponseMs!==null||r.candles!==0)))return null;
  return {day:r.day,activeMs:r.activeMs,attempts:r.attempts,input:r.input,
    firstResponseMs:r.firstResponseMs,firstOutMs:r.firstOutMs,candles:r.candles,outcome:r.outcome};
}
export function parsePilot(json){
  try{
    const p=JSON.parse(json);
    if(p?.version!==1||!Array.isArray(p.runs)||p.runs.length>MAX_RUNS||
      typeof p.truncated!=="boolean"||!(p.firstDay===null||integer(p.firstDay,0,100000)))return blank();
    const runs=p.runs.map(validatedRun);
    if(runs.some(r=>!r)||(!runs.length)!==(p.firstDay===null)||runs.some(r=>r.day<p.firstDay))return blank();
    return {version:1,firstDay:p.firstDay,truncated:p.truncated,runs};
  }catch{return blank();}
}
export function appendRun(data,run){
  const r=validatedRun(run);
  if(!r)throw new Error("Invalid pilot summary");
  const rows=[...data.runs,r], firstDay=Math.min(data.firstDay??r.day,r.day);
  return {version:1,firstDay,truncated:data.truncated||rows.length>MAX_RUNS,runs:rows.slice(-MAX_RUNS)};
}
// Foreground elapsed time from voluntary Start, excluding hidden intervals.
// Response definition is observational only; it does not affect the game.
export class PilotRun{
  constructor(day,now){
    this.day=day;this.last=now;this.activeMs=0;this.paused=false;this.done=false;
    this.attempts=0;this.input="none";this.firstResponseMs=null;this.firstOutMs=null;this.candles=0;
  }
  clock(now){
    if(!Number.isFinite(now)||now<this.last)return;
    if(!this.paused)this.activeMs=Math.min(maxMs,this.activeMs+now-this.last);
    this.last=now;
  }
  visibility(hidden,now){this.clock(now);this.paused=hidden;}
  attempt(mode,now){
    if(this.done||this.paused||!["pointer","keyboard"].includes(mode))return;
    this.clock(now);this.attempts=Math.min(100000,this.attempts+1);
    this.input=this.input==="none"?mode:this.input===mode?mode:"mixed";
  }
  observe(state,now){
    if(this.done||this.paused||!this.attempts)return;
    this.clock(now);
    if(this.firstResponseMs===null&&(state.extinguished||Math.abs(state.tilt)>=.08))
      this.firstResponseMs=Math.round(this.activeMs);
  }
  candle(n,now){
    if(this.done||this.paused||!this.attempts||n!==this.candles+1||n>3)return;
    this.observe({extinguished:true},now);
    this.candles=n;
    if(n===1)this.firstOutMs=Math.round(this.activeMs);
  }
  end(outcome,now){
    if(this.done)return null;
    if(!outcomes.includes(outcome))throw new Error("Invalid outcome");
    this.clock(now);this.done=true;
    return {day:this.day,activeMs:Math.round(this.activeMs),attempts:this.attempts,input:this.input,
      firstResponseMs:this.firstResponseMs,firstOutMs:this.firstOutMs,candles:this.candles,
      outcome:this.candles===3?"complete":outcome==="complete"?"stopped":outcome};
  }
}
export function summary(data,today){
  const rows=data.runs, direct=rows.filter(r=>r.input==="pointer");
  const first=data.firstDay,hasWindow=first!==null&&!data.truncated;
  const returnOnDay7=hasWindow&&rows.some(r=>r.day===first+7&&r.attempts>0);
  return {runs:rows.length,completed:rows.filter(r=>r.outcome==="complete").length,
    pointerRuns:direct.length,pointerCompleted:direct.filter(r=>r.outcome==="complete").length,
    pointerWithinMinute:direct.filter(r=>r.firstResponseMs!==null&&r.firstResponseMs<=60000).length,
    repeatRuns:Math.max(0,rows.length-1),day7:returnOnDay7?true:hasWindow&&today>first+7?false:null};
}
