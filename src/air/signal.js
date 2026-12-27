import {freshMs} from "./flow.js";

// A rolling second of scalar observations. Coordinates never enter this window.
// A valid wrist is usable for feedback, even at rest. It isn't a scored gesture.
export class HandSignal {
  constructor(){this.reset();}
  reset(){
    this.start=null;
    this.newest=-Infinity;
    this.samples=[];
  }
  prune(now){
    while(this.samples.length && this.samples[0].time<=now-1000)this.samples.shift();
  }
  add(stamp,now,points){
    if(!Number.isFinite(now))return false;
    this.start??=now;
    this.prune(now);
    const age=now-stamp;
    const timed=Number.isFinite(stamp)&&age>=0;
    const fresh=timed&&stamp>this.newest&&age<=freshMs;
    if(fresh)this.newest=stamp;
    this.samples.push({time:now,age:timed?age:null,fresh,
      supported:fresh&&!!points?.some(p=>Number.isFinite(p?.forearm)),
      left:fresh&&!!points?.[0],right:fresh&&!!points?.[1]});
    return fresh;
  }
  diagnostics(now){
    const stats=this.read(now);
    if(!stats)return null;
    let delayed=0,supported=0;
    for(const sample of this.samples){
      if(!sample.fresh)delayed++;
      if(sample.supported)supported++;
    }
    return {...stats,delayed,supported,missing:stats.replies-stats.usable-delayed};
  }
  read(now){
    this.prune(now);
    if(this.start===null||now-this.start<1000)return null;
    let left=0,right=0,usable=0;
    const ages=[];
    for(const sample of this.samples){
      if(sample.left)left++;
      if(sample.right)right++;
      if(sample.left||sample.right)usable++;
      if(sample.age!==null)ages.push(sample.age);
    }
    ages.sort((a,b)=>a-b);
    return {replies:this.samples.length,usable,left,right,
      p95:ages.length?ages[Math.ceil(.95*ages.length)-1]:null};
  }
}
