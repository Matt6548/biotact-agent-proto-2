import {test,expect} from "@playwright/test";

// Only replies are synthetic here. PoseTracker, the analyzer, clock and storage are real.
async function fixture(page, url="/") {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.addInitScript(()=>{
    window.activeWorkers = 0;
    window.Worker = class {
      constructor(){ window.activeWorkers++; }
      postMessage({type,bitmap}) {
        bitmap?.close();
        if (type!=="init") return;
        window.reply=data=>this.onmessage({data:{type:"result",...data}});
        this.onmessage({data:{type:"ready",delegate:"CPU"}});
      }
      terminate(){ window.activeWorkers--; }
    };
    window.move=({hand=15,blocked=0,delay=0,callbackLag=0,stop=81,still=false,sideways=false,missingHip=false,period=33,leave=true}={})=>{
      const now=performance.now.bind(performance);
      let t=window.nextTime??10000;
      const positions=[...Array(32).fill(0),.08,.16,.24,.32,.4,.4,.4,.4,.4,
        ...Array.from({length:30},(_,i)=>.4*(1-(i+1)/30)), ...Array(10).fill(0)];
      try {
        let clockReads=0;
        performance.now=()=>t+delay+(clockReads++?callbackLag:0);
        for(const x of positions.slice(0,stop)) {
          const landmarks=Array(33).fill(null), worldLandmarks=Array(33).fill(null);
          for (const i of [11,12,13,14,15,16,23,24])
            landmarks[i]={x:.5,y:.5,z:0,visibility:.98};
          for(const [i,x] of [[11,-.25],[12,.25],[23,-.16],[24,.16]])
            worldLandmarks[i]={x,y:i < 20 ? .2 : .68,z:0};
          worldLandmarks[15]={x:-.25,y:.2,z:-.15};
          worldLandmarks[16]={x:.25,y:.2,z:-.15};
          if (blocked) landmarks[blocked].visibility=.6;
          if (missingHip) worldLandmarks[23]=null;
          if (sideways) worldLandmarks[hand].x+=x;
          else worldLandmarks[hand].z-=still?0:x;
          clockReads=0;
          window.reply({landmarks,worldLandmarks,timestampMs:t});
          t+=period;
        }
        if (leave) window.reply({timestampMs:t}); // person left the frame
        window.nextTime=t+period;
      } finally {performance.now=now;}
    };
  });
  await page.goto(url);
}

test("three separate confirmations, pause, loss, continuation and summary agree with the journal",async({page})=>{
  await page.setViewportSize({width:320,height:568});
  await fixture(page);
  const primary=page.locator("#primary-action"), mode=page.locator("#three-responses");
  const cue=page.locator("#confirmation"), marks=mode.locator(".lit");
  await expect(mode).toHaveAttribute("aria-pressed","false");
  await mode.press("Space");
  await page.locator("#try-demo").click();
  await expect(page.locator("#demo-label")).toBeVisible();
  await page.locator("#try-demo").click();
  await expect(page.locator("#flame-state")).toHaveText("Пламя погасло");
  await expect(page.locator("#session-count")).toHaveText("0");
  await page.locator("#reset").click();
  await expect(cue).toBeEmpty();
  await expect(marks).toHaveCount(0);
  await primary.click();
  await expect(primary).toHaveText("Пауза");
  await expect(mode).toBeDisabled();
  await expect(page.locator("#stop-camera")).toBeInViewport({ratio:1});
  await page.evaluate(()=>move({delay:181}));
  await expect(cue).toBeEmpty();
  await expect(page.locator("#live-count")).toHaveText("0");
  await page.evaluate(()=>move({still:true}));
  await expect(cue).toBeEmpty();
  await page.evaluate(()=>move());
  await expect(cue).toHaveText("Первое движение зачтено!");
  await expect(cue).toBeInViewport();
  await expect(marks).toHaveCount(1);
  await expect(page.locator("#practice-status")).toContainText("Встань перед камерой");
  await page.locator("#reset").click();
  await expect(marks).toHaveCount(1);
  await primary.click();
  await expect(primary).toHaveText("Продолжить");
  const paused=await page.locator("#live-time").textContent();
  await page.evaluate(()=>move());
  expect(await page.evaluate(()=>[activeWorkers,document.querySelector("#camera").srcObject])).toEqual([0,null]);
  await expect(page.locator("#live-time")).toHaveText(paused);
  await expect(marks).toHaveCount(1);
  await primary.click();
  await expect(primary).toHaveText("Пауза");
  for (const n of [2,3,4]) {
    await page.evaluate(hand=>move({hand}),n%2?15:16);
    await expect(marks).toHaveCount(Math.min(n,3));
    await expect(page.locator("#live-count")).toHaveText(String(n));
    if (n===3) await expect(cue).toHaveText("Три отклика! Продолжай свободно.");
  }
  const time=await page.locator("#live-time").textContent();
  await page.locator("#stop-camera").click();
  await expect(page.locator("#practice-summary")).toHaveText("Зачтено "+time+" · Движения 4");
  await expect(page.locator("#all-time")).toHaveText(time);
  await expect(page.locator("#all-movements")).toHaveText("4");
  await expect(page.locator("#sessions li span:nth-child(2)")).toHaveText(time);
  await expect(primary).toHaveText("Повторить");
  await primary.click();
  await expect(primary).toHaveText("Пауза");
  await expect(marks).toHaveCount(0);
  await page.evaluate(()=>move({stop:22}));
  await page.locator("#stop-camera").click();
  await expect(page.locator("#practice-summary")).toContainText("Движение не подтверждено");
  await expect(page.locator("#practice-summary")).toContainText("Меньше секунды");
  await expect(page.locator("#session-count")).toHaveText("1");
});

