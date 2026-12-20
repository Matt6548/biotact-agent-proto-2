import lit from "./wax-lit.webp";
import dark from "./wax-dark.webp";
import drawing from "./candle.svg?raw";
import {flameBend} from "./wick.js";

const {sin,cos,exp,abs,max,min}=Math;
const point=(x,y)=>x.toFixed(1)+" "+y.toFixed(1);

// Each shell has its own width and apex. The lower part hugs the wick,
// while the top follows the gust and a smaller, faster travelling ripple.
function flame(height,lean,ripple,width,tip,base=0) {
  const at=(side,h)=>{
    const u=base+(tip-base)*h;
    const centre=lean*u*(.16+.84*u)+ripple*u*(2.7*u-1.7);
    return point(centre+width*side,-height*u);
  };
  return "M"+at(0,0)+
    "C"+at(-.72,.035)+" "+at(-1,.13)+" "+at(-1,.31)+
    "C"+at(-1,.52)+" "+at(-.24,.83)+" "+at(0,1)+
    "C"+at(.19,.84)+" "+at(1,.53)+" "+at(1,.31)+
    "C"+at(1,.14)+" "+at(.65,.03)+" "+at(0,0)+"Z";
}

// Smoke leaves the bent flame in a brief lateral puff. Later wisps rise
// almost vertically and fan out with height. No animation history is stored.
function smokeBand(age,direction,phase,width,release) {
  const height=207*(1-exp(-age*1.28)), base=min(height*.85,65*release);
  const driftSpeed=.9*direction*exp(-.79*age);
  const left=[],right=[];
  for(let i=0;i<=24;i++) {
    const u=i/24, y=base+(height-base)*u;
    const drift=driftSpeed*y*(.4+.6*u);
    const wave=sin(y*.054-age*3.3+phase)+.36*sin(y*.116-age*5.8+phase*.7);
    const x=238+drift+y*.155*wave;
    const spread=width*(.75+y*.023)*(1+.48*cos(y*.086-age*4+phase));
    left.push(point(x-spread,211-y));
    right.push(point(x+spread,211-y));
  }
  return "M"+left.join("L")+"L"+right.reverse().join("L")+"Z";
}

export function lightScene(host) {
  host.innerHTML=drawing;
  const nodes=Object.fromEntries([...host.querySelectorAll("[id]")].map(el=>[el.id,el]));
  // Keep the vector candle if either plate is unavailable. The two Cycles
  // renders share the same projection, including the end of the wick.
  let loaded=0;
  for (const [plate,url] of [[nodes.moonlit,dark],[nodes.candlelit,lit]]) {
    plate.addEventListener("load",()=>{
      if(++loaded===2) {
        nodes.plates.removeAttribute("visibility");
        nodes.fallback.setAttribute("display","none");
      }
    },{once:true});
    plate.setAttribute("href",url);
  }
  const set=(el,key,value)=>{
    if(el.getAttribute(key)!==value) el.setAttribute(key,value);
  };
  const opacity=(el,v)=>set(el,"opacity",min(1,v).toFixed(2));
  const centre=(el,x)=>set(el,"cx",x.toFixed(1));

  function draw(state,seconds,age) {
    const {tilt,instability,ignition=1,heat=1,trail}=state;
    const flicker=.53*sin(seconds*4.7)+.29*sin(seconds*11.3)+.18*sin(seconds*19.2);
    const squash=max(0,1-age/.18)*ignition;
    const strength=squash*(1-.22*instability+.04*flicker)*(.58+.42*heat);
    opacity(nodes.candlelit,strength);
    const bend=flameBend(state,age);
    // Shorten the whole tongue during extinction and relighting, including
    // its sideways travel. The base stays on the wick even at full bend.
    const lean=(bend*(101+30*age)+3.6*flicker)*Math.sqrt(squash);
    opacity(nodes.fire,squash);
    if (squash>0) {
      set(nodes.fire,"transform","translate(238 "+(211+9*squash).toFixed(1)+")");
      const wake=sin(seconds*8.7)+.6*sin(seconds*16+.7)+.4*cos(seconds*20.5);
      const ripple=wake*(1.9+instability*4)*squash;
      const height=(117+5*flicker)*(1-.39*abs(bend)-.14*instability)*squash*(.72+.28*heat);
      const width=(19.8-.9*flicker)*(1-.06*abs(bend))*Math.sqrt(squash);
      const shell=flame(height,lean,ripple,width,1);
      set(nodes.edge,"d",shell);
      set(nodes.outer,"d",shell);
      set(nodes.inner,"d",flame(height,lean,ripple,width*.86,.92,.025));
      set(nodes.heart,"d",flame(height,lean,ripple,width*.68,.76+wake*.015,.11));
      set(nodes.foot,"d",flame(height,lean,ripple,width*.62,.34));
      centre(nodes.halo,238+lean*.31);
      set(nodes.halo,"cy",(222-height*.44).toFixed(1));
      centre(nodes.spill,240+lean*.16);
      centre(nodes.pool,239+lean*.12);
      centre(nodes.glint,240+lean*.066);
    }
    opacity(nodes.halo,.94*strength);
    opacity(nodes.spill,.53*strength);
    opacity(nodes.pool,.69*strength);
    opacity(nodes.coal,(1-.27*squash)*heat);
    opacity(nodes.warmth,.2+.76*strength);
    opacity(nodes["wax-body"],.41+.59*min(1,strength));
    opacity(nodes.saucer,.45+.55*min(1,strength));
    opacity(nodes.reflection,.67*strength);
    // Relighting stops smoke production immediately, even during its onset.
    const elapsed=trail?.age??age, emitted=trail?.emitted??age, release=trail?.release??0;
    const smoke=min(1,max(0,(emitted-.055)*4.5),max(0,(3-elapsed)*2.5))
      *(.67+.33*heat)*exp(-elapsed*.37)*(1-release)**2;
    opacity(nodes.vapour,smoke);
    if (smoke>.01) {
      const direction=trail?.direction??tilt;
      set(nodes.strand,"d",smokeBand(elapsed,direction,0,1.18,release));
      set(nodes.ribbon,"d",smokeBand(elapsed,direction,1.5,.72,release));
      set(nodes.mist,"d",smokeBand(elapsed,direction,.32,2.4,release));
    }
  }
  return {draw};
}
