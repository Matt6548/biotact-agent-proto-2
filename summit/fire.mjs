// Each node is a rising parcel. The wick is fixed, while the tip inherits
// gusts from the nodes below it, bending with a small transport delay.
const {sin,cos,exp,min,max,abs,PI}=Math;
const sat=x=>max(0,min(1,x));
export function geometry(w,h){
  const scale=Math.max(Math.min(w,h*2.05)/1672,h/941);
  // The background and the simulation always share one projection.
  return {w,h,scale,x:w/2+15*scale,y:h*.46+(416-941*.46)*scale,mid:h*.46+(344-941*.46)*scale};
}
export class Plume{
  constructor(){this.init()}
  init(){
    this.t=0;this.v=0;this.q=0;this.sway=new Float32Array(18);
    this.out=null;this.direction=0;this.trigger=null;this.trail=[];this.smoke=[];
    this.light=1;this.born=-1000;this.preview=0;
  }
  push(g,now){
    if(!g||this.out!==null||this.trigger)return;
    this.trigger={...g,at:now+Math.min(g.delay,42)};
  }
  relight(now){
    this.out=null;this.trigger=null;this.born=now;this.q=0;this.v=0;this.sway.fill(0);this.preview=0;
  }
  step(now,wind=0,quiet=false){
    const dt=min(.09,max(0,(now-this.t)*.001));this.t=now;
    if(this.trigger&&now>=this.trigger.at){
      const g=this.trigger;this.trigger=null;
      this.v=g.sign*g.power*(g.out?24:14);
      if(g.out){
        this.out=now;this.direction=g.sign;
        this.smoke.push({at:now,dir:g.sign});if(this.smoke.length>3)this.smoke.shift();
      }
    }
    const n=max(1,Math.ceil(dt/.008)),h=dt/n;
    const ambient=quiet?0:.018*sin(now*.004)+.013*sin(now*.013)+.007*sin(now*.021);
    for(let j=0;j<n;j++){
      const goal=wind*(.16+(quiet?0:.045*sin(now*.007)))+ambient+this.preview;
      this.v+=(122*(goal-this.q)-11*this.v)*h;
      this.q=max(-1.32,min(1.32,this.q+this.v*h));
      this.preview*=exp(-h*16);
      this.sway[0]=this.q;
      for(let i=17;i>0;i--)this.sway[i]+=(this.sway[i-1]-this.sway[i])*(1-exp(-h*130));
    }
    const age=this.out===null?0:(now-this.out)/1000;
    this.light=this.out===null?sat((now-this.born)/210):sat(1-(age/.21)**1.7);
    this.smoke=this.smoke.filter(p=>now-p.at<1770);
    return age;
  }
}

