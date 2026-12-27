import {PILOT_KEY,blank,parsePilot,appendRun,dayOf,PilotRun,summary} from "./pilot-metrics.js";
const terms={
 en:["Pilot study","Local device only. Starting records anonymous run summaries (input type, timings, candles, UTC day). No camera, identifiers or uploads. Share the download only if you choose. Replay records another run until you stop.","Play and record results","Stop recording","Download JSON","Clear local data","Close","Runs","Completed","Pointer response ≤60 s","Pointer runs","Day 7 return","Yes","No","Not measured","Recording • swipe the flame","Local storage unavailable. Export before leaving.","Clear these pilot records?","Recording stopped."],
 ru:["Пилотное испытание","С твоего согласия браузер сохранит день, время игры, управление и результат каждой попытки до остановки записи. Без камеры и отправки данных.","Играть с записью","Остановить запись","Скачать JSON","Очистить данные","Закрыть","Сеансы","Завершено","Отклик указателя ≤60 с","Сеансы указателя","Возврат на 7-й день","Да","Нет","Не измерен","Идёт запись • сделай взмах","Хранилище недоступно. Скачай отчёт до выхода.","Очистить результаты пилота?","Запись остановлена."],
 uz:["Sinov mashg‘uloti","Faqat qurilmada. Boshlash anonim natijalarni (kiritish turi, vaqt, shamlar, UTC kuni) saqlaydi. Kamera, identifikator va yuborish yo‘q. Hisobotni xohlasangiz ulashing. Takrorlash to‘xtatguncha yangi seansni yozadi.","Yozishni boshlash","Yozishni to‘xtatish","JSON yuklab olish","Ma’lumotni tozalash","Yopish","Seanslar","Tugallangan","Ko‘rsatkich javobi ≤60 s","Ko‘rsatkich seanslari","7-kun qaytishi","Ha","Yo‘q","O‘lchanmagan","Yozilmoqda • alangadan o‘ting","Xotira mavjud emas. Chiqishdan oldin hisobotni yuklab oling.","Sinov natijalari o‘chirilsinmi?","Yozish to‘xtatildi."]
};
export function mountPilot({resetGame,focusGame}){
  const params=new URLSearchParams(location.search);
  const offline=import.meta.env.MODE==="offline-pilot";
  if(!offline&&params.get("pilot")!=="1")return null;
  const lang=Object.hasOwn(terms,params.get("lang"))?params.get("lang"):offline?"ru":"en";
  const w=terms[lang];
  const ui={
    ru:["Проведи пальцем или мышью поперёк пламени. Погаси три свечи.","Погашено свечей","Сыграть ещё","Удаление не подтверждено. Проверь хранилище браузера.","Язык","Три огня","Играть без записи"],
    uz:["Olov ustidan barmoq yoki sichqoncha bilan yon tomonga suring. Uchta shamni o‘chiring.","O‘chgan shamlar","Yana o‘ynash","O‘chirish tasdiqlanmadi. Brauzer xotirasini tekshiring.","Til","Uchta alanga","Yozuvsiz o‘ynash"],
    en:["Swipe across the flame with a finger or mouse. Put out three candles.","Candles out","Play again","Deletion could not be confirmed. Check browser storage.","Language","Three Lights","Play without recording"]
  }[lang];
  document.documentElement.lang=lang;
  for(const [index,selector] of ["main","#progress","#again"].entries())
    document.querySelector(selector).setAttribute("aria-label",ui[index]);
  let data=blank(),run=null,enabled=false,portable=false;
  try{data=parsePilot(localStorage.getItem(PILOT_KEY));}catch{portable=true;}
  const make=(tag,text,parent)=>{const e=document.createElement(tag);if(text)e.textContent=text;parent.append(e);return e;};
  const root=make("aside","",document.body);root.id="pilot-ui";
  const toggle=make("button",w[0],root);toggle.type="button";toggle.id="pilot-toggle";toggle.setAttribute("aria-controls","pilot-panel");
  const panel=make("section","",root);panel.id="pilot-panel";panel.hidden=true;panel.setAttribute("aria-label",w[0]);
  const head=make("div","",panel);
  head.id="pilot-head";
  make("h2",ui[5],head);
  const languages=make("div","",head);
  languages.id="pilot-languages";
  languages.setAttribute("role","group");
  languages.setAttribute("aria-label",ui[4]);
  for(const code of ["ru","uz","en"]){
    const b=make("button",code.toUpperCase(),languages);
    b.type="button";
    b.lang=code;
    b.setAttribute("aria-pressed",String(code===lang));
    b.onclick=()=>{
      if(enabled||code===lang||portable&&data.runs.length)return;
      const url=new URL(location.href);
      url.searchParams.set("lang",code);
      location.replace(url.href);
    };
  }
  make("p",ui[0],panel);
  make("p",w[1],panel);
  const stats=make("p","",panel);stats.id="pilot-stats";
  const notice=make("p","",panel);notice.id="pilot-notice";notice.setAttribute("role","status");
  const buttons=make("div","",panel);
  const btn=(i,id)=>{const b=make("button",w[i],buttons);b.type="button";b.id=id;return b;};
  const begin=btn(2,"pilot-start"),stop=btn(3,"pilot-stop"),download=btn(4,"pilot-download"),clear=btn(5,"pilot-clear"),close=btn(6,"pilot-close");
  function display(){
    for(const b of languages.children)b.disabled=enabled||!!(portable&&data.runs.length);
    const s=summary(data,dayOf(Date.now()));
    stats.textContent=`${w[7]}: ${s.runs} · ${w[8]}: ${s.completed} · ${w[9]}: ${s.pointerWithinMinute}/${s.pointerRuns} · ${w[11]}: ${s.day7===null?w[14]:s.day7?w[12]:w[13]}`;
    notice.textContent=portable?w[16]:run?w[15]:enabled?"":s.runs?w[18]:"";
    stats.hidden=!s.runs;
    close.textContent=enabled?w[6]:ui[6];
    begin.hidden=!!run;stop.hidden=!enabled;
    clear.hidden=download.hidden=!!run||!s.runs;
    toggle.textContent=run?w[15]:w[0];stop.disabled=!enabled;
    begin.disabled=!!run;clear.disabled=!!run;download.disabled=!!run||data.runs.length===0;
    toggle.setAttribute("aria-expanded",String(!panel.hidden));
  }
  function show(open){panel.hidden=!open;display();document.querySelector("main").inert=open;
    if(open){panel.scrollTop=0;panel.tabIndex=-1;panel.focus({preventScroll:true});}else focusGame();}
  function persist(row){
    if(!portable){
      try{data=parsePilot(localStorage.getItem(PILOT_KEY));}catch{portable=true;}
    }
    data=appendRun(data,row);
    if(!portable){try{localStorage.setItem(PILOT_KEY,JSON.stringify(data));}catch{portable=true;}}
  }
  function finish(outcome,now){
    if(!run)return;
    const row=run.end(outcome,now);run=null;
    if(row)persist(row);
    display();
  }
  function next(now){
    if(!enabled)return;
    finish("stopped",now);
    run=new PilotRun(dayOf(Date.now()),now);
    run.visibility(document.hidden,now);
    display();
  }
  toggle.onclick=()=>show(panel.hidden);
  close.onclick=()=>show(false);
  root.addEventListener("keydown",e=>{
    if(e.key==="Escape"&&!panel.hidden){show(false);toggle.focus();}
  });
  begin.onclick=()=>{enabled=true;resetGame();next(performance.now());show(false);};
  stop.onclick=()=>{enabled=false;finish("stopped",performance.now());display();};
  clear.onclick=()=>{
    if(!confirm(w[17]))return;
    let cleared=false;
    try{
      localStorage.removeItem(PILOT_KEY);
      cleared=localStorage.getItem(PILOT_KEY)===null;
    }catch{portable=true;}
    data=blank();enabled=false;display();
    if(!cleared)notice.textContent=ui[3];
  };
  download.onclick=()=>{
    const exportDay=dayOf(Date.now());
    const report={exportDay,schema:"svecha.arcade.pilot.v1",scope:"one browser, recorded runs only; not unique players or cohort retention",
      firstResponse:"foreground milliseconds from Start to |virtual tilt| >= 0.08 or extinction after an accepted input",
      day7:"Return on UTC day first recorded session + 7; false only after that day has ended; null if observation incomplete or truncated",
      summary:summary(data,exportDay),...data};
    const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="svecha-pilot.json";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  document.addEventListener("visibilitychange",()=>run?.visibility(document.hidden,performance.now()));
  window.addEventListener("pagehide",()=>{enabled=false;finish("left",performance.now());});
  display();
  if(offline)show(true);
  return {
    attempt(mode,now){run?.attempt(mode,now);},
    observe(state,now){run?.observe(state,now);},
    candle(n,now){run?.candle(n,now);if(run?.candles===3)finish("complete",now);},
    replay(now){next(now);},
    capturesKeys(){return !panel.hidden;}
  };
}
