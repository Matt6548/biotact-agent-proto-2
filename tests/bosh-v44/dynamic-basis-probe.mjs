import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const [root='.',destination]=process.argv.slice(2);
const {FreePracticeEngine}=await import(pathToFileURL(resolve(root,'src/features/free-practice.js')));

// Independent controlled transforms of a complete two-arm synthetic rig.
// No camera/model inference. All angles and expected classifications are fixed
// before evaluation; unsupported back-facing poses are labelled separately.
const rad=a=>a*Math.PI/180;
const path=[0,0,0,.08,.16,.24,.32,.4,.4,.4,.4,.4];
const sweep=i=>Math.max(0,Math.min(1,(i-2)/6));
const cases=[
  {name:'front',action:'front',expected:1},
  {name:'side',action:'side',expected:0},
  {name:'back',action:'back',expected:0},
  {name:'up',action:'up',expected:0},
  {name:'rigid-yaw',action:'rest',yaw:i=>-35+70*sweep(i),expected:0},
  {name:'rigid-lean',action:'rest',pitch:i=>30*sweep(i),expected:0},
  {name:'rigid-translation',action:'rest',translation:i=>[0,0,-.4*sweep(i)],expected:0},
  {name:'front-dynamic-yaw-right',action:'front',yaw:i=>-35+70*sweep(i),expected:1},
  {name:'front-dynamic-yaw-left',action:'front',yaw:i=>35-70*sweep(i),expected:1},
  {name:'front-dynamic-pitch',action:'front',pitch:i=>30*sweep(i),expected:1},
  {name:'side-dynamic-yaw',action:'side',yaw:i=>-35+70*sweep(i),expected:0},
  {name:'back-dynamic-yaw',action:'back',yaw:i=>-35+70*sweep(i),expected:0},
  {name:'up-dynamic-yaw',action:'up',yaw:i=>-35+70*sweep(i),expected:0},
  {name:'rear-facing-forward',action:'front',yaw:()=>180,expected:0,unsupported:true},
  {name:'rear-facing-backward',action:'back',yaw:()=>180,expected:0,unsupported:true},
];
function sample(i,hand,condition){
  const landmarks=Array(33).fill(null),worldLandmarks=Array(33).fill(null);
  const yaw=rad(condition.yaw?.(i)??0),pitch=rad(condition.pitch?.(i)??0);
  const shift=condition.translation?.(i)??[0,0,0];
  function point(k,x,y,z){
    const y1=y*Math.cos(pitch)-z*Math.sin(pitch),z1=y*Math.sin(pitch)+z*Math.cos(pitch);
    const x2=x*Math.cos(yaw)+z1*Math.sin(yaw),z2=-x*Math.sin(yaw)+z1*Math.cos(yaw);
    const p={x:x2+shift[0],y:y1+shift[1],z:z2+shift[2]};
    worldLandmarks[k]=p;
    const scale=1/(3+p.z);
    landmarks[k]={x:.5+p.x*1.1*scale,y:.61+p.y*1.2*scale,z:p.z*scale,visibility:.99};
  }
  for(let k=0;k<2;k++){
    const moving=(hand==='left'?k===0:k===1)&&condition.action!=='rest';
    const sign=k?1:-1,amount=moving?path[i]:0;
    const action=moving?condition.action:'front';
    const advance=action==='front'?amount:action==='back'?-amount:0;
    const side=action==='side'?sign*amount:0,up=action==='up'?-amount:0;
    const sx=sign*.198,sy=-.504;
    point(23+k,sign*.141,0,0);point(11+k,sx,sy,0);
    // Shoulder-relative wrist trajectory; construct a two-link .328 m arm.
    point(15+k,sx+side,sy+up,-.15-advance);
    const distance=Math.hypot(side,up,.15+advance);
    const bend=Math.sqrt(Math.max(0,.328**2-(distance/2)**2));
    const arm=[side,up,-.15-advance].map(v=>v/distance);
    const axis=Math.abs(arm[1])<.95?[0,1,0]:[1,0,0];
    const component=arm.reduce((s,v,j)=>s+v*axis[j],0);
    const perpendicular=axis.map((v,j)=>v-component*arm[j]);
    const norm=Math.hypot(...perpendicular);
    const delta=perpendicular.map(v=>v/norm*bend);
    point(13+k,sx+side/2+delta[0],sy+up/2+delta[1],(-.15-advance)/2+delta[2]);
  }
  return {landmarks,worldLandmarks,timestampMs:1000+i*33,fps:30,diagnostics:{frameToResultMs:25}};
}
const result=[];
for(const condition of cases)for(const hand of ['left','right']){
  const engine=new FreePracticeEngine();engine.start();
  const rows=path.map((x,i)=>engine.onFrame(sample(i,hand,condition)));
  result.push({case:condition.name,hand,expected:condition.expected,unsupported:!!condition.unsupported,
    valid:rows.filter(r=>r.analysis.quality.ok).length,total:rows.length,
    hits:rows.filter(r=>r.strike).length,
    events:rows.flatMap((r,i)=>r.strike?[{index:i,...r.strike}]:[]),
    direction:rows.flatMap((r,i)=>r.analysis.directionMetrics?[{index:i,...r.analysis.directionMetrics}]:[]),
    reasons:[...new Set(rows.flatMap(r=>r.analysis.quality.reasons).concat(rows.map(r=>r.analysis.directionReason).filter(Boolean)))],
  });
}
const failures=result.filter(r=>!r.unsupported&&(
  r.hits!==r.expected||r.valid!==r.total||r.events.some(e=>e.hand!==r.hand)));
const report={scope:'Synthetic direct FreePracticeEngine audit. Dynamic rigid transforms do not establish physical-camera accuracy. Rear-facing poses are outside the stated supported stance and are already disclosed as a limitation.',
  sha:execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  supportedCases:result.filter(r=>!r.unsupported).length,supportedFailures:failures.length,
  unsupportedCases:result.filter(r=>r.unsupported).length,result};
if(destination)writeFileSync(destination,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(report,null,2));
if(failures.length)process.exitCode=1;
