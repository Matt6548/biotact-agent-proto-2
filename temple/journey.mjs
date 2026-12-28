import {day} from './record.mjs';
export const skies=['rain','wind','snow','night'];
const patterns=[[0,1,2],[2,0,1],[1,2,1],[0,2,1],[2,1,0],[1,0,2],[2,1,2],[1,2,0]];
export function daily(d=day()){
 const k=Math.trunc(d);
 return {day:k,steps:[...patterns[k%patterns.length]],sky:skies[Math.floor(k*5/3)%4]};
}
export function journey(stats){
 const tasks=[stats.rounds>0,stats.school===1,stats.clean===1,stats.dailyCount>=1,stats.dailyCount>=3];
 const level=tasks.includes(false)?tasks.indexOf(false):tasks.length;
 return {level,tasks};
}
export function credit(s,played){
 if(played<=s.lastDaily)return false;
 s.lastDaily=played;s.dailyCount++;return true;
}
export function challenge(tries,ms){
 if(!Number.isInteger(tries)||tries<3||tries>999||!Number.isInteger(ms)||ms<1700||ms>3599999)return '';
 return 'D63.'+tries+'.'+ms;
}
export function decodeDuel(s){
 if(typeof s!=='string'||!/^D63\.\d{1,3}\.\d{4,7}$/.test(s))return null;
 const [,a,b]=s.split('.');
 return challenge(+a,+b)===s?{tries:+a,ms:+b}:null;
}
export function climate(canvas){
 const ctx=canvas.getContext('2d');
 let old='rain',last=0;
 return function paint(sky,frame,now,quiet,low){
  const t=now/1000;
  const wind=sky==='wind'?(.21+.15*Math.sin(t*1.7)+.1*Math.sin(t*4.2)):
    sky==='snow'?-.1:sky==='night'?.035:0;
  const m=sky==='wind'?Math.sin(t*2)+.5*Math.sin(4*t):0;
  if(!quiet&&!frame.extinguished){
    frame.tilt=Math.min(.98,Math.max(-.98,frame.tilt+wind*(1-Math.abs(frame.tilt))));
    frame.ignition*=1+.04*m;
  }
  if(sky===old&&now-last<(low?100:38))return;
  last=now;old=sky;
  const w=Math.round(canvas.clientWidth*.88),h=Math.round(canvas.clientHeight*.88);
  if(!w||!h)return;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  ctx.clearRect(0,0,w,h);if(sky==='rain')return;
  const tt=quiet?0:t;
  const count=sky==='night'?45:sky==='wind'?32:104;
  for(let i=1;i<=(low?count*.56:count);i++){
    const p=i*.6180339%1,q=i*.7548776%1,k=.3+.68*(i%9)/9;
    let x=w*p,y=h*q;
    ctx.globalAlpha=k*.88;
    if(sky==='snow'){
      y=((q+tt*.14*k)%1)*(h+22)-10;
      x+=Math.sin(tt+.21*i)*20;
      ctx.fillStyle='#def6ff';ctx.beginPath();ctx.arc(x,y,k*2.2,0,Math.PI*2);ctx.fill();
    }else if(sky==='wind'){
      x=((p+tt*.58*k)%1)*(w+160)-80;
      y+=Math.sin(tt*3+i)*17;
      ctx.strokeStyle=i%4?'#f9dc873f':'#f8ab51a6';ctx.lineWidth=k*2;
      ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+24,y-5,x+34*k,y+Math.sin(tt+i)*11);ctx.stroke();
    }else{
      y=h*(1-((q+tt*.042*k)%1));x+=Math.sin(tt+i*11)*16;
      ctx.fillStyle='#ffd69b';ctx.globalAlpha=.14+.36*(1+Math.sin(tt*1.3+i));
      ctx.beginPath();ctx.arc(x,y,k*1.7,0,Math.PI*2);ctx.fill();
    }
  }
  ctx.globalAlpha=1;
 };
}