function stops(g,...colors){
  for(let i=0;i<colors.length;i+=2)g.addColorStop(colors[i],colors[i+1]);
  return g;
}
function glow(c,x,y,rgb,w,h,p){
  if(p<=.002)return;
  c.save();c.translate(x,y);c.scale(w,h);c.globalCompositeOperation='lighter';c.globalAlpha=sat(p);
  const g=c.createRadialGradient(0,0,0,0,0,1),color='#'+rgb;
  c.fillStyle=stops(g,0,color+'ff',.27,color+'94',.58,color+'30',1,color+'00');
  c.fillRect(-1,-1,2,2);c.restore();
}
function flame(c,f,t,age,quiet){
  const l=f.light;
  const k=quiet?1:1+.024*sin(t*7.8)+.026*sin(t*13.7)+.014*sin(t*24.2);
  const a=sat(age/.21),s=f.sway[8],lift=(.2+.8*l)*(1-.24*abs(s))*k;
  const tip=(f.sway[16]*86+f.sway[5]*29)*(1-a)+a*f.direction*182;
  const base=s*21+a*f.direction*33;
  const top=-163*lift+12;
  const b=(.15+.85*l)*(1-.15*abs(s))/k;
  const p=l*(.8+.17*k-.15*abs(s));
  const ripple=quiet?0:sin(t*8.6)*.038+sin(t*16.8)*.029;
  // Light on the wax lip, the brass rim and the water follows the same
  // temperature, leaning slightly toward the moving tip.
  glow(c,-15+tip*.14,64,'ff9826',118,22,(.38+ripple)*p);
  glow(c,-18+tip*.16,276,'ffaa4c',89,7,(.32+ripple)*p);
  for(let j=0;j<7;j++){
    const wave=quiet?0:sin(j*3+t*(1.5+j*.16));
    glow(c,-16+tip*.17+wave*(j+2),334+13*j+wave,'ffab51',56-4*j,3.5,(.17+.048*wave)*p);
  }
  glow(c,base,45,'ff9c32',151,103,.49*p);
  glow(c,-12,110,'ff8428',112,179,.26*p);
  glow(c,tip*.32,-56,'ff5b0d',321,326,.28*p);
  glow(c,tip*.42,-60,'ff7809',141,169,.42*p);
  glow(c,tip*.29,-41,'ffc535',71,100,.57*p);
  glow(c,-18+tip*.07,278,'e87511',233,27,.25*p);
  glow(c,-20+tip*.15,417,'f7861c',62,130,.18*p);
  // Occlude the spill with the charred wick. Repaint its curved tip.
  if(l>.015){
    c.save();c.globalAlpha=l*.90;c.lineCap='round';
    c.strokeStyle=stops(c.createLinearGradient(0,0,0,58),0,'#41170f',.57,'#28120b',1,'#6e3417');
    c.lineWidth=7.3;c.beginPath();c.moveTo(-19,56);c.bezierCurveTo(-16,37,-31,8,0,0);c.stroke();
    c.strokeStyle='#c56329';c.lineWidth=1.25;c.stroke();c.restore();
  }
  glow(c,0,0,'ff3108',17,16,f.out===null?.85:exp(-age*2.2));
  glow(c,0,-1,'ffb636',6,6,f.out===null?.93:exp(-age*3));
  if(l<.01)return;
  // A continuous contour through the outer layer, hot luminous inner layer
  // and narrow blue base. The tip retains momentum as the base pinches off.
  const points=[];
  for(let i=0;i<=17;i++){
    const u=i/17;
    const x=(f.sway[i]*88+f.sway[4]*28)*(1-a)*u**1.17
       +a*f.direction*(27+155*u)+3.5*sin(7*t-6*u)*u*(quiet?0:1)-5*(1-u);
    const y=15+u*(top-15);
    const eddy=quiet?0:.042*sin(12*t-7*u)+.022*sin(17*t-13*u);
    const r=32*b*(1-u)**1.24*Math.pow(1-exp(-u*11),.54)*1.45*(1+eddy);
    points.push([x,y,r]);
  }
  function layer(width,height,fill,opacity){
    c.save();c.globalAlpha=sat(opacity);c.fillStyle=fill;c.beginPath();
    for(let side of [1,-1]){
      const edge=points.map(([x,y,r])=>[x+side*r*width,y*height]);
      if(side<0)edge.reverse();
      for(let j=0;j<edge.length-1;j++){
        const [x,y]=edge[j],[nx,ny]=edge[j+1];
        if(!j)c.lineTo(x,y);
        c.quadraticCurveTo(x,y,(x+nx)/2,(y+ny)/2);
      }
      c.lineTo(...edge.at(-1));
    }
    c.closePath();c.fill();c.restore();
  }
  const edges=stops(c.createLinearGradient(0,15,0,top),0,'#8dbdff00',.08,'#719aff',.16,'#ffc256',.38,'#ffe283',.75,'#ffb42e',1,'#fd680100');
  layer(1.1,1,edges,l*.88);
  layer(1,.985,stops(c.createLinearGradient(0,15,0,top),0,'#67acff00',.09,'#a9bfff',.20,'#fff7af',.32,'#fffff4',.62,'#fffef2',.87,'#ffe58a',1,'#ffb92b42'),l*1.18);
  layer(.75,.79,stops(c.createLinearGradient(0,10,0,top*.7),0,'#fff0cc00',.28,'#ffffef',.8,'#fff',1,'#ffffef22'),l);
  c.save();c.beginPath();c.rect(-64,-60,128,74);c.clip();c.translate(-6+a*f.direction*33,-2);c.scale(b,1.07*b);c.globalAlpha=l*.86;
  c.fillStyle=stops(c.createRadialGradient(0,3,1,0,3,24),0,'#170c18ec',.46,'#29172abb',.68,'#4a3e9366',1,'#829aff00');
  c.fillRect(-24,-24,48,48);c.restore();
  // The blue sheath partly reveals the tip of the wick.
  c.save();c.globalAlpha=.73*l*(1-a);c.lineCap='round';
  c.strokeStyle=stops(c.createLinearGradient(-18,9,-1,0),0,'#572716',.5,'#341715',1,'#ff6f2a');
  c.lineWidth=5.1;c.beginPath();c.moveTo(-18,14);c.quadraticCurveTo(-13,1,-1,0);c.stroke();
  c.restore();
  glow(c,base,-43,'ffce36',64,71,.43*p);
  glow(c,-1,0,'ff7b21',7,6,.85*l);
}
function smoke(c,age,d,wind){
  c.save();c.globalCompositeOperation='screen';c.lineCap='round';
  for(let i=0;i<15;i++){
    let lane=i/7-1;
    const grad=stops(c.createLinearGradient(0,0,0,-272),0,'#bed1e538',.14,'#dce9fc54',.53,'#b7cfda45',1,'#c7eaff00');
    c.strokeStyle=grad;c.globalAlpha=.38*sat((1.74-age)*1.7)*(1-.5*abs(lane));c.lineWidth=1.5+sin(i*5)*.8;c.beginPath();
    for(let k=max(0,age-.88);k<age;k+=.018){
      const emitted=age-k,z=k*4.4-age*3+lane*.45;
      const x=d*125*(1-exp(-k*8))*exp(-emitted*6)+wind*48*k+lane*(4+18*k)+k*(25*sin(2*z)+15*cos(z*3.4)+8*sin(i+z));
      c.lineTo(x,-k*210+k*13*cos(3*z+lane));
    }
    c.stroke();
  }
  c.restore();
}
function dust(c,v,t,wind,type,low){
  const n=low?29:84;
  c.save();
  for(let i=1;i<=n;i++){
    const q=(i*.75487766)%1,z=(i*.61803399)%1,depth=(i%7)/7;
    const s=depth*.63+.37, vel=type==='snow'?73:type==='rain'?620:-25;
    const x=((q+t*wind*.24*s+10)%1-.5)*v.w+v.w/2+16*sin(t*.71+i*9);
    const y=((z+t*vel*s/(v.h+80)+10000)%1)*(v.h+80)-40;
    if(y>v.h*.85||abs(x-v.x)<100*v.scale&&y>v.h*.43)continue;
    c.globalAlpha=(.22+.19*sin(i*13+t*1.8))*s;
    c.fillStyle=type==='snow'||type==='rain'?'#e9f6ff':'#ffcb75';
    if(type==='rain'||wind){
      c.beginPath();c.moveTo(x,y);c.lineTo(x-(wind?Math.sign(wind)*16:2)*s,y-(type==='rain'?18:2)*s);
      c.strokeStyle=c.fillStyle;c.lineWidth=.8;c.stroke();
    }else{c.beginPath();c.arc(x,y,s*(type==='snow'?2.45:1.65),0,PI*2);c.fill()}
  }
  c.restore();
}
// A ribbon of reflected sky for the echo round. Keep the bright centre clear.
function sky(c,v,t,quiet){
  c.save();c.globalCompositeOperation='screen';
  const w=v.w,h=v.h;
  for(let i=0;i<2;i++){
    const y=h*(i?.25:.19),amplitude=h*.055;
    const grad=c.createLinearGradient(0,h*.07,0,h*.43);
    const tint=i?'#7a8be6':'#3ecab4';
    stops(grad,0,tint+'00',.45,tint+'8a',1,tint+'00');
    c.fillStyle=grad;
    for(let j=0;j<18;j++){
      c.globalAlpha=(j+1)/18*.037;
      const a=j/18;
      c.beginPath();c.moveTo(0,0);
      for(let k=0;k<=44;k++){
        const x=k/44;
        const pulse=.48*sin(6*x+t*.33+i)+.54*cos(9*x+t*.16+i)+.25*sin(14*x-t*.45);
        c.lineTo(x*w,y+amplitude*(a*1.5+pulse+(quiet?0:.04*sin(t+x*77))));
      }
      c.lineTo(w,0);c.closePath();c.fill();
    }
  }
  c.fillStyle='#ffefcd';
  for(let i=1;i<39;i++){
    const x=(i*.618034)%1,y=(i*.723607)%1;
    c.globalAlpha=.4+.26*sin(t*1.7+i*9.1);
    c.beginPath();c.arc(w*x,h*(.03+y*.28),.44+.51*((i*7)%5)/4,0,PI*2);c.fill();
  }
  c.restore();
}