test("the flame and journal share receipt time at the 180 ms boundary despite callback work",async({page})=>{
  await fixture(page);
  const go=page.locator("#primary-action"), stop=page.locator("#stop-camera");
  let recorded=0;
  for(const age of [179.9,180,180.001,181]){
    await go.click();
    await expect(go).toHaveText("Пауза");
    await page.evaluate(age=>move({delay:age,callbackLag:.2,leave:false}),age);
    const accepted=age<=180;
    if(accepted){
      await expect(page.locator("#round-count")).toHaveText("1");
      await expect(page.locator("#live-count")).toHaveText("1");
      await expect(page.locator("#confirmation")).toHaveText("Первое движение зачтено!");
      recorded++;
    }else{
      await expect(page.locator("#score")).toHaveText("—");
      await expect(page.locator("#live-count")).toHaveText("0");
      await expect(page.locator("#confirmation")).toBeEmpty();
      await expect(page.locator("#practice-status")).toContainText("Кадр запоздал");
    }
    await go.click();
    await expect(go).toHaveText("Продолжить");
    await stop.click();
    await expect(page.locator("#practice-summary")).toContainText(`Движения ${accepted?1:0}`);
    await expect(page.locator("#all-movements")).toHaveText(String(recorded));
    await expect(page.locator("#session-count")).toHaveText(String(recorded));
    expect(await page.evaluate(()=>activeWorkers)).toBe(0);
  }
});

test("model failure releases video, retry uses a new worker and hiding cannot restart it",async({page})=>{
  await fixture(page);
  const go=page.locator("#primary-action");
  await go.click();
  await expect(go).toHaveText("Пауза");
  await page.evaluate(()=>reply({type:"error",error:"sensitive-worker-detail"}));
  await expect(page.locator("#practice-status")).toContainText("Не удалось загрузить распознавание");
  await expect(page.locator("body")).not.toContainText("sensitive-worker-detail");
  const released=()=>page.evaluate(()=>activeWorkers===0 && !document.querySelector("#camera").srcObject);
  expect(await released()).toBe(true);
  await go.click();
  await expect(go).toHaveText("Пауза");
  expect(await page.evaluate(()=>activeWorkers)).toBe(1);
  await page.evaluate(()=>{
    for(const hidden of [true,false]){
      Object.defineProperty(document,"hidden",{value:hidden,configurable:true});
      document.dispatchEvent(new Event("visibilitychange"));
    }
  });
  await expect(go).toHaveText("Продолжить");
  expect(await released()).toBe(true);
});

