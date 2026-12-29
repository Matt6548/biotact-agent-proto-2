import {decode,firstPattern} from './echo.mjs';
import {sweep} from '../temple/motion.mjs';

export const chapters = [
  ['out','out','out'],
  ['bend','softR','softL'],
  ['right','left','right','left'],
  ['softR','left','softL','right'],
  ['right','bend','left','out'],
  ['left','softR','right','softL','out'],
  ['bend','left','softR','right','softL','out']
];
export const total = chapters.length;
export function course(n, day) {
  if (n==='daily') {
    const seq=['left','right','softL','softR','out'];
    let seed = day >>> 0;
    for (let i=4;i>0;i--) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const j=seed%(i+1);
      [seq[i],seq[j]]=[seq[j],seq[i]];
    }
    return seq;
  }
  if(n==='free')return ['free'];
  if(n==='watch')return ['softL','softR','softR','softL','softR','softL'];
  if(n==='duel')return ['out','right','left','bend','out'];
  return [...chapters[n]];
}
export const direction = code => ['softR','right'].includes(code)?1:['softL','left'].includes(code)?-1:0;
export const soft = code => ['bend','softL','softR'].includes(code);
export const windAt = (n,i) => n==='watch'? -direction(course(n)[i]):n===3||n===6||n==='daily' ? [1,1,-1,-1,1,-1][i%6] : 0;
export const waitAt = (n,i) => n===4 || (n===6 && i%2) ? [1400,1900,1050,1650,1300,2100][i%6] : 0;
export const today = (ms=Date.now())=>Math.floor((ms+18e6)/864e5);
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));

// The physical response is independent of the task. Off-centre strokes produce
// a breeze, not a hit. y is measured relative to the actual projected flame.
export function drag(a,b,{w,h,mid,unit=Math.min(w,h)}){
  const dx=b.x-a.x, dy=b.y-a.y;
  const near=clamp((w/2-a.x)/(dx||1),0,1), y=a.y+dy*near;
  const miss=Math.abs(a.x+dx*near-w/2)/unit, rise=Math.abs(y-mid)/h;
  const g=sweep(dx/unit,dy/unit,b.at-a.at,.425+(y-mid)/h,false,miss);
  if(!g)return {g:null,mistake:Math.abs(dy)>Math.abs(dx)*.85?'flat':'wider'};
  return {g,mistake:rise>.145||miss>.12?'aim':''};
}

export function blow(g,wind=0,mistake=''){
  if(!g)return null;
  const field=wind*g.sign;
  // A steady crosswind adds to or subtracts from the moving air. A near miss
  // still deflects the flame but cannot extinguish it or qualify as a bend.
  const power=clamp(g.power*(1+.19*field)*(mistake?.48:1),.05,1.52);
  const out=!mistake && (field===0?g.out:power>=.81&&g.pace>=.8-.1*field&&g.travel>=(g.air?.51:.21)*.73);
  return {...g,power,out};
}
export function judge(code,g,reason='',wait=false){
  if(!g||reason)return reason||'wider';
  if(code==='free')return 'ok';
  if(wait)return 'early';
  if(direction(code)&&direction(code)!==g.sign)return 'reverse';
  if(soft(code))return g.out?'softer':'ok';
  return g.out?'ok':'faster';
}

// The challenge clock runs only while a move can actually be made.
// There is no penalty for watching a whole gust pass.
export function lull(elapsed,index,relaxed=false){
  const cycle=[5200,4800,4400][Math.min(2,Math.floor(index/2))]*(relaxed?1.6:1);
  const fraction=(Math.max(0,elapsed)%cycle)/cycle;
  const offset=2*Math.abs(fraction-.5);
  return {fraction,open:offset<=.45,strength:.32+.68*offset,cycle};
}

