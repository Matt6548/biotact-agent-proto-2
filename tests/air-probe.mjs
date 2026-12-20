// Synthetic probes. No camera, video, network, clock or persistent storage.
import {AirFlow} from "../src/air/flow.js";
const A=16/9, pi=Math.PI, clamp=x=>Math.min(1,Math.max(0,x));
const ease=x=>.5-.5*Math.cos(pi*clamp(x));
function probe(mode,hz,phase,side){
  const f=new AirFlow();
  let peak=0,out=false,didSway=false,seed=193127+Math.round(phase*100000)+side*737;
  const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296*2-1};
  const duration=mode.startsWith("wave")?1:3;
  for(let i=-3;i<=Math.ceil(duration*hz);i++){
    const t=(i+phase)/hz, stamp=1000+t*1000, s=Math.sin(t*2*pi*.7);
    if(mode==="wave-drop" && i===Math.floor(hz*.2))continue;
    const count=mode==="wave-gap-light"&&i===Math.floor(hz*.2);
    const l=[],w=[];
    const x0=.5+(mode==='sway'?.12*s:0), y0=.395+(mode==='sway'?.05*s:0);
    const distant=['far-still','far-noise','wave-far'].includes(mode);
    const scale=distant?.10:mode==='retreat'?.30-.19*ease(t/2):.27;
    const yaw=mode==='turn'? .70*Math.sin(t*2*pi*.6):0;
    const xScale=scale*Math.cos(yaw);
    const m=mode==='noise'||mode==='far-noise'?.005:0;
    for(const k of [1,-1]) {
      const id=k===1?11:12, x=x0+k*xScale/2;
      l[id]={x:x+rnd()*m,y:y0+rnd()*m,visibility:1};
      w[id]={x:k*.2*Math.cos(yaw),y:0,z:k*.2*Math.sin(yaw)};
      const arm=k===side;
      const travel=arm&&mode.startsWith("wave") ? ease(t/(mode==='wave-slow'?1:.4)) :0;
      const depth=arm&&mode==='z-artifact'&&i===1?.12:arm&&mode==='z-artifact'&&i===2?.24:0;
      const z=(mode==='noise'||mode==='far-noise')?.025*rnd():0;
      l[id+4]={x:x+k*xScale*(.18-travel)-.7*scale*Math.sin(yaw)+rnd()*m,
        y:y0+scale*.30*A+rnd()*m,visibility:count&&arm?.4:1};
      w[id+4]={z:w[id].z-.28*Math.cos(yaw)-depth+z};
    }
    f.sample({timestampMs:stamp,landmarks:l,worldLandmarks:w},stamp+25,A,"middle");
    peak=Math.max(peak,f.latest?.flow??0);out||=!!f.latest?.out;
    didSway||=(f.latest?.flow??0)>.02;
  }
  return [Number(out),Number(didSway),Math.round(100*peak)];
}
console.log('Each cell is extinguished trials / trials >.02 flow / max peak (0..100), n=200. All idealized. 100 phases x two mirror sides, delay 25 ms.');
console.log('mode'.padEnd(19),...[10,11,15,20,30].map(hz=>(hz+' Hz').padEnd(12)));
for(const mode of ['still','sway','retreat','far-still','turn','noise','far-noise','z-artifact','wave','wave-far','wave-slow','wave-drop','wave-gap-light']){
  const row=[];
  for(const hz of [10,11,15,20,30]) {
    let outs=0,motion=0,peak=0;
    for(let k=0;k<100;k++)for(const side of [1,-1]){
      const [a,b,c]=probe(mode,hz,k/100,side);outs+=a;motion+=b;peak=Math.max(peak,c);
    }
    row.push([outs,motion,peak].join('/').padEnd(12));
  }
  console.log(mode.padEnd(19),...row);
}
