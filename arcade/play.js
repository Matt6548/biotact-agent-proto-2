import {AirFlow,freshMs} from "../src/air/flow.js";
import {Wick} from "../src/air/wick.js";
import {lightScene} from "../src/air/light.js";
import {mountPilot} from "./pilot-ui.js";

const stage=document.querySelector("main"), progress=document.querySelector("#progress");
const trail=document.querySelector("#trail"), again=document.querySelector("#again");
const scene=lightScene(document.querySelector("#wax"));
const flow=new AirFlow(), wick=new Wick();
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const rounds=[["near",42],["middle",37],["middle",46]];
let won=0, pointer=null, last=-Infinity, keySweep=null, painted=-Infinity;

function cancel(){
  pointer=keySweep=null;
  stage.removeAttribute("data-drag");
  flow.reset();
  last=-Infinity;
}
function count(n){
  won=n;
  progress.setAttribute("aria-valuenow",n);
  Array.from(progress.children).forEach((el,i)=>el.classList.toggle("on",i<n));
}
function start(now){
  cancel();
  stage.style.setProperty("--level",rounds[won][1]+"%");
  stage.removeAttribute("data-out");
  again.hidden=true;
  wick.reset(now);
}
function feed(x,y,t){
  if(performance.now()-t>freshMs){flow.reset();return;}
  if(t-last<16)return;
  last=t;
  const distance=rounds[won][0];
  flow.pointer(x,y,t,distance);
  wick.send(flow.latest,t,distance);
}
function move(e){
  if(pointer!==e.pointerId || wick.outAt!==null)return;
  trail.style.left=e.clientX+"px";
  trail.style.top=e.clientY+"px";
  const span=Math.min(innerWidth,innerHeight*.8);
  feed(.5+(e.clientX-innerWidth/2)/span,.4+(e.clientY-innerHeight*rounds[won][1]/100)/span,e.timeStamp);
}
function idle(){return pointer===null && !keySweep && wick.outAt===null && !wick.pending.length;}
stage.onpointerdown=e=>{
  if(pilot?.capturesKeys()||!idle()||!e.isPrimary||e.button!==0||e.target.closest("button"))return;
  cancel();
  stage.setPointerCapture(e.pointerId);
  stage.setAttribute("data-drag","");
  pointer=e.pointerId;
  pilot?.attempt("pointer",performance.now());
  move(e);
};
stage.onpointermove=e=>{
  const samples=e.getCoalescedEvents?.();
  if(samples?.length)for(const sample of samples)move(sample);
  else move(e);
};
stage.onpointerup=e=>{if(e.pointerId===pointer){move(e);cancel();}};
stage.onlostpointercapture=stage.onpointercancel=e=>{if(e.pointerId===pointer)cancel();};
// Pointer coordinates depend on the viewport. Cancel those samples on resize.
// The keyboard sweep is a normalized virtual path, so a queued resize must
// not cancel it. Blur and visibility changes still cancel both kinds of input.
window.addEventListener("resize",()=>{if(!keySweep)cancel();});
window.addEventListener("blur",cancel);
document.addEventListener("visibilitychange",cancel);
window.addEventListener("keydown",e=>{
  if(pilot?.capturesKeys()||e.repeat||!idle()||!["ArrowLeft","ArrowRight"].includes(e.key))return;
  e.preventDefault();
  cancel();
  const start=performance.now();
  pilot?.attempt("keyboard",start);
  keySweep={start,next:start,dir:e.key==="ArrowLeft"?-1:1};
});
function resetGame(){count(0);start(performance.now());}
const pilot=import.meta.env.MODE==="publisher"?null:mountPilot({resetGame,focusGame:()=>stage.focus({preventScroll:true})});
again.onclick=()=>{
  resetGame();
  pilot?.replay(performance.now());
  stage.focus();
};
// A keyboard press generates a fixed virtual sweep, independent of paint
// cadence. Never replay or synthesize samples from the touch input.
let previous=null, slowFrames=0;
function draw(now){
  requestAnimationFrame(draw);
  if(document.hidden){previous=null;return;}
  if(previous!==null && now-previous>42 && ++slowFrames===3)
    stage.setAttribute("data-lite","");
  previous=now;
  while(keySweep && keySweep.next<=now){
    const u=(keySweep.next-keySweep.start)/400;
    const x=.5+keySweep.dir*.7*(u-.5);
    const distance=rounds[won][0];
    flow.pointer(x,.4,keySweep.next,distance);
    wick.send(flow.latest,keySweep.next,distance);
    keySweep.next+=20;
    if(u>=1)cancel();
  }
  if(now-painted<30)return;
  painted=now;
  const state=wick.draw(now);
  pilot?.observe(state,now);
  const age=state.extinguished?(now-wick.outAt)/1000:0;
  scene.draw(state,reduced.matches?0:now/1000,age);
  if(!state.extinguished)return;
  if(!stage.hasAttribute("data-out")){
    cancel();
    count(won+1);
    pilot?.candle(won,now);
    stage.setAttribute("data-out","");
  }
  if(won<rounds.length && age>=1.65)start(now);
  if(won===rounds.length && age>=.85 && again.hidden){
    again.hidden=false;
    again.focus({preventScroll:true});
  }
}
requestAnimationFrame(draw);
