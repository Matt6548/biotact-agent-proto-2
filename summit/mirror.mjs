// Recreate the game's gust in isolation, with no pixels, joint samples or
// recorded trajectory. Both candles see the same crosswind.
import {sweep} from '../temple/motion.mjs';
import {direction,soft,blow} from './engine.mjs';
import {Plume} from './fire.mjs';

export function comparison(m){
  const code=m.code==='free'?(m.out?'bend':'out'):m.code;
  const sign=direction(code)||m.sign||1;
  const guide=blow(sweep(sign*.30,0,soft(code)?850:138,.425),m.wind);
  const input=m.sign?{sign:m.sign,power:m.power,out:m.out,delay:m.delay}:null;
  return {code,guide,input,wind:m.wind,exercise:{code,wind:m.wind,wait:m.wait,result:m.result}};
}

export const impact=320, duration=1400;
// Seek from a settled wick. Integrating on a fixed time grid keeps backward
// scrubbing identical to forward playback on high and low refresh displays.
export function still(g,wind,ms,quiet=false){
  const f=new Plume();
  for(let t=0;t<=ms;t+=10){
    if(t===impact&&g)f.push(g,t);
    f.step(t,wind,quiet);
  }
  return f;
}
export function breeze(a,b,v){
  if(!a||!b||!v||b.at<=a.at||b.at-a.at>95)return 0;
  const span=Math.min(v.w,v.h);
  const dx=(b.x-a.x)/span;
  const near=Math.hypot((b.x-v.x)/span,(b.y-v.mid)/span);
  if(near>.31||Math.abs(dx)>.40)return 0;
  return Math.max(-.44,Math.min(.44,dx*158/Math.max(8,b.at-a.at)))*(1-near/.31);
}
