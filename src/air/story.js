import "./story.css";
import {originalLanguage} from "../original-language.js";
import {createLegend} from "./legend.js";
import {lightScene} from "./light.js";
import {AirFlow,demoFrame} from "./flow.js";
import {Wick} from "./wick.js";
import {soundtrack} from "./score.js";

const lang=originalLanguage();
const tr=(ru,uz,en)=>({ru,uz,en})[lang];
const $=id=>document.getElementById(id);
const title=tr("Свеча","Sham","Candle");
const captions=[
  [0,tr("Притча о мастере и свече","Ustoz va sham haqida rivoyat","A tale of the master and the candle")],
  [3,tr("Первым взмахом мастер склонил пламя.","Ustoz qo‘lini silkitdi. Alanga egildi.","With one sweep, the master bent the flame.")],
  [6.35,tr("Он дождался тишины.","U sukunatni kutdi.","He waited for stillness.")],
  [8.65,tr("Ещё одно движение. И только дым.","Yana bir harakat. Faqat tutun qoldi.","One more movement. Only smoke remained.")],
  [11.85,tr("Теперь твоя очередь. Управляй огнём движением руки.","Endi navbat sizda. Alangani qo‘l harakati bilan boshqaring.","Your turn. Move your hand to guide the flame.")]
];
document.documentElement.lang=lang;
document.title=title+" · "+captions[0][1];
$("brand").textContent=title;
$("join").textContent=tr("К игре","O‘yinga","Play");
$("join").href="/air/?lang="+lang;
$("language").value=lang;
$("language").onchange=()=>location.replace("?lang="+$("language").value);
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const canvas=document.querySelector("canvas");
const landscape=createLegend(canvas), light=lightScene($("prop"));

// The two waves use the same observations and response as the playable demo.
// Precompute the timeline so pauses and missed render ticks cannot change it.
function choreography() {
  const wick=new Wick(),states=[];
  const queue=[];
  for (const [start,steps] of [[5030,10],[9420,4]]) {
    const flow=new AirFlow();
    for(let i=0;i<=steps;i++){
      const t=start+100*i;
      flow.sample(demoFrame(i,steps,t),t,16/9,"middle");
      if(flow.latest) queue.push(flow.latest);
      if(flow.latest?.out) break;
    }
  }
  for (let ms=0;ms<=15000;ms+=10) {
    while (queue.length && queue[0].at<=ms) {
      const gust=queue.shift();
      wick.send(gust,gust.at,"middle");
    }
    if(wick.outAt!==null && ms-wick.outAt>=3000) wick.reset(ms);
    const state=wick.draw(ms);
    states.push([state,wick.outAt===null ? 0 : (ms-wick.outAt)/1000]);
  }
  return states;
}
const frames=choreography();
let seconds=0,playing=false,origin=0,lastDraw=-Infinity,frameId;
let context,clip,voice,audible=false;
function paint() {
  landscape(seconds,reduced.matches && !playing && seconds===0);
  const [state,age]=frames[Math.round(seconds*100)];
  light.draw(state,seconds,age);
  const [start,words]=captions.findLast(([t])=>t<=seconds);
  if($("caption").textContent!==words) $("caption").textContent=words;
  $("caption").style.opacity=String(reduced.matches || !start ? 1 : Math.min(1,(seconds-start)*5));
  $("time").style.transform="scaleX("+seconds/15+")";
}
function resize(){
  const dpr=Math.min(2,devicePixelRatio,1920/canvas.clientWidth,1440/canvas.clientHeight);
  canvas.width=Math.max(1,Math.round(canvas.clientWidth*dpr));
  canvas.height=Math.max(1,Math.round(canvas.clientHeight*dpr));
  paint();
}
function syncAudio(){
  voice?.stop();
  voice=null;
  $("sound").setAttribute("aria-pressed",String(audible));
  $("sound").textContent=audible?tr("Без звука","Ovozni o‘chirish","Mute"):tr("Со звуком","Ovoz bilan","Sound on");
  if (!audible || !playing) return;
  voice=context.createBufferSource();
  voice.buffer=clip;
  voice.connect(context.destination);
  voice.start(0,seconds);
}
$("sound").onclick=async()=>{
  try {
    if(!clip){
      context=new AudioContext();
      const data=soundtrack();
      clip=context.createBuffer(1,data.length,24000);
      clip.copyToChannel(data,0);
    }
    await context.resume();
    audible=!audible;
    syncAudio();
  } catch {
    audible=false;
    $("sound").disabled=true;
    $("sound").textContent=tr("Звук недоступен","Ovoz mavjud emas","Audio unavailable");
  }
};
function play(on) {
  cancelAnimationFrame(frameId);
  playing=on;
  if(on){
    if(seconds>=15) seconds=0;
    origin=performance.now()-seconds*1000;
    lastDraw=-Infinity;
    frameId=requestAnimationFrame(tick);
  }
  $("play").textContent=on?tr("Пауза","Pauza","Pause"):
    seconds>=15?tr("Повторить","Takrorlash","Replay"):tr("Смотреть","Ko‘rish","Watch");
  syncAudio();
}
function tick(now) {
  if (!playing) return;
  seconds=Math.min(15,Math.max(0,(now-origin)/1000));
  if (now-lastDraw>=30 || seconds===15) {
    paint();
    lastDraw=now;
  }
  if(seconds>=15) play(false);
  else frameId=requestAnimationFrame(tick);
}
$("play").onclick=()=>play(!playing);
document.addEventListener("visibilitychange",()=>{if(document.hidden) play(false);});
window.addEventListener("pagehide",()=>play(false));
reduced.addEventListener("change",()=>{if(reduced.matches) play(false);});
new ResizeObserver(resize).observe($("film"));
resize();
play(!reduced.matches && !document.hidden);
