// Original synthetic room tone, cloth and a low plucked string. Seconds.
import {duration,stop} from "./rig.js";
export const rate=24000;
export function score(){
  const data=new Float32Array(duration*rate);
  let seed=137,wind=0,low=0;
  const {PI,sin,exp,min,tanh}=Math;
  const tau=2*PI;
  function note(t,f){
    if(t<0)return 0;
    return (1-exp(-120*t))*exp(-1.38*t)*(sin(tau*f*t)+.38*sin(2.001*tau*f*t)+.15*sin(3*tau*f*t));
  }
  const swell=(t,w)=>exp(-(t*t)/(w*w));
  for(let i=0;i<data.length;i++){
    const t=i/rate,d=t-stop,n=(seed=seed*16807%2147483647)/1073741824-1;
    wind+=.19*(n-wind);low+=.03*(wind-low);
    const room=(1-.91*swell(d+.47,.6))*(.044*wind+.16*low+.016*sin(tau*55*t));
    const move=wind*(.23*swell(t-2.96,.21)+.12*swell(t-3.7,.31)+
      .16*swell(t-5.57,.18)+1.04*swell(d+.112,.092)+.31*swell(d-.41,.21)+.16*swell(t-9.25,.107));
    const chord=.23*note(t-.18,146.83)+.15*note(t-.37,220)+.14*note(t-3.33,110)+
      .23*note(t-7.2,164.81)+.185*note(t-9.14,293.66)+.15*note(t-9.24,220);
    const pulse=d<0?0:.56*(1-exp(-300*d))*exp(-6.8*d)*sin(tau*(54*d-1.1*exp(-37*d)));
    data[i]=tanh(room+move+chord+pulse)*min(1,t*4,(duration-t)*2);
  }
  return data;
}
