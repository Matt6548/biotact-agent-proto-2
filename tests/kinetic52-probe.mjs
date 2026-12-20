// node tests/kinetic52-probe.mjs [path/to/checkout] (V5.1 or V5.2 after npm ci)
// Only the virtual school. No browser time, Pose, camera or physical units.
import {existsSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {Vector3} from "three";

const root=resolve(process.argv[2]??".","src/air");
const source=file=>import(pathToFileURL(resolve(root,file)));
const {createFighter}=await source("cast3d.js");
const {Wick}=await source("wick.js");
const {AirFlow,demoFrame}=await source("flow.js");
function legacy() {
  // From the control's story.js choreography. Reuse its original sample generator.
  const queue=[];
  for (const [start,steps] of [[5030,10],[9420,4]]) {
    const flow=new AirFlow();
    for(let i=0;i<=steps;i++){
      const t=start+100*i;
      flow.sample(demoFrame(i,steps,t),t,16/9,"middle");
      if(flow.latest)queue.push(flow.latest);
      if(flow.latest?.out)break;
    }
  }
  return queue;
}
const rig=createFighter("master");
const joints=["Spine","near arm","near arm bend","near arm end","Leading palm"];
const nodes=joints.map(name=>rig.root.getObjectByName(name));
const peaks=joints.map(()=>({speed:0,ms:0}));
let prev;
for(let i=8*240;i<10*240;i++){
  const time=i/240;
  rig.pose(time);
  const current=nodes.map(node=>node.getWorldPosition(new Vector3()));
  if(time>=8.95 && time<=9.75){
    for(const [index,point] of current.entries()){
      const speed=point.distanceTo(prev[index])*240;
      if(speed>peaks[index].speed)peaks[index]={speed,ms:time*1000};
    }
  }
  prev=current;
}
const model=existsSync(resolve(root,"lesson.js"))?"wrist":"V5.1";
const events=model==="wrist"?(await source("lesson.js")).lesson().impulses:legacy();
const wick=new Wick();
let i=0;
for(let t=0;t<=15000 && wick.outAt===null;t+=10) {
  while(i<events.length && events[i].at<=t) {
    const gust=events[i++];
    wick.send(gust,gust.at,"middle");
  }
  wick.draw(t);
}
const round=n=>Number(n.toFixed(2));
console.log(JSON.stringify({
  model,rigHz:240,windowMs:[8950,9750],
  peak:Object.fromEntries(peaks.map(({speed,ms},index)=>[joints[index],{unitsPerSecond:round(speed),ms:round(ms)}])),
  eventMs:events.find(e=>e.out)?.at??null,outAtMs:wick.outAt,
  peakWristToExtinctionMs:wick.outAt===null?null:round(wick.outAt-peaks[3].ms)
},null,2));
