import {flameBend} from "../air/wick.js";
import {frameAt} from "./cuts.js";
import {HIT} from "./sound.js";
import vigil from "./vigil.webp";
import hall from "./hall.webp";
import stone from "./stone.webp";
import strike from "./strike.webp";
import rain from "./rain.webp";

const {cos,sin,min,max,PI,exp}=Math;
const clamp=x=>min(1,max(0,x));
const W=1280,H=720;
const sheets={hall:[hall,1,1],rain:[rain,2,3],stone:[stone,2,2],strike:[strike,3,3],vigil:[vigil,1,1]};
const anchors={rain:[null,[.85,.5],null,null,[.41,.5],[.35,.5]],stone:[[.5,.46],[.52,.411],[.5,.46],[.5,.579]],strike:[[.5,.47]]};
export async function scene(canvas){
  const images={};
  await Promise.all(Object.entries(sheets).map(async([id,[url]])=>{
    const im=new Image();im.src=url;await im.decode();images[id]=im;
  }));
  const c=canvas.getContext("2d",{alpha:false});
  let seed=762;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const drops=Array.from({length:490},()=>[rand(),rand(),rand(),rand()]);
  const cover=document.createElement("canvas");
  cover.width=W;cover.height=H;
  const brush=cover.getContext("2d");
  let key="";
  function plate(art,cell){
    if(key===art+cell)return;
    key=art+cell;
    const image=images[art],[,nx,ny]=sheets[art],w=image.width/nx,h=image.height/ny;
    const [ax,ay]=anchors[art]?.[cell]??[.5,.5];
    const inset=nx===1?0:4,scale=min((w-inset*2)/W,(h-inset*2)/H);
    const sx=w*(cell%nx)+inset+(w-2*inset-W*scale)*ax;
    const sy=h*Math.floor(cell/nx)+inset+(h-2*inset-H*scale)*ay;
    brush.imageSmoothingQuality="high";
    brush.drawImage(image,sx,sy,W*scale,H*scale,0,0,W,H);
  }
  function glow(x,y,r,rgb,alpha){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'rgba('+rgb+','+clamp(alpha)+')');
    g.addColorStop(.32,'rgba('+rgb+','+clamp(.48*alpha)+')');
    g.addColorStop(1,'rgba('+rgb+',0)');
    c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
  }
  function weather(t,density,still){
    if(still)return;
    c.save();c.strokeStyle="#c7e4ff";
    const sweep=clamp((t-HIT+.1)*6)*clamp((HIT+.56-t)*2.5);
    for(let i=0;i<density;i++){
      const [a,b,s,h]=drops[i];
      const y=(b*846+t*(560+s*875))%846-66;
      const near=Math.max(0,1-Math.abs(y-352)/160);
      const x=((a*1700-170-t*(100+s*155)+sweep*near*150+10000)%1700)-210;
      c.globalAlpha=.052+.29*h*h;c.lineWidth=.54+s*s*1.3;
      c.beginPath();c.moveTo(x,y);c.lineTo(x-3-s*5+near*sweep*38,y+14+s*35);c.stroke();
    }
    c.restore();
  }
  function splash(t,px,py,energy,count){
    if(t<0 || t>1.12)return;
    c.save();c.fillStyle="#ffeace";c.strokeStyle="#cadee8";
    for(const [a,b,s,h] of drops.slice(0,count)){
      const dt=t-b*.095;
      if(dt<0)continue;
      const x=px+(a-.5)*energy*dt*1.9,y=py+energy*dt*(1.38*dt-s);
      if(y>py)continue;
      c.globalAlpha=(1-dt)*h;c.beginPath();c.arc(x,y,1+1.45*b,0,PI*2);c.fill();
    }
    for(let i=0;i<3;i++){
      const v=clamp(t-i*.14);
      c.globalAlpha=(1-v)*.58;c.beginPath();
      c.ellipse(px,py,energy*v,energy*v*.117,0,0,PI*2);c.stroke();
    }
    c.restore();
  }
  function smoke(t,x,y,dir,k) {
    c.save();
    for(let j=0;j<7;j++){
      c.beginPath();c.moveTo(x,y);
      for(let u=0;u<=1;u+=.025){
        const z=240*u*min(t*1.25,1);
        const shift=z*(dir*.78*exp(-t*1.22)+.185*sin(z*.038-3*t+j*.12)+.1*cos(z*.07-t*4)+.023*j);
        c.lineTo(x+shift,y-z);
      }
      c.strokeStyle="#e5f0fe";c.lineWidth=1.8+j*1.1;
      c.globalAlpha=.069*k;c.stroke();
    }
    c.restore();
  }
  function flame(t,state,age){
    const x=994,y=361;
    const tremor=sin(t*7)+.42*sin(t*17.1)+.32*sin(t*29.6);
    const bend=flameBend(state,age),lit=state.ignition*clamp(1-age/.18);
    const strength=lit*(.95+.05*tremor)*(.68+.32*state.heat);
    c.save();c.globalCompositeOperation="lighter";
    glow(x,y,16,"255,77,5",state.heat);
    if(lit>0){
      const left=(bend*122+5*tremor)*Math.sqrt(lit);
      const height=lit*(129+5*tremor)*(1-.43*Math.abs(bend));
      glow(x+left*.36,y-height*.39,192,"236,87,7",.52*strength);
      glow(x,y+31,85,"246,98,9",.55*strength);
      glow(869,464,68,"255,131,29",.29*strength);
      glow(330,193,345,"255,101,15",.11*strength);
      for(const [size,alpha,col] of [[1,.85,"#ff7107"],[.83,.95,"#ffb632"],[.57,.95,"#fff5bd"]]){
        const w=21*size*Math.sqrt(lit),dy=height*size,dx=left*size;
        c.fillStyle=col;c.globalAlpha=lit*alpha;
        c.beginPath();c.moveTo(x,y+3);
        c.bezierCurveTo(x-w*1.8,y-dy*.08,x-w*.5+dx*.34,y-dy*.57,x+dx,y-dy);
        c.bezierCurveTo(x+w+dx*.2,y-dy*.46,x+w*1.6,y-dy*.08,x,y+3);
        c.fill();
      }
    }
    c.restore();
    if(age>.07)smoke(age,x,y,state.tilt,clamp(age*5)*exp(-age*.58)*clamp((3-age)*3));
  }
  return (time,lang,still=false,live=null)=>{
    const f=frameAt(time,lang);
    const {t,art,cell}=live?{t:time,art:"vigil",cell:0}:f;
    plate(art,cell);
    c.drawImage(cover,0,0);
    weather(live?t+30:t,art==="stone"?60:art==="rain"?210:360,still);
    if(art==="vigil")flame(t,live?.state??{tilt:0,heat:1,ignition:1},live?.age??0);
    if(!live){
      if(art==="hall")glow(518,402,59,"255,147,62",.25+.06*sin(t*12));
      if(art==="rain" && cell===1)glow(1034,202,144,"255,151,47",.21+.07*sin(t*15));
      if(art==="stone" && cell===0){
        splash(t-6.38,505,657,477,62);
        glow(583,417,66,"255,162,42",.21+.1*sin(t*12));
      }
      if(art==="stone" && cell===1)glow(871,294,74,"255,138,15",.11+.09*sin(t*11));
      if(art==="rain" && cell===2)splash(t-13.14,782,561,980,132);
      if(art==="rain" && cell===4){
        const dt=t-HIT-.11;
        for(const [a,b,v,s] of drops.slice(0,103)){
          const x=936+dt*(600+1380*a),y=307+dt*((b-.76)*843+260*dt);
          c.strokeStyle="rgba(255,179,77,"+v*(1-dt*2.2)+")";
          c.lineWidth=1+1.8*s;c.beginPath();c.moveTo(x,y);c.lineTo(x+28*s,y-6);c.stroke();
        }
        glow(932,302,310,"255,148,36",.35*clamp(1-dt*3.5));
      }
      if(art==="stone" && cell===3){
        glow(674,287,36,"255,69,10",.6*exp(16.86-t));
        smoke(t-16.86,675,287,1,.43);
      }
      const fade=max(clamp((.46-t)/.46),clamp((t-20.95)/1.37)*.91);
      c.fillStyle="rgba(5,9,13,"+fade+")";c.fillRect(0,0,W,H);
    }
    return f;
  };
}
