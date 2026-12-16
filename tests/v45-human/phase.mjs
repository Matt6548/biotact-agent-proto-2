// Controlled geometry only. Arrival delay is constant per trial. Dropped
// frames are omitted, invalid observations reset the detector.
import {relativeProbe} from "./relative.mjs";
const ease=t=>t<=0?0:t>=1?1:t**3*(10-15*t+6*t*t);
const rest={angle:2*Math.asin(.207/.656)*180/Math.PI,reach:.207,forward:.207,side:0,vertical:0};
for(const fps of [20,25,30,60])for(const profile of ["clean","noise","drop","delay","late","mixed"]){
  const stats=[0,1].map(()=>({hit:0,wrong:0,extra:0,falseEvents:0,ms:[]}));
  for(const hand of ["L","R"])for(let p=0;p<100;p++)for(const move of ["front","side","rest","spike","reverse"]){
    let seed=p+817;
    const noise=()=>2*((seed=Math.imul(1664525,seed)+1013904223>>>0)/2**32)-1;
    const methods=[relativeProbe(),relativeProbe({turn:true})],seen=[false,false];
    for(let n=0;n<fps*1.4;n++){
      const t=(n+p/100)*1000/fps,u=t-500;
      const jitter=["noise","mixed"].includes(profile);
      const age=profile==="late"?181:["delay","mixed"].includes(profile)?140:25;
      const missing=noise()<-.8;
      const v=ease(u/185)-ease((u-185)/185);
      const f=move==="spike"?Number(n===Math.round(.685*fps)):move==="rest"?0:move==="reverse"?1-ease(u/185):v;
      const length=.207+.343*f;
      const pose={L:rest,R:rest};
      pose[hand]={angle:2*Math.asin(length/.656)*180/Math.PI+(jitter?3*noise():0),
        reach:length+(jitter?.008*noise():0),forward:(move==="side"?.207:length)+(jitter?.008*noise():0),
        side:move==="side"?length-.207:0,vertical:0};
      if(missing&&["drop","mixed"].includes(profile))continue;
      methods.forEach((fn,k)=>{
        const h=fn(t+age,age>180?null:pose),s=stats[k];
        if(!h)return;
        if(move!=="front")s.falseEvents++;
        else if(h!==hand)s.wrong++;
        else if(seen[k])s.extra++;
        else {seen[k]=true;s.hit++;s.ms.push(t+age-500);}
      });
    }
  }
  for(const s of stats){
    s.ms.sort((a,b)=>a-b);
    s.p95=s.ms.length?Math.round(s.ms[Math.ceil(.95*s.ms.length)-1]):null;
    delete s.ms;
  }
  console.log("PHASE",JSON.stringify({fps,profile,C:stats[0],E:stats[1]}));
  if(stats.some(s=>s.falseEvents||s.extra||s.wrong||(profile==="late"&&s.hit)))process.exitCode=1;
}