export function painter(el){
  const c=el.getContext('2d',{alpha:true});
  let v,ratio;
  function resize(low){
    const w=el.clientWidth,h=el.clientHeight;
    if(!w||!h)return;
    v=geometry(w,h);
    ratio=min(window.devicePixelRatio||1,Math.sqrt((low?480000:1540000)/(w*h)));
    el.width=Math.round(w*ratio);el.height=Math.round(h*ratio);
    el.parentElement.style.setProperty('--aim',v.mid+'px');
    el.parentElement.style.setProperty('--cx',v.x+'px');
  }
  resize(false);
  return {
    resize,get view(){return v},
    draw(f,now,{quiet,low,wind,weather,guide,sign,slow,trail,waiting}){
      if(!v)return;
      const age=f.step(now,wind,quiet), t=quiet?0:now/1000;
      c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,v.w,v.h);
      if(weather==='aurora'&&!low)sky(c,v,t,quiet);
      if(!quiet)dust(c,v,t,wind,weather,low);
      c.save();c.translate(v.x,v.y);c.scale(v.scale,v.scale);
      flame(c,f,t,age,quiet);
      if(!quiet)for(const p of f.smoke)smoke(c,(now-p.at)*.001,p.dir,wind);
      c.restore();
      if(guide&&f.out===null){
        const span=min(v.w*.29,v.h*.228),u=quiet?.45:(t/(slow?3.8:2.5))%1;
        const start=v.x-span, end=v.x+span;
        const grad=stops(c.createLinearGradient(start,0,end,0),0,'#ffe9ab99',.34,'#ffe9ab66',.47,'#ffe9ab00',.53,'#ffe9ab00',.66,'#ffe9ab66',1,'#ffe9ab99');
        c.save();c.strokeStyle=grad;c.lineWidth=1.5;c.beginPath();
        c.moveTo(start,v.mid);c.lineTo(end,v.mid);
        for(const d of sign?[sign]:[-1,1]){
          const x=v.x+d*span;
          c.moveTo(x-9*d,v.mid-6);c.lineTo(x,v.mid);c.lineTo(x-9*d,v.mid+6);
        }
        c.stroke();
        if(!quiet&&!waiting){
          const x=v.x+(sign||1)*span*(2*sat((u-.18)/.62)-1);
          c.globalAlpha=sat((.91-u)*9)*sat(u*8);c.fillStyle='#ffebc1';c.beginPath();
          c.arc(x,v.mid,3.2,0,2*PI);c.fill();glow(c,x,v.mid,'ffa646',19,19,.83*c.globalAlpha);
        }
        c.restore();
      }
      if(!quiet&&trail.length){
        c.save();c.lineCap='round';c.globalCompositeOperation='lighter';
        for(let i=1;i<trail.length;i++){
          const a=trail[i-1],b=trail[i],life=sat(1-(now-b.at)/245);
          c.lineWidth=1+life*3;c.globalAlpha=life*.65;c.strokeStyle='#ffe9b1';
          c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();
        }
        c.restore();
      }
    }
  };
}
