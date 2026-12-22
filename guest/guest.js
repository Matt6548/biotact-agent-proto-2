import {AirFlow,demoFrame} from "./src/air/flow.js";
import {Wick} from "./src/air/wick.js";
import {rainScene} from "./src/air/rain.js";
import {SweepCoach} from "./src/air/sweep.js";

const words={
  name:["Свеча","Sham","Candle"],
  category:["Игра на точность","Aniqlik o‘yini","A game of precision"],
  title:["Два взмаха","Ikki harakat","Two sweeps"],
  start:["Проведи пальцем или мышью через огонёк. Сначала плавно, потом быстрее.","Barmoq yoki sichqoncha bilan alanga ustidan avval sekin, keyin tezroq suring.","Swipe or drag across the flame. Start gently, then try a quicker sweep."],
  lean:["Наклони пламя, сохрани огонь","Alangani o‘chirmay eging","Bend the flame without putting it out"],
  out:["Погаси свечу","Shamni o‘chiring","Put out the flame"],
  steady:["Пламя спокойно","Alanga tinch","Steady flame"],
  sway:["Пламя качнулось","Alanga tebrandi","The flame swayed"],
  smoke:["Свеча погасла","Sham o‘chdi","Flame out"],
  relight:["Зажечь снова","Qayta yoqish","Relight"],
  examples:["Посмотреть пример","Namoyish","Watch a demo"],
  slow:["Плавный","Sekin","Gentle"],
  fast:["Быстрый","Tez","Quick"],
  demo:["Это пример. Теперь проведи по пламени самостоятельно.","Bu namoyish. Endi o‘zingiz sinab ko‘ring.","That was a demo. Now try sweeping across the flame yourself."],
  next:["Огонь остался гореть. Теперь проведи тем же путём чуть быстрее.","Sham yonib turibdi. Endi shu yo‘ldan biroz tezroq suring.","Still lit. Try the same path a little faster."],
  success:["Свеча погасла. После розжига проведи медленнее, чтобы только наклонить пламя.","Sham o‘chdi. Qayta yongach, alangani faqat egish uchun sekinroq suring.","You put it out. Once it relights, sweep more slowly to bend the flame."],
  both:["Оба движения получились. Попробуй повторить с другой стороны.","Ikkala harakatni ham bajardingiz. Endi boshqa tomondan sinang.","You did both. Try again from the other side."],
  short:["Начни сбоку от огня и проведи до другой стороны одним движением.","Alanganing bir tomonidan ikkinchisiga bir harakatda suring.","Start beside the flame and sweep all the way across in one motion."],
  aim:["Попробуй провести на уровне стрелок, через центр пламени.","Strelkalar balandligida alanga markazidan o‘tkazing.","Sweep through the flame at the height of the arrows."],
  rush:["Чуть медленнее. Проведи через пламя за треть секунды.","Biroz sekinroq. Soniyaning uchdan birida suring.","Try a slower sweep, about a third of a second."],
  retry:["Сыграть ещё раз","Yana o‘ynash","Play again"],
  private:["Без камеры и регистрации","Kamera va ro‘yxatdan o‘tish shart emas","No camera or account needed"],
  safety:["Играй только с виртуальной свечой.","Faqat virtual sham bilan o‘ynang.","Only play with a virtual candle."],
  share:["Поделиться","Ulashish","Share"],
  copy:["Скопируй ссылку на игру","O‘yin havolasini nusxalang","Copy the game link"],
  close:["Закрыть","Yopish","Close"],
  error:["Не удалось загрузить свечу. Обнови страницу.","Sham yuklanmadi. Sahifani yangilang.","Could not load the candle. Refresh the page."],
};
const $=id=>document.getElementById(id);
const params=new URL(location.href);
const languages=["ru","uz","en"];
let lang=params.searchParams.get("lang")||navigator.language.split("-")[0];
if(!languages.includes(lang))lang="ru";
const t=k=>words[k][languages.indexOf(lang)];
const quiet=matchMedia("(prefers-reduced-motion: reduce)");
const flow=new AirFlow(),wick=new Wick(),coach=new SweepCoach();
const canvas=$("scene");
let tip="start",label="steady",demo=null,drag=null,ending=false,scene;
const set=(id,key)=>{if($(id).textContent!==t(key))$(id).textContent=t(key)};
function refresh(){
  set("tip",tip);
  set("label",label);
  $("relight").hidden=wick.outAt===null;
  $("lane").hidden=!!demo||!!drag||wick.outAt!==null||!["start","aim","rush","short","demo"].includes(tip);
  for(const [id,done] of [["lean",coach.bent],["out",coach.out]]){
    $(id).classList.toggle("done",done);
    $(id).querySelector("span").textContent=done?"✓":id==="lean"?"01":"02";
  }
  $("retry").hidden=!(coach.bent&&coach.out);
  document.querySelector(".demos").hidden=!$("retry").hidden;
  for(const id of ["slow","fast"])$(id).setAttribute("aria-pressed",String(demo?.key===id));
}
function localize(){
  document.documentElement.lang=lang;
  document.title=t("name")+" · "+t("title");
  for(const node of document.querySelectorAll("[data-k]"))node.textContent=t(node.dataset.k);
  for(const button of document.querySelectorAll(".langs button")){
    button.setAttribute("aria-pressed",String(button.lang===lang));
    button.onclick=()=>{
      lang=button.lang;params.searchParams.set("lang",lang);
      history.replaceState(null,"",params);localize();
    };
  }
  refresh();
}
localize();
$("share").onclick=async()=>{
  const url=new URL(location.href);
  url.search="";url.hash="";url.searchParams.set("lang",lang);
  if(navigator.share)try{await navigator.share({title:document.title,url:url.href});return;}
  catch(e){if(e.name==="AbortError")return;}
  $("link").value=url.href;document.querySelector("dialog").showModal();$("link").select();
};
$("link").onclick=()=>$("link").select();

