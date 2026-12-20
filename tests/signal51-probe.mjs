// 3D synthetic reach/sweep. Follows the rigid arm geometry in body.test.js.
// Compare a second checkout without changing the source fixtures:
// node tests/signal51-probe.mjs [path/to/checkout]
// No camera, network, real user, or sports detector.
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
const root=process.argv[2]??".";
const source=file=>import(pathToFileURL(resolve(root,"src/air",file)));
const {AirFlow}=await source("flow.js");
const {Wick}=await source("wick.js");
const {sin,cos,hypot,sqrt}=Math,aspect=16/9;
const ease=t=>.5-.5*cos(Math.PI*Math.max(0,Math.min(1,t)));

function pose({mode,hand,mirror,cropped,hz,phase},i,random) {
  const t=(i+phase)/hz, p=ease(t/(mode==="slow"?1:.4)), turn=2*p-1;
  const yaw=.64*turn, pitch=cropped?0:.36*turn, roll=cropped?0:.22*turn;
  const landmarks=[],worldLandmarks=[];
  function add(index,x,y,z) {
    [x,z]=[x*cos(yaw)-z*sin(yaw),z*cos(yaw)+x*sin(yaw)];
    [y,z]=[y*cos(pitch)-z*sin(pitch),z*cos(pitch)+y*sin(pitch)];
    [x,y]=[x*cos(roll)-y*sin(roll),y*cos(roll)+x*sin(roll)];
    const scale=.46-.09*turn;
    worldLandmarks[index]={x:mirror*(x+.2*turn),y:y+.05*turn,z:z+.6*turn};
    landmarks[index]={x:.5+mirror*(scale*x+.09*turn),y:.32+scale*y*aspect,visibility:1};
    if(mode==="noise") {
      for(const key of ["x","y","z"])worldLandmarks[index][key]+=.004*random();
      for(const key of ["x","y"])landmarks[index][key]+=.005*random();
    }
  }
  for(const id of [11,12]) {
    const side=id===11?1:-1, shoulder=.2*side;
    add(id,shoulder,0,0);
    if(!cropped)add(id+12,.16*side,.52,0);
    if(id!==hand || mode==="absent")continue; // only one arm visible
    const reach=mode==="reach" || mode==="reach-drop";
    const sweep=["sweep","drop","no-elbow","slow","stale","occluded"].includes(mode);
    const dx=side*(.08-(sweep ? .4*p : 0)),dy=.12,dz=-.12-(reach ? .4*p : 0);
    const bend=sqrt(.29**2-(dx*dx+dy*dy+dz*dz)/4)/hypot(dy,dz);
    add(id+2,shoulder+dx/2,dy/2-bend*dz,dz/2+bend*dy);
    add(id+4,shoulder+dx,dy,dz);
    if(mode==="no-elbow")landmarks[id+2].visibility=.64;
    if(mode==="occluded" && i===2)landmarks[id+4].visibility=.64;
  }
  return {landmarks,worldLandmarks,timestampMs:1000+t*1000};
}

function run(opts) {
  const {mode,hz,hand,phase}=opts;
  const motion=new AirFlow(),wick=new Wick();
  let seed=193127+Math.round(phase*100000)+hand*737;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296*2-1;};
  let onset=null,lean=null,nextTick=600;
  const drawTo=now=>{
    // Synthetic 60 Hz display. A tilt of .05 is 5 out of 101 art units.
    while (nextTick<now) {
      const state=wick.draw(nextTick);
      if(!state.extinguished && Math.abs(state.tilt)>.05)lean??=nextTick-1000;
      nextTick+=1000/60;
    }
  };
  for(let i=-3;i<=Math.ceil(1.2*hz);i++){
    if(["drop","no-elbow","reach-drop"].includes(mode)&&i===2)continue;
    const frame=pose(opts,i,random), now=frame.timestampMs+(mode==="stale"?181:25);
    drawTo(now);
    motion.sample(frame,now,aspect,"middle");
    const gust=motion.latest;
    const flight=wick.send(gust,now,"middle");
    if(gust?.flow>.02 && flight!==undefined)onset??=now+flight-1000;
  }
  drawTo(3000);
  return {onset,lean,out:wick.outAt!==null};
}

for(const mode of ["sweep","drop","occluded","no-elbow","slow","turn","noise","stale","absent","reach","reach-drop"]){
  for(const hz of [10,11]) {
    const starts=[],tilts=[];
    let trials=0,out=0;
    for(const hand of [11,12])for(const mirror of [1,-1])for(const cropped of [false,true])
      for(let n=0;n<100;n++){
        const result=run({mode,hz,hand,mirror,cropped,phase:n/100});
        trials++;
        if(result.onset!==null)starts.push(result.onset);
        if(result.lean!==null)tilts.push(result.lean);
        out+=Number(result.out);
      }
    const median=xs=>{
      xs.sort((a,b)=>a-b);
      const i=xs.length>>1;
      return xs.length?Math.round(xs.length%2 ? xs[i] : (xs[i-1]+xs[i])/2):null;
    };
    console.log(JSON.stringify({mode,hz,trials,onsets:starts.length,out,onsetMs:median(starts),
      leans:tilts.length,leanMs:median(tilts)}));
  }
}
