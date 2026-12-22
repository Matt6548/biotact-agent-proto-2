import {flameBend} from "./wick.js";

const {sin,cos,exp,min,max,abs}=Math;
const clamp=x=>max(0,min(1,x));
// The photo is an unlit, stationary wick. All combustion and wind come
// from Wick, including delayed arrivals between two animation frames.
export function rainFlame(state,time,age) {
  const wind=flameBend(state,age);
  const flicker=.035*sin(time*6)+.022*sin(time*15.7)+.015*sin(time*23.1);
  const life=state.extinguished?clamp(1-age/.132):state.ignition;
  return {
    glow:life*(.72+.24*state.heat+flicker),
    angle:wind*1.24+.025*sin(4*time)+.014*sin(10.6*time),
    length:(.25+.75*life)*(1+flicker-.24*abs(wind)),
    width:(.22+.78*life)*(1-.23*abs(wind)-flicker),
    curl:9*sin(time*5.1)+4*sin(time*11)+wind*17
  };
}

function stops(g,colors) {
  for(const [at,color] of colors)g.addColorStop(at,color);
  return g;
}

function glow(c,x,y,r,color,alpha) {
  if(alpha<=0)return;
  const g=c.createRadialGradient(x,y,0,x,y,r);
  c.save();
  c.globalCompositeOperation="lighter";
  c.globalAlpha=clamp(alpha);
  c.fillStyle=stops(g,[[0,color+"ff"],[.25,color+"88"],[.6,color+"24"],[1,color+"00"]]);
  c.fillRect(x-r,y-r,2*r,2*r);
  c.restore();
}

function fire(c,{angle,length,width,curl,glow:light},time) {
  if(light<=0)return;
  const x=sin(angle)*94*length,y=-cos(angle)*94*length;
  glow(c,x,y,432,"#ff6819",.29*light);
  glow(c,x,y,171,"#ff730e",.46*light);
  glow(c,0,114,221,"#ff8416",.67*light);
  c.save();
  c.rotate(angle);
  c.scale(width,length);
  // Leave a transparent centre at the foot, so the charred wick stays visible.
  const body=c.createLinearGradient(0,32,0,-221);
  stops(body,[[0,"#417bff00"],[.06,"#528dff99"],[.14,"#ffa43bcc"],
    [.25,"#fff5aa"],[.46,"#fffddd"],[.83,"#ffdf67"],[1,"#ff791800"]]);
  const tip=curl,waist=6*sin(time*7.25);
  c.beginPath();
  c.moveTo(0,32);
  c.bezierCurveTo(-74,31,-51+waist,-61,-30+waist,-111);
  c.bezierCurveTo(-14,-156,tip-7,-192,tip,-221);
  c.bezierCurveTo(tip+3,-183,28+waist,-134,39+waist,-90);
  c.bezierCurveTo(59,-26,54,28,0,32);
  c.closePath();
  c.globalAlpha=clamp(light*1.15);
  c.fillStyle=body;
  c.shadowColor="#ff8115";c.shadowBlur=12;
  c.fill();
  c.shadowBlur=0;
  c.clip();
  const core=c.createRadialGradient(0,17,1,0,17,35);
  c.scale(1,1.87);
  c.fillStyle=stops(core,[[0,"#110b12f7"],[.38,"#33181dde"],[.77,"#533d5e66"],[1,"#518bfc00"]]);
  c.fillRect(-45,-44,90,70);
  c.restore();
  glow(c,x*.72,y*.72,90,"#ffe553",light*.63);
}

// Advect successive emissions, not the whole plume at once. The leading
// edge carries the gust and the later smoke rises almost vertically.
function smoke(c,age,dir,emitted,opacity) {
  const end=min(age,1.98);
  const begin=max(0,age-emitted);
  c.save();
  c.lineCap="round";
  c.globalCompositeOperation="screen";
  if(end<=begin){c.restore();return;}
  // Continuous fine filaments. Vary their diffusion as they cool and
  // taper at the moving front rather than cutting off a solid tube.
  const ink=c.createLinearGradient(0,-214*begin,0,-214*end);
  const tint=a=>"rgba(202,222,235,"+(a*opacity*exp(-.68*age))+")";
  c.strokeStyle=stops(ink,[[0,tint(.04)],[.24,tint(.093)],[.63,tint(.057)],[1,tint(0)]]);
  for(let i=0;i<29;i++) {
    const u=(i-14)/14,phase=i*2.4;
    c.beginPath();
    for(let s=begin;s<=end;s+=.012) {
      const birth=age-s;
      const drift=156*dir*(1-exp(-6*s))*exp(-4*birth);
      const spread=(5+26*s)*u;
      const swirl=7*s-2.7*age;
      const x=drift+s*(39*sin(swirl)+19*sin(14*s-5*age+u*.6))
        +spread*cos(swirl+u)+sin(phase+12*birth)*s*14;
      const y=-214*s+s*(21*cos(swirl)+18*sin(phase+5*birth))+spread*.7*sin(8*s+u);
      c.lineTo(x,y);
    }
    c.lineWidth=1.4+1.8*(1+sin(phase));
    c.stroke();
  }
  c.restore();
}

function shower(c,w,h,t) {
  c.lineWidth=1.45;
  c.strokeStyle="#bbdff222";
  c.beginPath();
  for(let i=1;i<=110;i++) {
    const x=(i*.618034%1-.5)*w;
    const y=((i*.721+t*(.88+.09*(i%7)))%1-.5)*(h+80);
    if(abs(x)<202 && y>-230)continue;
    c.moveTo(x,y);c.lineTo(x-3,y+12+i%15);
  }
  c.stroke();
}

export async function rainScene(canvas,backdrop) {
  const photo=new Image();
  photo.src=backdrop;
  await photo.decode();
  const c=canvas.getContext("2d",{alpha:false});
  if(!c)throw Error("Canvas unavailable");
  const base=document.createElement("canvas");
  const background=base.getContext("2d",{alpha:false});
  if(!background)throw Error("No backdrop surface");
  return {draw(state,time,age,tracking=false,quiet=false) {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const d=min(devicePixelRatio,Math.sqrt((tracking?75000:930000)/(w*h)));
    const W=Math.round(w*d),H=Math.round(h*d);

    // Fit horizontally on ultrawide displays without cropping the flame tip.
    const k=H/941;
    const width=W/k;
    // Scale the photograph once per size. Only flame, smoke and rain vary.
    if(base.width!==W||base.height!==H||canvas.width!==W||canvas.height!==H){
      canvas.width=base.width=W;
      canvas.height=base.height=H;
      background.setTransform(k,0,0,k,W/2,433*k);
      background.drawImage(photo,-838,-433);
      if(width>1668)for(const side of [-1,1]){
        background.drawImage(photo,side<0?0:1670,0,2,941,side<0?-width/2:833,-433,width/2-832,941);
      }
    }
    c.resetTransform();
    c.drawImage(base,0,0);
    c.setTransform(k,0,0,k,W/2,433*k);
    if(!quiet)shower(c,width,941,time);
    const f=rainFlame(state,quiet?0:time,age);
    fire(c,f,quiet?0:time);
    glow(c,10,-11,34,"#ff4104",.9*state.heat);
    glow(c,16,-14,11,"#ff9744",state.heat);
    c.translate(14,-15);
    if(state.extinguished)smoke(c,age,state.tilt,age,clamp(1.5-age*.5));
    if(state.trail){
      const a=state.trail;
      smoke(c,a.age,a.direction,a.emitted,1-a.release);
    }
  }};
}
