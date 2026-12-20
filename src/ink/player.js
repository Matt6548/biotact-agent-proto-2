import "./film.css";
import {originalLanguage} from "../original-language.js";
import {ScreenSweep} from "./sweep.js";
import {Wick} from "../air/wick.js";
import {scene} from "./paint.js";
import {title,frameAt} from "./cuts.js";
import {rainScore,RATE,LENGTH} from "./sound.js";

const $=id=>document.getElementById(id);
const canvas=document.querySelector("canvas"), heading=document.querySelector("h1");
const initial=originalLanguage();
let lang=["ru","uz","en"].indexOf(initial);
const tr=(...a)=>a[lang];
const reduce=matchMedia("(prefers-reduced-motion: reduce)");
const flow=new ScreenSweep(), wick=new Wick();
let review=false,poster=false;
const capture=import.meta.env.MODE==="capture";
let elapsed=0,origin=0,drawing,last=-Infinity,playing=false,live=false,ptr=null;
let context,track,source,sound=false,paint;
function labels(){
  const locale=$("lang").value;
  document.documentElement.lang=locale;
  $("mark").textContent=heading.textContent=title[lang];
  document.title=title[lang]+" · "+tr("Один день","Bir kun","One day");
  $("older").href="/legend/?lang="+locale;
  $("join").href=import.meta.env.MODE==="portable"?"?play&lang="+locale:"/air/?lang="+locale;
  $("join").textContent=tr("Тренировка","Mashq","Practice");
  $("time").setAttribute("aria-label",tr("Время в секундах","Vaqt, soniya","Seconds"));
  $("stage").setAttribute("aria-label",document.title);
  $("watch").textContent=live || elapsed>=LENGTH ? tr("Заново","Qayta","Replay"):
    playing?tr("Пауза","Pauza","Pause"):tr("Смотреть","Ko‘rish","Watch");
  $("try").textContent=live?tr("Зажечь снова","Qayta yoqish","Relight"):tr("Мой взмах","Sinab ko‘rish","My turn");
  $("sound").textContent=sound?tr("Выключить звук","Ovozni o‘chirish","Mute"):tr("Со звуком","Ovoz bilan","Sound on");
  $("sound").setAttribute("aria-pressed",String(sound));
  $("study").textContent=review?tr("Скорость 1×","Tezlik 1×","Speed 1×"):tr("Удар ¼×","Zarba ¼×","Punch ¼×");
  $("study").setAttribute("aria-pressed",String(review));
  $("sound").disabled=live;
}
function audio(){
  source?.stop();source=null;
  if(!playing||!sound||!track||live)return;
  source=context.createBufferSource();
  source.buffer=track;
  source.playbackRate.value=review ? .25 : 1;
  source.connect(context.destination);
  source.start(0,elapsed);
}
function word(s){
  if($("text").textContent!==s)$("text").textContent=s;
}
function draw(now){
  const still=reduce.matches;
  if(live){
    if(wick.outAt!==null && now-wick.outAt>=3000)wick.reset(now);
    const state=wick.draw(now),age=wick.outAt===null?0:(now-wick.outAt)/1000;
    paint(still?0:now/1000,lang,still,{state,age});
    const name=state.extinguished?"out":Math.abs(state.tilt)>.05?"lean":"lit";
    if(canvas.dataset.wick!==name)canvas.dataset.wick=name;
    word(state.extinguished?tr("Огонь погас. Он вернётся через три секунды.","Sham o‘chdi. Uch soniyadan so‘ng yana yonadi.","The flame will return in three seconds."):
      tr("Проведи пальцем или мышью поперёк пламени.","Barmoq yoki sichqonchani alanga ustidan o‘tkazing.","Swipe or drag across the flame."));
  }else{
    const f=paint(elapsed,lang,still);
    word(f.words);
    heading.hidden=!f.end;
    $("time").value=elapsed;
  }
}
function tick(now){
  const end=review?17:LENGTH;
  if(playing)elapsed=Math.min(end,Math.max(0,(now-origin)/(review?4000:1000)));
  if(now-last>=29 || (!live&&elapsed===end)){draw(now);last=now;}
  if(playing && elapsed===end){
    review=false;
    playing=false;audio();labels();
  }
  if(playing||live)drawing=requestAnimationFrame(tick);
}
function start(on){
  cancelAnimationFrame(drawing);
  playing=on;
  if(playing && (elapsed===LENGTH || poster))elapsed=0;
  if(playing)poster=false;
  origin=performance.now()-elapsed*(review?4000:1000);
  last=-Infinity;audio();labels();
  draw(performance.now());
  if(playing||live)drawing=requestAnimationFrame(tick);
}
function release(){
  if(ptr!==null && canvas.hasPointerCapture(ptr))canvas.releasePointerCapture(ptr);
  ptr=null;
  flow.reset();
}
function mode(value){
  live=value;poster=false;review=false;
  release();
  heading.hidden=true;
  document.body.classList.toggle("live",value);
  $("time").disabled=value;
  delete canvas.dataset.wick;
  wick.reset();
}
function sweep(e){
  if(!live||e.pointerId!==ptr||wick.outAt!==null)return;
  const rect=canvas.getBoundingClientRect();
  const x=(e.clientX-rect.left)/rect.width;
  const y=(e.clientY-rect.top)/rect.height;
  const now=performance.now();
  // Centre the virtual sweep corridor on the wick of the illustration.
  const crop=Math.max(0,rect.height*(16/9)/rect.width-1);
  const wickX=.776+(.776-.62)*crop;
  const gust=flow.move(x-wickX+.5,y-.1,e.timeStamp,now);
  if(gust)wick.send(gust,now,"middle");
}
async function init(){
  $("lang").value=initial;
  labels();
  $("older").hidden=import.meta.env.MODE==="portable";
  document.querySelector("footer").inert=true;
  paint=await scene(canvas);
  $("lang").onchange=()=>{
    lang=["ru","uz","en"].indexOf($("lang").value);
    labels();draw(performance.now());
  };
  $("watch").onclick=()=>{if(live){mode(false);elapsed=0;}start(!playing);};
  $("try").onclick=()=>{
    if(!live)mode(true);
    else {release();wick.reset(performance.now());}
    start(false);
  };
  $("study").onclick=()=>{
    if(live)mode(false);
    review=!review;poster=false;
    if(review)elapsed=14.92;
    start(true);
  };
  $("time").oninput=()=>{poster=false;review=false;elapsed=$("time").valueAsNumber;start(false);};
  $("sound").onclick=async()=>{
    try{
      if(!context){
        context=new AudioContext();
        const raw=rainScore();
        track=context.createBuffer(1,raw.length,RATE);
        track.copyToChannel(raw,0);
      }
      await context.resume();
      sound=!sound;
      if(sound&&!playing&&!live)start(true);
      else {audio();labels();}
    }catch{sound=false;audio();$("sound").disabled=true;}
  };
  canvas.onpointerdown=e=>{
    if(!live||!e.isPrimary||e.button!==0||ptr!==null)return;
    ptr=e.pointerId;flow.reset();canvas.setPointerCapture(ptr);sweep(e);
  };
  canvas.onpointermove=sweep;
  canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>{
    if(ptr===e.pointerId)release();
  };
  function suspend(){
    release();cancelAnimationFrame(drawing);playing=false;audio();labels();
    if(live)wick.reset();
  }
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden)suspend();else if(live)start(false);
  });
  window.addEventListener("pagehide",suspend);
  window.addEventListener("pageshow",e=>{if(e.persisted&&live)start(false);});
  reduce.onchange=()=>start(false);
  poster=reduce.matches && !capture;
  elapsed=poster?10:0;
  if(capture)window.seekInk=t=>{elapsed=frameAt(t).t;draw(t*1000);};
  start(!capture&&!document.hidden&&!reduce.matches);
  document.querySelector("footer").inert=false;
  document.body.dataset.ready="yes";
}
init().catch(()=>{document.querySelector("footer").inert=false;word(tr("Не удалось открыть сцену.","Sahna ochilmadi.","Scene unavailable."));});
