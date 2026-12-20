import {rise} from "../air/technique.js";
import {lesson} from "../air/lesson.js";

const {sin,cos,PI,hypot,sqrt,min,max,tanh}=Math;
const add=(a,b,s=1)=>({x:a.x+b.x*s,y:a.y+b.y*s,z:a.z+b.z*s});
const mul=(a,s)=>({x:a.x*s,y:a.y*s,z:a.z*s});
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const norm=a=>hypot(a.x,a.y,a.z);
const unit=a=>mul(a,1/norm(a));
const mix=(a,b,s)=>a+(b-a)*s;
const arc=(t,a,b,c,d)=>rise(t,a,b)*(1-rise(t,c,d));
export const passes=[{start:2.52,end:3.20},{start:5.84,end:6.14}];
export const wick={x:1.236,y:1.236,z:.115};
export const stop=6.14, duration=11;
// Solve the intersection of the two bone spheres in the plane of a pole.
// In the final part of arm extension, approach full reach asymptotically.
function chain(base,target,pole,l,r,soft=0){
  const ray=add(target,base,-1),axis=unit(ray),d=norm(ray);
  const limit=l+r-.004-soft;
  const span=soft && d>limit ? limit+soft*tanh((d-limit)/soft) : d;
  const end=add(base,axis,span);
  const bend=unit(add(pole,axis,-dot(pole,axis)));
  const along=(l*l-r*r+span*span)/(2*span);
  return {base,joint:add(add(base,axis,along),bend,sqrt(max(0,l*l-along*along))),end};
}
// +X faces the candle, +Y up, +Z towards viewer. Model units only.
export function pose(t){
  const load=arc(t,1.9,2.45,2.5,3.08)*.46+arc(t,4.52,5.68,5.69,6.04);
  const drive=(lead,delay)=>arc(t,2.52-lead*1.5,3.2-lead,3.35+delay,4.18+delay)*.86+
    arc(t,5.84-lead,6.14-lead*.67,6.225+delay,6.88+delay);
  const hips=drive(.136,.195), ribs=drive(.076,.105), hand=drive(0,0);
  const twist=drive(.046,.054);
  const pivot=drive(.165,.23);
  const recoil=arc(t,6.22,6.52,6.55,7.25);
  const breath=sin(t*PI*6/11)*(.009-.007*hand);
  const ready=arc(t,.45,1.79,8.4,10.46);
  const hipYaw=-.28-.22*load+.73*hips;
  const yaw=-.415-.24*load+1.06*twist;
  const lean=.038+.075*ready-.056*load+.146*ribs-.026*recoil+.8*breath;
  const pelvis={x:-.025-.078*load+.173*hips-.02*recoil,y:.876-.05*ready-.043*hips-.036*load+breath,z:.017*load-.036*hips};
  const spine={x:sin(lean),y:cos(lean),z:0};
  const chest=add(pelvis,spine,.518);
  const head=add(chest,{x:.055+.027*ready+.038*ribs,y:.18-.027*hand-.011*load,z:-.01});
  const across=(yaw,angle)=>({x:sin(yaw)*cos(angle),y:-sin(yaw)*sin(angle),z:cos(yaw)});
  const shoulder=side=>{
    const a=add(chest,across(yaw,lean*.38),side*.174);
    a.y-=.038+(side<0?.057*ribs:0);
    return a;
  };
  const hip=side=>add(pelvis,across(hipYaw,0),side*.105);
  // Trailing foot rocks about a stationary toe, lead shoe stays planted.
  const pitch=.39*pivot;
  const rearAnkle={x:-.243-.176*cos(pitch)+.072*sin(pitch),
    y:.072*cos(pitch)+.176*sin(pitch),z:.177};
  const back=chain(hip(1),rearAnkle,{x:.33,y:0,z:1},.47,.45);
  const front=chain(hip(-1),{x:.409,y:.072,z:-.184},{x:1,y:0,z:-.28},.47,.45);
  const punch=chain(shoulder(1),{
    x:mix(pelvis.x+.23+.037*ready-.115*load,1.144,hand)-.088*recoil,
    y:mix(pelvis.y+.13+.348*ready-.057*load,1.27,hand)-.057*recoil+.028*sin(PI*hand),
    z:mix(.293,.115,hand)}, {x:0,y:-1,z:.28},.322,.362,.088);
  const guard=chain(shoulder(-1),{
    x:pelvis.x+.374+.111*ready-.056*ribs+.035*load,
    y:pelvis.y+.145+.34*ready+.062*ribs+.03*load,z:-.174+.112*ready},
    {x:0,y:-1,z:-.22},.322,.362,.085);
  return {pelvis,chest,head,back,front,guard,punch,pitch,load,hips,ribs,hand,lean,yaw,
    wrist:add(punch.end,unit(add(punch.joint,punch.end,-1)),.095)};
}
// Only the two forward windows feed the existing lesson. No clock-triggered
// extinction. A motionless replacement rig leaves the flame lit throughout.
export function simulation(sample=pose){
  const {frames,impulses}=lesson(sample,passes,w=>Math.round(174*max(0,wick.x-w.x)));
  function at(t){
    const u=min(frames.length-1,max(0,t*100)),i=Math.floor(u);
    const [a,age]=frames[i],[b]=frames[i+1]||frames[i];
    const state={...a};
    if(a.extinguished===b.extinguished)
      for(const key of ["tilt","heat","ignition","flow"])state[key]=mix(a[key],b[key],u-i);
    return {state,age:age+(a.extinguished?(u-i)*.01:0)};
  }
  return {at,impulses};
}