test("missing or busy camera, unsupported API and the optional guide",async({page})=>{
  await fixture(page);
  const go=page.locator("#primary-action");
  await page.locator("#guide-toggle").press("Enter");
  await expect(page.locator("#gesture-guide")).toBeHidden();
  await page.locator("#guide-toggle").press("Enter");
  await expect(page.locator("#gesture-guide")).toBeVisible();
  for (const [name,text] of [["NotFoundError","Камера не найдена"],["NotReadableError","Камера занята"],[null,"Камера недоступна"]]){
    await page.evaluate(name=>Object.defineProperty(navigator.mediaDevices,"getUserMedia",{
      configurable:true, value:name?async()=>{throw new DOMException("camera-identifier",name);}:undefined,
    }) && true,name);
    await go.click();
    await expect(page.locator("#practice-status")).toContainText(text);
    await expect(page.locator("body")).not.toContainText("camera-identifier");
    await expect(page.locator("#try-demo")).toBeEnabled();
  }
  await expect(page.locator("#session-count")).toHaveText("0");
});

test("zero summaries keep low rate, missing results and model errors through Stop",async({page})=>{
  await fixture(page);
  const go=page.locator("#primary-action"), stop=page.locator("#stop-camera");
  const summary=page.locator("#practice-summary");
  await go.click();
  await expect(go).toHaveText("Пауза");
  await page.evaluate(()=>move({period:55,still:true,leave:false}));
  await expect(page.locator("#setup-state")).toContainText("Меньше 20 Гц");
  await expect(page.locator("#air-link")).toBeVisible();
  await expect(page.locator("#air-link")).toHaveAttribute("href","/air/?lang=ru");
  const rateHint=await page.locator("#setup-state").textContent();
  await go.click(); // Preserve the cause when pause interrupts the live clock.
  await expect(page.locator("#air-link")).toBeHidden();
  await stop.click();
  await expect(summary).toContainText(rateHint);
  await expect(summary).not.toContainText("Держи плечи");
  await expect(page.locator("#session-count")).toHaveText("0");

  await go.click();
  await expect(go).toHaveText("Пауза");
  await stop.click();
  await expect(summary).toContainText(/Ответы отслеживания ещё не получены|Нет новых кадров/);
  await expect(summary).not.toContainText("Меньше 20 Гц");

  await go.click();
  await expect(go).toHaveText("Пауза");
  await page.evaluate(()=>reply({type:"error",error:"sensitive-model-detail"}));
  await expect(go).toHaveText("Повторить");
  await stop.click();
  await expect(summary).toContainText("Не удалось загрузить распознавание. Обнови страницу.");
  await expect(page.locator("body")).not.toContainText("sensitive-model-detail");
  await expect(page.locator("#session-count")).toHaveText("0");

  await go.click();
  await expect(go).toHaveText("Пауза");
  await page.evaluate(()=>move({still:true,leave:false}));
  await stop.click();
  await expect(summary).toContainText("Движение не подтверждено.");
  await expect(summary).not.toContainText("Не удалось загрузить");
  await expect(summary).not.toContainText("Держи плечи");
  await expect(page.locator("#session-count")).toHaveText("1");
});

test("direction cue, incomplete body, retry and a forward reach share one journal",async({page})=>{
  await page.setViewportSize({width:320,height:568});
  await fixture(page);
  const go=page.locator("#primary-action"), end=page.locator("#stop-camera");
  const status=page.locator("#practice-status");
  await go.click();
  await expect(go).toHaveText("Пауза");
  await page.evaluate(()=>move({leave:false,missingHip:true}));
  await expect(status).toContainText("оба плеча и бёдра");
  await page.evaluate(()=>move({leave:false,sideways:true}));
  await expect(status).toContainText("прямо вперёд");
  await expect(end).toBeInViewport({ratio:1});
  await expect(page.locator("#live-count")).toHaveText("0");
  await end.click();
  await expect(page.locator("#practice-summary")).toContainText("прямо вперёд");
  await go.click();
  await expect(go).toHaveText("Пауза");
  await page.evaluate(()=>move({leave:false,hand:16}));
  await expect(page.locator("#live-count")).toHaveText("1");
  await expect(status).not.toContainText("прямо вперёд");
  await end.click();
  await expect(page.locator("#all-movements")).toHaveText("1");
  expect(await page.evaluate(()=>activeWorkers)).toBe(0);
});