function reset(){
  demo=drag=null;ending=false;
  coach.cancel();flow.reset();wick.reset(performance.now());
  label="steady";refresh();
}
$("retry").onclick=()=>{coach.reset();tip="start";reset()};
$("relight").onclick=reset;
for(const key of ["slow","fast"])$(key).onclick=()=>{
  if(!scene)return;
  tip="demo";reset();
  demo={key,index:0,steps:key==="fast"?4:10,start:performance.now()+80};
  refresh();
};
const distance="middle";
function move(e){
  if(!drag||e.pointerId!==drag.id||wick.outAt!==null)return;
  const now=performance.now();
  if(now-drag.last<16)return;
  const r=canvas.getBoundingClientRect();
  const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
  if(drag.last===-Infinity)coach.begin(x,y,now);else coach.move(x,y);
  drag.last=now;
  flow.pointer(x,y,now,distance);
  const delay=wick.send(flow.latest,now,distance);
  if(delay!==undefined)coach.sent(now+delay);
}
canvas.onpointerdown=e=>{
  if(!scene||!e.isPrimary||e.button!==0||drag||wick.outAt!==null)return;
  if(demo)reset();
  if(ending||wick.pending.length)return;
  canvas.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,last:-Infinity};
  flow.reset();move(e);refresh();
};
canvas.onpointermove=move;
canvas.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  move(e);drag=null;ending=!!coach.attempt;coach.end(performance.now());
};
canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(drag?.id===e.pointerId)reset();
};
let last=-Infinity,frame;
function draw(now){
  if(document.hidden)return;
  frame=requestAnimationFrame(draw);
  if(now-last<31)return;
  last=now;
  if(demo){
    while(demo.index<=demo.steps && demo.start+demo.index*100<=now && wick.outAt===null){
      const stamp=demo.start+demo.index*100;
      flow.sample(demoFrame(demo.index++,demo.steps,stamp),stamp,16/9,distance);
      wick.send(flow.latest,stamp,distance);
    }
    if(now-demo.start>demo.steps*100+950){demo=null;refresh()}
  }
  if(wick.outAt!==null && now-wick.outAt>=3000)reset();
  const state=wick.draw(now);
  const age=state.extinguished?(now-wick.outAt)/1000:0;
  scene.draw(state,now/1000,age,false,quiet.matches);
  const result=coach.read(state,wick.pending.length,distance,now);
  if(result){
    tip=result==="lean"?"next":result;
    drag=null;ending=false;refresh();
  }
  const next=state.extinguished?"smoke":Math.abs(state.tilt)>.05?"sway":"steady";
  if(next!==label){label=next;refresh()}
}
try{
  scene=await rainScene(canvas,"./src/air/monsoon.webp");
  document.addEventListener("visibilitychange",()=>{
    cancelAnimationFrame(frame);reset();
    if(!document.hidden)frame=requestAnimationFrame(draw);
  });
  frame=requestAnimationFrame(draw);
}catch{
  tip="error";refresh();
  $("fast").disabled=$("slow").disabled=true;
}
