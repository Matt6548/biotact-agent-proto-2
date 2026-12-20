import {cubicBezier} from "animejs/easings";
import "./story.css";
import {originalLanguage} from "../original-language.js";
import {createCourtyard} from "./courtyard.js";
import {createLegend} from "./legend.js";
import {lightScene} from "./light.js";
import {lesson} from "./lesson.js";
import {soundtrack} from "./score.js";

const lang=originalLanguage();
const tr=(ru,uz,en)=>({ru,uz,en})[lang];
const $=id=>document.getElementById(id);
const title=tr("Свеча","Sham","Candle");
const sweep=cubicBezier(.34,.02,.25,1);
const cue=(t,start,span)=>sweep(Math.min(1,Math.max(0,(t-start)/span)));
const captions=[
  [0,tr("Притча о ветре","Shamol haqida rivoyat","A tale of the wind")],
  [1.7,tr("«Как увидеть ветер?» — спросили ученики.","«Shamolni qanday ko‘rsa bo‘ladi?» deb so‘rashdi shogirdlar.","“How can we see the wind?” asked the students.")],
  [4.25,tr("Мастер повёл ладонью. Пламя склонилось.","Ustoz kaftini siljitdi. Alanga egildi.","The master moved one hand. The flame bowed.")],
  [6.65,tr("Ученики замерли в тишине.","Shogirdlar jim qotishdi.","The students held still.")],
  [8.9,tr("Короткий удар. След ветра виден в дыму.","Qisqa zarba. Tutunda shamol izi ko‘rindi.","A short punch. The smoke traced the wind.")],
  [12.15,tr("Теперь твоя очередь.","Endi navbat sizda.","Your turn.")]
];
const replayStart=8.95,replayEnd=10.34;
const replayCues=[
  [replayStart,tr("Перенос веса","Vazn ko‘chishi","Weight shift")],
  [9.235,tr("Разворот плеча","Yelka burilishi","Shoulder turn")],
  [9.365,tr("Вынос кулака","Musht oldinga","Fist extends")],
  [9.59,tr("Возврат в стойку","Boshlang‘ich holatga qaytish","Return to guard")]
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

const {frames}=lesson();
let seconds=0,review=false,playing=false,origin=0,lastDraw=-Infinity,frameId;
let context,clip,voice,audible=false;
let court=null,flat=false,slowFrames=0;
function fallback(){
  court?.dispose();
  court=null;
  $("view").hidden=true;
  paint();
}
if(import.meta.env.MODE!=="portable") {
  try { court=createCourtyard(fallback); } catch { court=null; }
}
$("view").hidden=!court;
$("viewLabel").textContent=tr("Ракурс","Rakurs","View");
$("yaw").oninput=()=>paint();
$("dimension").onclick=()=>{
  flat=!flat;
  $("dimension").textContent=flat?"3D":"2D";
  $("orbit").hidden=flat;
  paint();
};
function paint() {
  const [state,age]=frames[Math.round(seconds*100)];
  const strength=state.ignition*state.heat*Math.max(0,1-age/.18);
  const stage=flat?null:court;
  const prop=landscape(seconds,reduced.matches && !playing && seconds===0,
    strength,stage,$("yaw").valueAsNumber,reduced.matches);
  $("film").dataset.shot=prop.shot;
  $("prop").hidden=prop.shot==="guard";
  $("film").dataset.stage=stage?"3d":"painting";
  Object.assign($("prop").style,{left:prop.left+"%",top:prop.top+"%",height:prop.size+"%"});
  // A common camera transform keeps the wick and the painted ground in register.
  const push=(stage||reduced.matches)?0:(.048*cue(seconds,0,5.7)+.032*cue(seconds,8,1.9))*(1-cue(seconds,10.3,3.7));
  const room=Math.min(1,Math.max(0,(canvas.width/canvas.height-.9)*1.5));
  $("scenery").style.transform="scale("+(1+push*room)+")";
  light.draw(state,seconds,age);
  const [start,words]=(review ? replayCues : captions).findLast(([t])=>t<=seconds);
  if($("caption").textContent!==words) $("caption").textContent=words;
  $("caption").style.opacity=String(review || reduced.matches || !start ? 1 : cue(seconds,start,.3));
  $("seek").value=seconds.toFixed(2);
  $("seek").style.setProperty("--played",seconds/15*100+"%");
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
  voice.playbackRate.value=review ? .25 : 1;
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
    origin=performance.now()-seconds*(review ? 4000 : 1000);
    lastDraw=-Infinity;
    slowFrames=0;
    frameId=requestAnimationFrame(tick);
  }
  $("review").setAttribute("aria-pressed",String(review));
  $("review").textContent=review ? tr("Скорость 1×","Tezlik 1×","Speed 1×") :
    tr("Удар ¼×","Zarba ¼×","Punch ¼×");
  $("review").title=review ? tr("Вернуть обычную скорость","Oddiy tezlik","Normal speed") :
    tr("Разобрать удар в замедленном повторе","Zarbani sekin ko‘rish","Review the punch at quarter speed");
  $("play").textContent=on?tr("Пауза","Pauza","Pause"):
    seconds>=15?tr("Повторить","Takrorlash","Replay"):tr("Смотреть","Ko‘rish","Watch");
  syncAudio();
}
function tick(now) {
  if (!playing) return;
  const end=review ? replayEnd : 15;
  seconds=Math.min(end,Math.max(review ? replayStart : 0,(now-origin)/(review ? 4000 : 1000)));
  if (now-lastDraw>=30 || seconds===end) {
    // Only scale the character layer on sustained slow presentation.
    // The timeline, wick, subtitles and the camera game use separate clocks.
    if(!flat && court && Number.isFinite(lastDraw)) {
      slowFrames=now-lastDraw>=70 ? slowFrames+1 : 0;
      if(slowFrames===5)court.reduceResolution();
    }
    paint();
    lastDraw=now;
  }
  if(seconds>=end) {
    review=false;
    play(false);
    paint();
  }
  else frameId=requestAnimationFrame(tick);
}
$("play").onclick=()=>play(!playing);
$("seek").setAttribute("aria-label",tr("Время, секунды","Vaqt, soniya","Time in seconds"));
$("seek").oninput=()=>{
  seconds=$("seek").valueAsNumber;
  review=false;
  play(false);
  paint();
};
$("review").onclick=()=>{
  review=!review;
  if(review)seconds=replayStart;
  paint();
  play(review || playing);
};
document.addEventListener("visibilitychange",()=>{if(document.hidden) play(false);});
window.addEventListener("pagehide",e=>{play(false);if(!e.persisted)court?.dispose();});
reduced.addEventListener("change",()=>{if(reduced.matches) play(false);});
new ResizeObserver(resize).observe($("film"));
resize();
play(!reduced.matches && !document.hidden);
if(import.meta.env.MODE==="capture") {
  play(false);
  window.seekFilm=t=>{seconds=Math.min(15,Math.max(0,t));paint();};
}