test("persistent occlusion identifies the anatomical joint and clears on recovery in RU UZ EN",async({page})=>{
  for(const [lang,width,text] of [["ru",1366,"правое запястье"],["uz",320,"O‘ng bilak"],["en",390,"right wrist"]]){
    await page.setViewportSize({width,height:width===1366?625:760});
    await fixture(page,"/?lang="+lang);
    await page.locator("#primary-action").click();
    await page.waitForFunction(()=>!!window.reply);
    const status=page.locator("#practice-status");
    await page.evaluate(()=>move({blocked:16,leave:false,stop:32}));
    await expect(status).toContainText(text);
    await expect(page.locator("#live-count")).toHaveText("0");
    await page.evaluate(()=>move({leave:false}));
    await expect(status).not.toContainText(text);
    await expect(page.locator("#live-count")).toHaveText("1");
    await page.locator("#stop-camera").click();
    expect(await page.evaluate(()=>activeWorkers)).toBe(0);
  }
});

test("15 Hz gives visible flame feedback without credit and clears on loss",async({page})=>{
  await fixture(page);
  const primary=page.locator("#primary-action");
  await primary.click();
  await expect(primary).toHaveText("Пауза");
  await page.evaluate(()=>{
    window.move({period:67,stop:36,leave:false});
    performance.now=()=>window.nextTime-67;
  });
  await expect(page.locator(".wrist-meter")).toContainText("Нужно 20 Гц для зачёта");
  await expect(page.locator("#flame-state")).toHaveText("Отклик на движение");
  await expect.poll(()=>page.locator(".fallback-flame").evaluate(el=>
    Math.abs(parseFloat(el.style.getPropertyValue("--fallback-tilt"))))).toBeGreaterThan(1);
  await expect(page.locator("#live-time")).toHaveText("0:00");
  await expect(page.locator("#live-count")).toHaveText("0");
  await expect(page.locator("#confirmation")).toBeEmpty();
  await page.evaluate(()=>{performance.now=()=>window.nextTime;window.reply({timestampMs:window.nextTime});});
  await expect(page.locator(".wrist-meter")).toContainText("Покажи руку и плечо");
  await expect(page.locator("#flame-state")).toHaveText("Пламя спокойно");
  await expect.poll(()=>page.locator(".fallback-flame").evaluate(el=>
    el.style.getPropertyValue("--fallback-tilt"))).toBe("0deg");
  await primary.click();
  await expect(page.locator(".wrist-meter")).toBeHidden();
});

test("studio shows separate wrist feedback below threshold",async({page})=>{
  await fixture(page,"/v4/?lang=en");
  await page.locator("#camera").click();
  await page.waitForFunction(()=>typeof window.reply==="function");
  await page.evaluate(()=>move({period:67,stop:36,leave:false}));
  await expect(page.locator(".wrist-meter")).toContainText("20 Hz needed");
  await expect(page.locator("#timer")).toHaveText("0:00");
  await page.locator("#camera").click();
  await expect(page.locator(".wrist-meter")).toBeHidden();
});

test("eco uses compact video on request and keeps input separate from Pose", async({page})=>{
  await page.addInitScript(()=>{
    const media=navigator.mediaDevices;
    const open=media.getUserMedia.bind(media);
    media.getUserMedia=options=>{window.requested=options;return open(options)};
  });
  await page.setViewportSize({width:1366,height:625});
  await page.goto("/?mode=eco");
  await expect(page.locator("#target-canvas")).toHaveAttribute("data-renderer-kind","fallback");
  expect(await page.evaluate(()=>window.requested)).toBeUndefined();
  const primary=page.locator("#primary-action");
  await primary.click();
  await expect(page.locator("#video-rate")).toHaveText(/^\d+$/,{timeout:25000});
  const request=await page.evaluate(()=>window.requested);
  expect(request.audio).toBe(false);
  expect(request.video.width.ideal).toBe(640);
  expect(request.video.height.ideal).toBe(360);
  await expect(page.locator("#live-rate")).toHaveText(/^\d+$/);
  await expect(page.locator("#video-rate")).toBeInViewport({ratio:1});
  await expect(page.locator(".fallback-flame")).toBeInViewport({ratio:1});
  await primary.click();
  await expect(page.locator("#video-rate")).toHaveText("—");
  await page.locator("#stop-camera").click();
  expect(await page.evaluate(()=>localStorage.getItem("svecha.original.lightweight"))).toBeNull();
});
