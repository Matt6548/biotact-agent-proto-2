import coat from "./coat.webp";
import cliff from "./cliff.webp";
import head from "./mask.webp";
import arms from "./arms.webp";
import silk from "./silk.webp";
import lamp from "./lamp.webp";
import {pose,simulation,wick} from "./rig.js";
import {rise} from "../air/technique.js";
import {flameBend} from "../air/wick.js";

const {PI,sin,cos,abs,exp,atan2,hypot,min,max,sqrt}=Math;
const scale=345;
const project=v=>({x:493+scale*v.x,y:625-scale*v.y+v.z*51});
const rng=i=>(sin(i*123.45+1)*13579%1+1)%1;
const turn=(a,b)=>atan2(b.y-a.y,b.x-a.x);
const span=(a,b)=>hypot(b.y-a.y,b.x-a.x);
const clamp=x=>min(1,max(0,x));
function tint(ctx,x,y,r,rgb,alpha){
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,"rgba("+rgb+","+alpha+")");
  g.addColorStop(1,"rgba("+rgb+",0)");
  ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
}
function surface(w,h){
  const b=document.createElement("canvas");b.width=w;b.height=h;
  return b;
}
export async function stage(canvas){
  const ctx=canvas.getContext("2d",{alpha:false});
  const [sky,face,skin,cloth,stand,vest]=await Promise.all([cliff,head,arms,silk,lamp,coat].map(async url=>{
    const img=new Image();img.src=url;await img.decode();return img;
  }));
  const timeline=simulation();
  const anchor=project(wick);
  // Cache unlit surfaces of the far side. Never use a canvas filter per frame.
  function shaded(img){
    const b=surface(img.width,img.height),c=b.getContext("2d");
    c.drawImage(img,0,0);c.globalCompositeOperation="source-atop";
    c.fillStyle="#04102670";c.fillRect(0,0,b.width,b.height);return b;
  }
  const night=shaded(skin),dark=shaded(cloth);
  const shade=surface(1280,720),sc=shade.getContext("2d");
  const g=sc.createRadialGradient(638,350,180,638,350,774);
  g.addColorStop(0,"#04081700");g.addColorStop(1,"#010515ab");
  sc.fillStyle=g;sc.fillRect(0,0,1280,720);
  const grain=surface(256,256),gc=grain.getContext("2d");
  const film=gc.createImageData(256,256);
  for(let i=0;i<film.data.length;i+=4){
    film.data[i]=film.data[i+1]=film.data[i+2]=rng(i)*255;
    film.data[i+3]=15;
  }
  gc.putImageData(film,0,0);
  const texture=ctx.createPattern(grain,"repeat");
  function oval(x,y,rx,ry,fill){
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,2*PI);
    ctx.fillStyle=fill;ctx.fill();
  }
  // The two pivots are solved in space before projecting each rigid section.
  function arm(chain,far){
    const a=project(chain.base),e=project(chain.joint),b=project(chain.end);
    const sheet=far?night:skin;
    const l=span(a,e),r=span(e,b);
    ctx.save();ctx.translate(a.x,a.y);ctx.rotate(turn(a,e));
    ctx.drawImage(sheet,0,503,1210,505,-.245*l,-33,l*1.48,70);
    ctx.restore();
    ctx.save();ctx.translate(e.x,e.y);ctx.rotate(turn(e,b));
    ctx.drawImage(sheet,0,72,1520,377,-.123*r,-19.5,1.274*r,41.2);
    ctx.restore();
  }
  function leg(chain,far,pitch){
    const sheet=far?dark:cloth;
    const a=project(chain.base),k=project(chain.joint),f=project(chain.end);
    const upper=span(a,k),lower=span(k,f);
    ctx.save();ctx.translate(f.x,f.y);ctx.rotate(pitch);
    ctx.drawImage(sheet,905,615,625,380,-27,-24.5,95,56.8);
    ctx.restore();
    ctx.save();ctx.translate(k.x,k.y);ctx.rotate(turn(k,f)-PI/2);
    ctx.beginPath();ctx.roundRect(-36,-26,74,lower+41,27);ctx.clip();
    ctx.drawImage(sheet,601,335,307,689,-33,-26,70,lower+30);
    ctx.restore();
    ctx.save();ctx.translate(a.x,a.y);ctx.rotate(turn(a,k)-PI/2);
    // Round the cuff where the trouser fold covers the knee.
    ctx.beginPath();ctx.moveTo(-57,-29);ctx.lineTo(55,-29);
    ctx.lineTo(36,upper);ctx.quadraticCurveTo(3,upper+39,-38,upper+4);ctx.closePath();
    ctx.clip();ctx.drawImage(sheet,584,0,382,704,-55,-29,108,upper+57);
    ctx.restore();
  }
  function body(p,t){
    const h=project(p.pelvis),s=project(p.chest),n=project(p.head);
    leg(p.front,true,0);
    leg(p.back,false,p.pitch);
    arm(p.guard,true);
    // Neck behind the collar. Keep gaze level as the shoulders pivot.
    ctx.save();ctx.translate(s.x,s.y);ctx.rotate(p.lean);
    const neck=ctx.createLinearGradient(-15,0,35,0);
    neck.addColorStop(0,"#332935");neck.addColorStop(.82,"#81544a");neck.addColorStop(1,"#f6b672");
    ctx.fillStyle=neck;ctx.beginPath();ctx.moveTo(-22,3);ctx.lineTo(6,-67);
    ctx.lineTo(44,-64);ctx.lineTo(35,2);ctx.fill();ctx.restore();
    ctx.save();ctx.translate(h.x,h.y);ctx.rotate(p.lean);
    const breadth=151+18*abs(sin(p.yaw));
    ctx.drawImage(vest,-breadth*.715,-224,breadth*1.43,302);
    ctx.restore();
    ctx.save();ctx.translate(n.x,n.y);
    ctx.rotate(.128+.044*p.load-.052*p.hand+.016*sin(t*2));
    ctx.drawImage(face,-43,-46,91,92);
    ctx.restore();
    arm(p.punch,false);
  }
  function fire(t,{state,age}){
    const {x,y}=anchor;
    ctx.drawImage(stand,294,0,440,1536,x-62,y-5,124,436);
    const lean=flameBend(state,age),lit=state.ignition*(1-rise(age,.004,.155));
    const wave=sin(7*t)+.48*sin(17.4*t)+.26*cos(33*t);
    const power=(.93+wave*.045)*lit;
    const dx=(52*lean+2.7*wave)*sqrt(lit),dy=lit*(48+wave*2.8)*(1-.53*abs(lean));
    ctx.save();ctx.globalCompositeOperation="lighter";
    tint(ctx,x,y,8,"255,60,2",.9*state.heat);
    if(lit>.001){
      tint(ctx,x,y+11,53,"238,73,7",power*.75);
      tint(ctx,x+.4*dx,y-.37*dy,106,"251,86,8",.43*power);
      tint(ctx,x+.3*dx,y-.41*dy,26,"255,130,15",.8*power);
      tint(ctx,x-115,y-6,178,"255,117,19",.12*power);
      for(const [k,col] of [[1,"#fc5502"],[.85,"#ffac0c"],[.57,"#fff1b8"]]){
        const w=(8+1.2*wave)*k*sqrt(lit),u=k*dx,v=k*dy;
        ctx.globalAlpha=lit;
        ctx.beginPath();ctx.moveTo(x,y+2);
        ctx.bezierCurveTo(x-1.65*w,y-.14*v,x-.58*w+.42*u,y-.5*v,x+u,y-v);
        ctx.bezierCurveTo(x+.88*w+.4*u,y-.48*v,x+1.64*w,y-.12*v,x,y+2);
        ctx.fillStyle=col;ctx.fill();
      }
      ctx.globalAlpha=power*.58;oval(x,y+1,3.9,2.9,"#5199ff");
    }
    ctx.restore();
    if(age>.058) {
      ctx.save();
      for(let j=0;j<12;j++){
        ctx.beginPath();ctx.moveTo(x,y);
        for(let i=1;i<=55;i++){
          const z=i*3.4*min(1,age*1.5);
          const side=z*(.8*exp(-age*1.94)+.15*sin(z*.061-4*age+j*.12)+.085*cos(.14*z-3*age)+.012*j);
          ctx.lineTo(x+side,y-z);
        }
        ctx.strokeStyle=j%2?"#fbfcff":"#b6cff3";ctx.lineWidth=.6+.38*j;
        ctx.globalAlpha=.075*rise(age,.058,.27)*(1-rise(age,1.15,2.95));
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  function dust(t,front){
    for(let i=front?1:0;i<104;i+=2){
      const x=(rng(i+2)*1390+t*(13+24*rng(i+3)))%1390-45;
      const y=(rng(i+4)*800+800-t*10+17*sin(i+t))%800-48;
      const light=.4+.32*sin(3*i+t*2);
      ctx.globalAlpha=light;
      oval(x,y,(front?1.6:1)*rng(i),front?1.22:.7,i%3?"#ffd288":"#adf1ff");
    }
    ctx.globalAlpha=1;
  }
  return function render(t,view="film",override){
    const p=pose(t),flame=override||timeline.at(t);
    const first=view==="film"?1-rise(t,.48,2.32):0;
    const last=view==="film"?rise(t,7.13,8.98)*(1-rise(t,9.64,10.98)):0;
    const close=view==="close"?1:0;
    const zoom=1+first*3.7+last*2.6+close*.72;
    const x=640-first*61+last*222+close*99;
    const y=360-first*259-last*151-close*116;
    const c=ctx;c.save();c.scale(canvas.width/1280,canvas.height/720);
    c.fillStyle="#0c1830";c.fillRect(0,0,1280,720);
    c.save();c.translate(640,360);c.scale(zoom,zoom);c.translate(-x,-y);
    c.drawImage(sky,0,0,1280,720);
    c.fillStyle="#03133337";c.fillRect(0,0,1280,720);
    dust(t,false);
    for(const [cx,cy,r] of [[493,626,259],[anchor.x,630,76],[633,616,79],[376,635,68]]){
      c.save();c.translate(cx,cy);c.scale(1,.11);tint(c,0,0,r,"0,3,11",.97);c.restore();
    }
    // Delayed cloth behind the belt, pulled by hip acceleration and wind.
    const hip=project(p.pelvis);
    for(let j=0;j<2;j++){
      const length=137-j*37;
      const tail=[];
      for(let i=0;i<=14;i++){
        const u=i/14,d=u*(.3+.1*j),lag=pose(t-d).pelvis;
        const swing=sin(5*t-4*u+j)*u,slip=(lag.x-p.pelvis.x)*scale;
        tail.push([hip.x-32-length*u+.5*slip+7*swing,
          hip.y-37+u*(73+j*17)+14*swing+slip*.48,10-4*u]);
      }
      for(const [w,colour] of [[1,"#370911"],[.83,"#982231"],[.29,"#ca5841"]]){
        c.beginPath();
        for(const [a,b,r] of tail)c.lineTo(a,b-r*w);
        for(let i=14;i>=0;i--){const [a,b,r]=tail[i];c.lineTo(a,b+r*w*.57);}
        c.fillStyle=colour;c.fill();
      }
    }
    body(p,t);
    fire(t,flame);
    // Mirror only the clipped lower body. Reading back the main canvas for
    // every ripple forced repeated synchronisation in software Chromium.
    if(zoom<1.27){
      c.save();
      c.beginPath();c.rect(257,631,760,89);c.clip();
      c.translate(0,1256);c.scale(1,-1);
      c.globalAlpha=.19*(1-rise(zoom,1,1.27));
      leg(p.front,true,0);leg(p.back,false,p.pitch);
      c.drawImage(stand,294,0,440,1536,anchor.x-62,anchor.y-5,124,436);
      c.restore();
    }
    dust(t,true);
    c.restore();
    c.drawImage(shade,0,0);c.fillStyle=texture;c.fillRect(0,0,1280,720);
    c.restore();
    return flame;
  };
}
