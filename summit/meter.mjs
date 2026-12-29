// Only delivery timestamps, latency and a boolean are held for the local check.
// The camera's detector owns the landmarks and does not expose them here.
export const TARGET_HZ=20;
export const WINDOW_MS=10000;
export class Meter{
  constructor(){this.start=null;this.latencies=[];this.tracked=0;this.fresh=0}
  add(at,{late,hint}){
    if(!Number.isFinite(at)||!Number.isFinite(late)||late<0)return;
    this.start??=at;
    if(at<this.start||at>=this.start+WINDOW_MS)return;
    this.latencies.push(late);
    if(late<=180){
      this.fresh++;
      if(hint==='ready')this.tracked++;
    }
  }
  left(at){return this.start===null?WINDOW_MS:Math.max(0,WINDOW_MS-(at-this.start))}
  report(at){
    if(this.start===null||this.left(at)>0)return null;
    const a=[...this.latencies].sort((x,y)=>x-y);
    const hz=this.fresh*1000/WINDOW_MS;
    return {hz,rawHz:a.length*1000/WINDOW_MS,median:Math.round(a[Math.floor((a.length-1)*.50)]),
      p95:Math.round(a[Math.ceil(a.length*.95)-1]),coverage:Math.round(100*this.tracked/a.length),
      hint:hz<TARGET_HZ?'slowDevice':this.tracked<a.length*.65?'frameAdvice':'steady'};
  }
}
