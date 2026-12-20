import "./reel.css";
import {originalLanguage} from "../original-language.js";
import {duration} from "./rig.js";
import {stage} from "./stage.js";
import {rate,score} from "./score.js";

const $=id=>document.getElementById(id);
const canvas=document.querySelector("canvas");
const strip=$("time"),select=$("lang");
select.value=originalLanguage();
const tr=(...words)=>words[select.selectedIndex];
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const views=["film","wide","close"];
const portable=import.meta.env.MODE==="portable";
let view=0,render,t=0,speed=1,playing=false,frame,origin;
let audio,buffer,source,sound=false;
function labels(){
  document.documentElement.lang=select.value;
  const suffix="?lang="+select.value;
  $("mark").textContent=document.title=tr("СВЕЧА · МЕРА","SHAM · ME’YOR","CANDLE · POISE");
  $("story").textContent=tr("Один день","Bir kun","One day");
  $("story").href="/ink/"+suffix;
  $("story").hidden=portable;
  $("join").href=portable?suffix+"&play":"/air/"+suffix;
  $("join").textContent=tr("Тренировка","Mashq","Practice");
  canvas.setAttribute("aria-label",tr("Мастер переносит вес и останавливает кулак перед виртуальной свечой.",
    "Ustoz og‘irligini o‘tkazib, mushtini virtual sham oldida to‘xtatadi.",
    "The master shifts his weight and stops short of a virtual candle."));
  strip.setAttribute("aria-label",tr("Время в секундах","Vaqt, soniya","Seconds"));
  $("watch").textContent=playing?tr("Пауза","Pauza","Pause"):t>=duration?tr("Заново","Qayta","Replay"):tr("Смотреть","Ko‘rish","Play");
  $("study").textContent=speed===1?tr("Удар ¼×","Zarba ¼×","Punch ¼×"):tr("Скорость 1×","Tezlik 1×","Speed 1×");
  $("study").setAttribute("aria-pressed",String(speed!==1));
  $("sound").textContent=sound?tr("Без звука","Ovozsiz","Mute"):tr("Со звуком","Ovoz bilan","Sound on");
  $("sound").setAttribute("aria-pressed",String(sound));
  $("view").textContent=[tr("Общий план","Umumiy plan","Wide shot"),tr("Крупный план","Yaqin plan","Close-up"),tr("Кинорежим","Kino rejimi","Film view")][view];
  document.body.dataset.view=views[view];
}
function draw(){
  const {state}=render(t,views[view]);
  canvas.dataset.flame=state.extinguished?"out":state.ignition<1?"relight":Math.abs(state.tilt)>.1?"lean":"lit";
  strip.value=t;
}
function tick(now){
  if(!playing)return;
  t=Math.min(duration,Math.max(0,(now-origin)*.001*speed));
  if(speed<1&&t>=7.38){t=7.38;speed=1;start(false);return;}
  if(t>=duration){start(false);return;}
  draw();frame=requestAnimationFrame(tick);
}
function start(on){
  cancelAnimationFrame(frame);
  source?.stop();source=null;
  playing=on&&!document.hidden;
  if(playing&&t>=duration)t=0;
  origin=performance.now()-1000*t/speed;
  if(playing&&sound){
    source=audio.createBufferSource();source.buffer=buffer;
    source.connect(audio.destination);source.playbackRate.value=speed;
    source.start(0,t);
  }
  labels();draw();if(playing)frame=requestAnimationFrame(tick);
}
async function init(){
  document.querySelector("footer").inert=true;
  labels();
  select.onchange=labels;
  render=await stage(canvas);
  $("watch").onclick=()=>start(!playing);
  $("view").onclick=()=>{view=(view+1)%3;labels();draw();};
  $("study").onclick=()=>{
    if(speed===1){t=5.49;speed=.25;if(view===0)view=1;}
    else speed=1;
    start(true);
  };
  strip.oninput=()=>{t=strip.valueAsNumber;speed=1;start(false);};
  $("sound").onclick=async()=>{
    try{
      if(!audio){
        audio=new AudioContext();
        const raw=score();
        buffer=audio.createBuffer(1,raw.length,rate);buffer.copyToChannel(raw,0);
      }
      await audio.resume();sound=!sound;start(playing||sound);
    }catch{sound=false;$("sound").disabled=true;start(playing);}
  };
  document.addEventListener("visibilitychange",()=>{if(document.hidden)start(false);});
  window.addEventListener("pagehide",()=>start(false));
  reduced.onchange=()=>start(false);
  t=reduced.matches?5.65:0;
  if(reduced.matches)view=1;
  start(!reduced.matches);
  document.querySelector("footer").inert=false;
  document.body.dataset.ready="yes";
}
init().catch(()=>{$("mark").textContent=tr("Ошибка загрузки","Yuklash xatosi","Load failed");
  document.querySelector("footer").inert=false;});