// Active time advances only when the player can act. No calibration,
// hidden tab, re-ignition or interrupted tracking time is counted.
export class Round {
  constructor(n,day=today(),exercise=null,pattern=firstPattern){
    this.n=n;this.day=day;this.draft=0;this.exercise=exercise;
    this.seq=exercise?Array(3).fill(exercise.code):n==='echo'?decode(pattern):course(n,day);
    if(!this.seq)throw new Error('Invalid echo pattern');
    this.extinctions=0;this.hits=0;this.chain=0;this.best=0;this.tries=0;this.first=null;
    this.active=0;this.start=0;this.since=null;this.done=false;
    this.history=[];this.errors={};this.focus=null;this.inputs=new Set();
  }
  get index(){return Math.min(this.hits,this.seq.length-1)}
  get target(){return this.seq[this.index]}
  get wind(){return this.n==='free'?this.draft:this.exercise?.wind??windAt(this.n,this.index)}
  setWind(value){if(this.n==='free'&&[-1,0,1].includes(value))this.draft=value}
  get gate(){return this.exercise?.wait??waitAt(this.n,this.index)}
  get wave(){return this.n==='watch'&&!this.exercise}
  phase(at){return lull(this.at(at)-this.start,this.index,this.relaxed)}
  field(at){return this.wind*(this.wave?this.phase(at).strength:1)}
  get accuracy(){return this.tries?Math.round(100*this.hits/this.tries):0}
  at(now){return this.active+(this.since===null?0:Math.max(0,now-this.since))}
  remaining(now){return Math.max(0,this.gate-(this.at(now)-this.start))}
  run(now){if(this.since===null&&!this.done)this.since=now}
  pause(now){this.active=this.at(now);this.since=null}
  attempt(now,stroke,source){
    if(this.since===null||this.done)return null;
    const {g:raw,mistake=''}=stroke;
    const wind=this.field(now),g=blow(raw,wind,mistake);
    let result=judge(this.target,g,mistake,this.remaining(now)>0);
    if(result==='ok'&&this.wave&&!this.phase(now).open)result='timing';
    const ok=result==='ok';
    if(g?.out)this.extinctions++;
    this.pause(now);this.tries++;this.inputs.add(source);
    const move={index:this.index,code:this.target,result,sign:g?.sign??0,out:!!g?.out,power:g?.power||0,wind,wait:this.gate,delay:g?.delay??0,ms:Math.round(this.active-this.start),input:source};
    this.history.push(move);if(this.history.length>24)this.history.shift();
    if(ok){
      this.first??=Math.round(this.active);
      this.hits++;this.best=Math.max(this.best,++this.chain);
      if(this.n!=='free'&&this.hits===this.seq.length)this.done=true;
      this.start=this.active;
    }else{
      this.focus??={index:this.index,code:this.target,wind,wait:this.gate,result};
      this.chain=0;this.errors[result]=(this.errors[result]||0)+1;
    }
    return {g,ok,move};
  }
  summary(){
    const main=Object.keys(this.errors).sort((a,b)=>this.errors[b]-this.errors[a])[0]||'perfect';
    return {tries:this.tries,hits:this.hits,accuracy:this.accuracy,chain:this.best,first:this.first,
      time:Math.round(this.active),advice:main,source:this.inputs.size===1?[...this.inputs][0]:'mixed'};
  }
}

export const cleanStats=()=>({runs:0,hits:0,tries:0,days:0,date:0,daily:0,marks:Array(total).fill(0),best:{}});
const int=(v,max=1e9)=>Number.isSafeInteger(v)&&v>=0&&v<=max?v:0;
export function restore(json){
  const stats=cleanStats();
  try{
    const v=JSON.parse(json);
    for (const k of ['runs','hits','tries','days','date','daily'])stats[k]=int(v[k]);
    if(stats.hits>stats.tries)stats.hits=stats.tries;
    stats.marks=stats.marks.map((_,i)=>int(v.marks?.[i],3));
    for(const [key,value] of Object.entries(v.best||{}))
      if(/^[0-6]-(air|key|touch|pad|mixed)$/.test(key)&&int(value))stats.best[key]=value;
  }catch{}
  return stats;
}
export const nextChapter = stats => stats.marks.includes(0)?stats.marks.indexOf(0):total-1;
export function score(stats,r){
  if(!r.done||r.credited||r.n==='duel'||r.n==='free'||r.n==='watch'||r.n==='echo'||r.exercise)return null;
  r.credited=true;
  const {tries,hits,source}=r.summary();
  stats.runs++;stats.hits+=hits;stats.tries+=tries;
  if(r.day>stats.date){stats.date=r.day;stats.days++}
  if(r.n==='daily'){
    const fresh=r.day>stats.daily;
    if(fresh)stats.daily=r.day;
    return {fresh};
  }
  const key=r.n+'-'+source,previous=stats.best[key]||0;
  stats.best[key]=previous?Math.min(previous,tries):tries;
  const marks=tries===hits?3:tries===hits+1?2:1;
  stats.marks[r.n]=Math.max(stats.marks[r.n],marks);
  return {marks,previous};
}
export function duelWinner(a,b){
  // Accuracy and control, never the speed of navigating a screen.
  if(a.tries!==b.tries)return a.tries<b.tries?1:2;
  return a.chain===b.chain?0:a.chain>b.chain?1:2;
}
