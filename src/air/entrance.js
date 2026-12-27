import "./entrance.css";
import {accountPanel} from "./member.js";

const strings={
  "begin-touch":["Играть касанием или мышью","Barmoq yoki sichqoncha bilan o‘ynash","Play by touch or mouse"],
  guestNote:["Бесплатно и без входа. Видео остаётся на устройстве. Детям — вместе со взрослым.","Bepul, kirish shart emas. Video qurilmada qoladi. Bolalar kattalar bilan o‘ynasin.","Free, no sign-in needed. Video stays on your device. Children should play with an adult."],
  guide:["Как играть","Qanday o‘ynash","How to play"],
  genre:["Свеча  /  Тренировка внимания","Sham  /  Diqqat mashqi","Candle  /  Focus practice"],
  "welcome-title":["Погаси свечу движением руки","Qo‘l harakati bilan shamni o‘chiring","Put out the flame with a wave"],
  mission:["Здесь важна точность. Плавный взмах наклонит пламя. Попробуй сделать движение быстрее, чтобы его погасить.","Bu o‘yinda aniqlik muhim. Sekin harakat alangani egadi. Shamni o‘chirish uchun tezroq harakat qilib ko‘ring.","This is a game of control. A gentle sweep bends the flame. Try a quicker one to put it out."],
  how:["Встань лицом к камере. Покажи оба плеча и проведи рукой поперёк груди. Тренируйся только с виртуальной свечой.","Kameraga yuzlaning. Ikkala yelkangiz ko‘rinsin. Qo‘lingizni ko‘krak oldida yon tomonga suring. Faqat virtual sham bilan mashq qiling.","Face the camera with both shoulders in view. Sweep one hand across your chest. Practise only with the virtual candle."],
  "begin-camera":["Начать с камерой","Kamera bilan boshlash","Start with camera"],
  "local-note":["Видео обрабатывается на устройстве. Вход по желанию.","Video qurilmada qayta ishlanadi. Kirish ixtiyoriy.","Video stays on your device. Signing in is optional."],
  play:["Смотреть вступление · 9 с","Kirishni ko‘rish · 9 s","Watch intro · 9 s"],
  pause:["Пауза","Pauza","Pause"],
  unavailable:["Видео недоступно","Video mavjud emas","Video unavailable"],
  caption:["Мастер в маске останавливает кулак перед свечой. Это постановочная сцена.","Niqobli usta mushtini sham oldida to‘xtatadi. Sahnalashtirilgan lavha.","A masked master stops his fist short of a candle. Staged scene."]
};

export function entrance({start,stop,activate}){
  const $=id=>document.getElementById(id);
  const lang={ru:0,uz:1,en:2}[document.documentElement.lang];
  const t=k=>strings[k][lang];
  const url=new URL(location.href);
  const video=$("trailer"),intro=$("welcome"),main=document.querySelector("main");
  for(const id in strings)if($(id))$(id).textContent=t(id);
  if(import.meta.env.OPEN_PRACTICE)$("local-note").textContent=t("guestNote");
  const guide=$("guide"),play=$("replay");
  video.setAttribute("aria-label",t("caption"));
  play.textContent=t("play");
  video.onplaying=()=>play.textContent=t("pause");
  video.onpause=()=>play.textContent=t("play");
  video.onerror=()=>{play.textContent=t("unavailable");play.disabled=true;};
  play.onclick=()=>{if(video.paused){video.play().catch(()=>{});}else video.pause();};
  let panel;
  function show(on){
    stop();
    intro.hidden=!on;
    panel?.label();
    guide.hidden=on;
    main.hidden=on;
    document.body.toggleAttribute("data-welcome",on);
    activate(!on);
    if(on){
      url.searchParams.set("intro","1");
      url.searchParams.delete("film");
      if(!video.hasAttribute("src")){
        video.poster=$("take").dataset.poster;
        video.src=$("take").dataset.src;
      }
      video.currentTime=0;
      if(!document.hidden&&!matchMedia("(prefers-reduced-motion: reduce)").matches)
        video.play().catch(()=>{});
    }else{
      url.searchParams.delete("intro");
      video.pause();
    }
    history.replaceState(null,"",url);
    window.scrollTo(0,0);
  }
  guide.onclick=()=>show(true);
  $("begin-touch").onclick=()=>{show(false);$("focus").focus({preventScroll:true});};
  $("begin-camera").onclick=()=>{show(false);start();$("camera").focus({preventScroll:true});};
  document.addEventListener("visibilitychange",()=>{if(document.hidden)video.pause();});
  window.addEventListener("pagehide",()=>video.pause());
  if(url.searchParams.get("intro")==="1"&&!$("cinema").open)show(true);
  else guide.hidden=false;
  panel=accountPanel(lang,()=>{video.pause();stop();activate(false);},()=>activate(intro.hidden));
  return panel;
}
