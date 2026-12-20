import {AirFlow} from "./flow.js";
import {Wick} from "./wick.js";
import {formAt,strokes} from "./technique.js";

// Resample the forward pass at a fixed 50 Hz in the virtual courtyard.
// Project onto the original game's sideways sweep axis. This is an authored
// animation, not a Pose observation, sporting event, or physical measurement.
export function lesson(sample=formAt,passes=strokes,flightMs=()=>0) {
  const wick=new Wick(),frames=[],impulses=[];
  for(const {start,end} of passes) {
    const flow=new AirFlow();
    const begin=Math.round(start*1000);
    for(let at=begin;at<=1000*end;at+=20) {
      const {wrist}=sample(at/1000);
      const hand={x:wrist.x/.81,y:.3+(1.25-wrist.y)/.81,z:null,width:.28};
      flow.observe([hand,null],at,at,"middle");
      if(flow.latest)impulses.push({...flow.latest,at:at+flightMs(wrist)});
      if(flow.latest?.out)break;
    }
  }
  let next=0;
  for(let ms=0;ms<=15000;ms+=10){
    while(next<impulses.length && impulses[next].at<=ms) {
      const gust=impulses[next++];
      wick.send(gust,gust.at,"middle");
    }
    if(wick.outAt!==null && ms-wick.outAt>=3000)wick.reset(ms);
    const state=wick.draw(ms);
    frames.push([state,wick.outAt===null?0:(ms-wick.outAt)/1000]);
  }
  return {frames,impulses};
}
