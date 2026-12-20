// Original mono sound design. Deterministic so that the on-device and offline
// renders keep the silence at the same point in the cut.
export const RATE=24000, LENGTH=24, HIT=15.5;
const {sin,exp,PI,min,max}=Math;
const tau=2*PI;
const ramp=x=>min(1,max(x,0));
export function rainScore(){
  const out=new Float32Array(RATE*LENGTH);
  let seed=7655;
  const noise=()=>((seed=seed*16807%2147483647)/1073741824)-1;
  function layer(start,duration,sample) {
    const n=Math.round(start*RATE);
    for(let i=0;i<duration*RATE && i+n<out.length;i++)out[i+n]+=sample(i/RATE);
  }
  let wind=0,fine=0,heavy=0;
  for(let i=0;i<out.length;i++){
    const t=i/RATE;
    const n=noise();
    wind+=.026*(n-wind);fine+=.52*(n-fine);heavy+=.028*(wind-heavy);
    const bed=.82+.15*sin(.74*t)+.09*sin(3.7*t);
    const gap=1-.96*ramp((t-13.79)/.8)*ramp((17.38-t)/1.5);
    out[i]=gap*(bed*(.024*fine+.144*wind+.25*heavy)+.026*sin(2*tau*36.71*t)+.022*sin(tau*110.3*t));
  }
  function drop(at,f,g){
    layer(at,.17,t=>g*exp(-t*34)*(1-exp(-t*1800))*(sin(tau*f*t*(1+2.2*t))+.27*noise()));
  }
  for(let i=0;i<370;i++){
    const t=(noise()+1)*12;
    if(t<13.7||t>17.2)drop(t,2100+1250*noise(),.006+.021*(.5+.5*noise())**4);
  }
  for(const at of [1.27,3.02,5.53,6.38,17.12,21.05])drop(at,690,.17);
  function string(at,f,g){
    for(const [delay,volume] of [[0,1],[.192,.2],[.35,.095],[.61,.055]]){
      layer(at+delay,5,t=>{
        const a=tau*f*t+.19*sin(19*t)+.33*exp(-80*t);
        return g*volume*(1-exp(-t*195))*exp(-1.08*t)*
          (sin(a)+.45*sin(2.002*a)*exp(-1.6*t)+.16*sin(3.009*a)+.28*sin(5.018*a)*exp(-4*t));
      });
    }
  }
  for(const note of [[.26,146.83,.26],[.45,220,.15],[3.29,293.66,.21],[5.65,329.63,.12],
    [7.93,110,.25],[8.19,146.83,.17],[10.59,220,.12],[17.21,293.66,.18],[19.83,146.83,.22],
    [20.12,220,.17],[21.36,440,.08]])string(...note);
  function drum(at,g,hz){
    layer(at,1.6,t=>g*exp(-4.5*t)*(1-exp(-420*t))*(sin(tau*(hz*t-1.3*exp(-35*t)))+
      .36*sin(tau*1.59*hz*t)+.44*noise()*exp(-80*t)));
  }
  drum(3.31,.22,83);drum(11.98,.22,62);drum(13.16,.34,72);
  function air(time,width,g,cutoff){
    let y=0;
    layer(time-width,width*2,t=>{
      y+=cutoff*(noise()-y);
      return g*y*sin(t*PI/(2*width))**3;
    });
  }
  air(11.47,.57,.08,.14);air(12.13,.17,.19,.58);
  air(13.22,.24,.34,.32);air(14,.57,.13,.1);
  air(HIT-.067,.19,.86,.12);air(HIT+.04,.102,.37,.56);
  drum(HIT,.47,58);air(HIT+.38,.28,.1,.33);
  for(let i=0;i<out.length;i++)out[i]=Math.tanh(1.24*out[i])*min(1,i/RATE*2,(out.length-1-i)/RATE*.8);
  return out;
}
