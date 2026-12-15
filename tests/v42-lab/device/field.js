// QA-only overlay in a temporary copy. The release app never imports this file.
// Only count callbacks, event labels, relative times and analyzer state. No coordinates.
(() => {
  const $ = s => document.querySelector(s);
  // Module scripts have selected the language by DOMContentLoaded.
  const language=()=>["ru","en","uz"].includes(document.documentElement.lang) ? document.documentElement.lang : "ru";
  const tr=(ru,uz,en)=>({ru,uz,en})[language()];
  const prompts = [[6,"L"],[13,"R"],[20,"L"],[27,"R"],[46,"L"],[53,"R"]];
  const profile = () => $("#target-canvas").dataset.rendererKind==="fallback"?"css":$("#graphics-grade").textContent;
  let trial = null, timer, panel, message, action, download;
  let workerCount = 0;
  const WorkerImpl = window.Worker;
  window.Worker = class extends WorkerImpl {
    constructor(...args) { super(...args); workerCount++; }
    set onmessage(fn) {
      super.onmessage = typeof fn !== "function" ? fn : function(event) {
        const now = performance.now();
        fn.call(this,event);
        if (trial && event.data.type === "result") observe(now,event.data.timestampMs,armMask(event.data.landmarks));
      };
    }
    get onmessage() { return super.onmessage; }
    terminate() {
      if (!this.closedByPage) { this.closedByPage=true; workerCount--; }
      return super.terminate();
    }
  };

  function observe(now, capture, mask) {
    const second = Math.floor((now-trial.start)/1000);
    if (second<0) { trial.previous=Number($("#live-count").textContent); return; }
    if (second>=65) { finish("complete"); return; }
    if (trial.profile!==profile()) { finish("profile-changed"); return; }
    const bin = trial.seconds[second];
    bin.results++;
    if (mask===null) trial.unknown++;
    else trial.masks[mask]++;
    if (trial.lastReply!==null && now-trial.lastReply>180) bin.gaps++;
    trial.lastReply=now;
    const ready = $("#camera-card").dataset.pose==="ready";
    if (ready) bin.admitted++;
    if (Number.isFinite(capture) && capture<=now) {
      const age=now-capture;
      trial.ages.push(age);
      if (age>180) bin.late++;
      if (ready && age<=180) bin.freshAdmitted++;
    }
    // A queued result captured before the actual cue is not a recovery.
    if (ready && Number.isFinite(capture) && capture<=now && now-capture<=180 &&
        trial.revealAt!=null && capture>=trial.revealAt && trial.returnMs===null)
      trial.returnMs=Math.round(now-trial.start-39000);
    const count=Number($("#live-count").textContent);
    if (count>trial.previous) {
      const last=$("#live-count").dataset.lastHand;
      const side=last==="L" || last==="R" ? last : "?";
      trial.events.push({second,side,replyMs:Math.round(now-trial.start),
        observedMs:Number.isFinite(capture)?Math.round(capture-trial.start):null});
      trial.firstMs??=Math.round(now-trial.start);
    }
    trial.previous=count;
  }
  function instruction(s) {
    if(s<0) return tr("Подготовка","Tayyorgarlik","Get ready")+" · "+(-s)+" s";
    if(s>=34 && s<39) return tr("Закройте объектив, оставайтесь на месте","Kamerani yoping, joyingizda turing","Cover the camera and stay still");
    if(s>=39 && s<46) return tr("Откройте объектив и вернитесь в кадр","Kamerani oching va kadrga qayting","Uncover the camera and return to view");
    const slot=prompts.find(([t])=>t<=s && s<t+3);
    if(slot) return slot[1]==="L"
      ? tr("Левая рука · один раз вперёд","Chap qo‘lni bir marta oldinga uzating","Reach forward once with your left hand")
      : tr("Правая рука · один раз вперёд","O‘ng qo‘lni bir marta oldinga uzating","Reach forward once with your right hand");
    if(prompts.some(([t])=>s>=t+3 && s<t+5))
      return tr("Плавно верните руку","Qo‘lingizni sekin qaytaring","Bring your hand back slowly");
    return tr("Покой · плечи и руки в кадре","Qimirlamang. Yelka va qo‘llar kadrda bo‘lsin","Stay still with arms and shoulders in view");
  }
  function tick(){
    if(!trial)return;
    const now=performance.now(), s=Math.floor((now-trial.start)/1000);
    if(document.hidden || $("#camera-card").dataset.camera!=="on" || !workerCount) {finish("interrupted");return;}
    if(profile()!==trial.profile){finish("profile-changed");return;}
    if(s>=65){finish("complete");return;}
    if(s<0) trial.previous=Number($("#live-count").textContent);
    if(s!==trial.lastCue){
      if(s>=0)trial.cueLag.push(Math.round(now-trial.start-1000*s));
      if(s>=39 && s<46) trial.revealAt??=now;
      trial.lastCue=s;
      message.textContent=Math.max(0,s)+" / 65 · "+instruction(s);
    }
  }
  function finish(reason){
    if(!trial)return;
    clearInterval(timer);
    const r=trial;
    trial=null;
    $("#stop-camera").click();
    const ordered=r.ages.sort((a,b)=>a-b);
    const p95=ordered.length?Math.round(ordered[Math.ceil(ordered.length*.95)-1]*10)/10:null;
    const count=k=>r.seconds.reduce((n,b)=>n+b[k],0);
    const passSeconds=k=>r.seconds.filter(b=>b[k]>=20).length;
    const complete=reason==="complete";
    const slots=prompts.map(([t,side])=>{
      const events=r.events.filter(e=>e.second>=t && e.second<t+3);
      return {start:t,side,matching:events.filter(e=>e.side===side).length,events:events.length};
    });
    // No automatic truth labels: the operator must verify that the cue was followed.
    const summary={version:"V4.5",build:fieldBuild,protocol:3,language:language(),reason,profile:r.profile,
      measuredSeconds:complete?65:Math.min(65,Math.max(0,Math.floor((performance.now()-r.start)/1000))),
      hz:complete?Number((count("results")/65).toFixed(3)):null,p95ms:p95,
      freshAdmittedHz:complete?Number((count("freshAdmitted")/65).toFixed(3)):null,
      secondsAt20:passSeconds("results"),secondsAdmitted20:passSeconds("admitted"),
      secondsFreshAdmitted20:passSeconds("freshAdmitted"),cadencePass:complete&&count("results")>=1300,
      cuesShown:r.cueLag.length,maxCueLagMs:r.cueLag.length?Math.max(...r.cueLag):null,
      firstMs:r.firstMs,firstFreshAfterRevealMs:r.returnMs,
      revealCueMs:r.revealAt==null?null:Math.round(r.revealAt-r.start),
      armMasks:r.masks,unknownVisibility:r.unknown,late:count("late"),replyGaps180:count("gaps"),
      slots,events:r.events,seconds:r.seconds,
      tracksStopped:r.tracks.length>0&&r.tracks.every(t=>t.readyState==="ended"),workersStopped:workerCount===0};
    action.hidden=true;
    message.textContent=complete
      ? tr("Готово","Tayyor","Done")+" · "+summary.hz+" Hz · "+summary.secondsFreshAdmitted20+"/65 "+tr("с с 20+ свежими допусками","s davomida 20+ yaroqli natija","s with 20+ fresh accepted results")
      : tr("Прервано","To‘xtatildi","Interrupted")+" · "+reason;
    download.href=URL.createObjectURL(new Blob([JSON.stringify(summary,null,2)],{type:"application/json"}));
    download.download="svecha-qa-"+r.profile+".json";
    download.hidden=false;
  }
  function start(){
    if(trial){finish("operator-stop");return;}
    const tracks=$("#camera").srcObject?.getVideoTracks()||[];
    if(!tracks.length || !workerCount || $("#camera-card").dataset.camera!=="on" || !Number($("#live-rate").textContent)){
      message.textContent=tr("Начните упражнение и дождитесь ответов Pose.","Mashqni boshlang va Pose javobini kuting.","Start practice and wait for Pose results.");return;
    }
    const grade=profile();
    trial={masks:Array(16).fill(0),unknown:0,firstMs:null,returnMs:null,profile:["3D","minimum"].includes(grade)?grade:"css",start:performance.now()+5000,
      seconds:Array.from({length:65},()=>({results:0,admitted:0,freshAdmitted:0,gaps:0,late:0})),events:[],ages:[],cueLag:[],tracks,
      previous:Number($("#live-count").textContent)};
    action.textContent=tr("Прервать","To‘xtatish","Stop trial");
    tick();
    if(trial) timer=setInterval(tick,80);
  }
  addEventListener("DOMContentLoaded",()=>{
    panel=document.createElement("aside");
    panel.style.cssText="position:fixed;bottom:0;left:0;right:0;z-index:5000;box-sizing:border-box;overflow-wrap:anywhere;background:#221f1b;color:#fff1d2;padding:10px;font:16px/1.3 Arial;display:flex;gap:10px;align-items:center;justify-content:space-between";
    message=document.createElement("strong");
    message.setAttribute("aria-live","polite");
    message.textContent=tr("Проверка устройства · только после согласования","Qurilma sinovi · faqat rozilik bilan","Device test · only with consent");
    action=document.createElement("button");
    action.textContent=tr("Серия 65 с","65 s sinov","65 s trial");
    action.onclick=start;
    action.style.cssText="flex-shrink:0;padding:9px;color:#1a120c;background:#ffdcaa;border-radius:8px";
    download=document.createElement("a");
    download.textContent=tr("Скачать JSON","JSON yuklash","Save JSON");
    download.style.cssText="color:#ffe1b1;flex-shrink:0";
    download.hidden=true;
    panel.append(message,action,download);
    document.body.append(panel);
  });
  document.addEventListener("visibilitychange",()=>{if(document.hidden)finish("hidden");});
  window.addEventListener("pagehide",()=>{clearInterval(timer);trial=null;});
})();
