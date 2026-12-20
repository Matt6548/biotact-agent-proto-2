import lit from "./wax-lit.webp";
import dark from "./wax-dark.webp";
import drawing from "./candle.svg?raw";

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
function smokeBand(age,direction,phase,width) {
  const height=207*(1-exp(-age*1.28));
  const left=[],right=[];
  for(let i=0;i<=24;i++) {
    const u=i/24, y=height*u;
    const drift=direction*y*.63*exp(-1.6*age*(1-u));
    const wave=sin(y*.047-age*3.3+phase)+.44*sin(y*.093-age*4.9+phase*.7);
    const x=238+drift+y*.13*wave;
    const spread=width*(.85+y*.037)*(1+.4*cos(y*.086-age*4+phase));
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
  const opacity=(el,v)=>{
    const next=v.toFixed(2);
    if(el.getAttribute("opacity")!==next) el.setAttribute("opacity",next);
  };

  function draw({tilt,instability,ignition=1,heat=1},seconds,age) {
    const flicker=.53*sin(seconds*4.7)+.29*sin(seconds*11.3)+.18*sin(seconds*19.2);
    const squash=max(0,1-age/.18)*ignition;
    const strength=squash*(1-.22*instability+.04*flicker)*(.58+.42*heat);
    opacity(nodes.candlelit,min(1,strength));
    const lean=tilt*(101+30*age)+3.6*flicker;
    opacity(nodes.fire,squash);
    if (squash>0) {
      nodes.fire.setAttribute("transform","translate(238 "+(211+9*squash)+")");
      const wake=sin(seconds*8.7)+.6*sin(seconds*16+.7)+.4*cos(seconds*20.5);
      const ripple=wake*(1.9+instability*4)*squash;
      const height=(117+5*flicker)*(1-.39*abs(tilt)-.14*instability)*squash*(.72+.28*heat);
      const width=(19.8-.9*flicker)*(1-.06*abs(tilt))*Math.sqrt(squash);
      const shell=flame(height,lean,ripple,width,1);
      nodes.edge.setAttribute("d",shell);
      nodes.outer.setAttribute("d",shell);
      nodes.inner.setAttribute("d",flame(height,lean,ripple,width*.87,.93,.025));
      nodes.heart.setAttribute("d",flame(height,lean,ripple,width*.68,.72,.11));
      nodes.foot.setAttribute("d",flame(height,lean,ripple,width*.62,.36));
      nodes.halo.setAttribute("cx",240+lean*.31);
      nodes.halo.setAttribute("cy",222-height*.44);
      nodes.glint.setAttribute("cx",240+lean*.066);
    }
    opacity(nodes.halo,.94*strength);
    opacity(nodes.coal,(.60+.40*min(1,age*8))*heat);
    opacity(nodes.warmth,.2+.76*strength);
    opacity(nodes["wax-body"],.41+.59*min(1,strength));
    opacity(nodes.saucer,.45+.55*min(1,strength));
    opacity(nodes.reflection,.67*strength);
    const smoke=min(1,max(0,(age-.055)*4.5),max(0,(3-age)*2.5))*(.67+.33*heat)*exp(-age*.51);
    opacity(nodes.vapour,smoke);
    if (smoke>.01) {
      nodes.strand.setAttribute("d",smokeBand(age,tilt,0,1));
      nodes.ribbon.setAttribute("d",smokeBand(age,tilt,1.7,.7));
      nodes.mist.setAttribute("d",smokeBand(age,tilt,.32,2));
    }
  }
  return {draw};
}
