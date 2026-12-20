// Replay the same twelve pointer event intervals, in integer milliseconds.
// The original physical distances are generated, only event timing is replayed.
// These schedules came from headless Chromium, not a camera or a real person.
import {AirFlow} from "../src/air/flow.js";
import {ScreenSweep} from "../src/ink/sweep.js";
import {readFileSync} from "node:fs";
const inputs=JSON.parse(readFileSync(new URL("./ink53-schedule.json",import.meta.url)));
const counts={direct:0,spaced:0};
for(const {width,gaps} of inputs){
  const flow=new AirFlow(),sweep=new ScreenSweep();
  let t=0,direct=false,spaced=false;
  for(const [i,dt] of [0,...gaps].entries()){
    t+=dt;
    const x=.37+.6*i/gaps.length-.276-(width===390?.156/3:0);
    flow.pointer(x,.4,t,"middle");
    const gust=sweep.move(x,.4,t,t);
    if(flow.latest?.out)direct=true;
    if(gust?.out)spaced=true;
  }
  counts.direct+=Number(direct);
  counts.spaced+=Number(spaced);
  console.log({width,ms:t,direct,spaced});
}
console.log(counts);
