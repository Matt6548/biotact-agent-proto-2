import {test,expect} from "@playwright/test";

test("Air demos use distinct 10 Hz samples without opening a camera or recording a score",async({page})=>{
  await page.addInitScript(()=>{
    window.opens=0;
    navigator.mediaDevices.getUserMedia=()=>{window.opens++;throw new Error("Unexpected camera request");};
  });
  await page.setViewportSize({width:360,height:800});
  await page.clock.install({time:new Date("2026-01-01T00:00:00Z")});
  await page.clock.pauseAt(new Date("2026-01-01T00:01:00Z"));
  await page.goto("/air/?lang=ru");
  const effect=page.locator("#effect"), peak=page.locator("#peak");
  const press=selector=>page.locator(selector).evaluate(node=>node.click());
  await press("#slow");
  await page.clock.runFor(900);
  await expect(peak).toHaveText("24");
  await expect(effect).toHaveAttribute("data-state","sway");
  await page.clock.runFor(1000);
  await expect(effect).toHaveAttribute("data-state","still");
  await press("#fast");
  await page.clock.runFor(700);
  await expect(peak).toHaveText("59");
  await expect(effect).toHaveAttribute("data-state","out");
  await expect(page.locator("#vapour")).not.toHaveAttribute("opacity","0.00");
  await page.clock.runFor(3000);
  await expect(effect).toHaveAttribute("data-state","still");
  await expect(peak).toHaveText("0");
  await press("input[value=far]");
  await press("#fast");
  await page.clock.runFor(1000);
  await expect(peak).toHaveText("41");
  await expect(effect).not.toHaveAttribute("data-state","out");
  expect(await page.evaluate(()=>[window.opens,localStorage.length,document.documentElement.scrollWidth])).toEqual([0,0,360]);
});

test("Air camera path handles sparse worker replies, relight and stop without journaling",async({page})=>{
  await page.addInitScript(()=>{
    window.Worker=class {
      postMessage({type,bitmap}) {
        bitmap?.close();
        if (type!=="init") return;
        window.reply=data=>this.onmessage({data:{type:"result",...data}});
        this.onmessage({data:{type:"ready",delegate:"CPU"}});
      }
      terminate(){ window.ended=true; }
    };
  });
  await page.goto("/air/?lang=en");
  await page.click("#camera");
  await page.waitForFunction(()=>!!window.reply);
  await expect(page.locator("#compare")).toBeHidden();
  await page.evaluate(()=>{
    const video=document.querySelector("video");
    window.streamTrack=video.srcObject.getVideoTracks()[0];
    const real=performance.now.bind(performance), end=real();
    try {
      for(let i=0;i<=16;i++) {
        const t=end-(16-i)*100;
        performance.now=()=>t;
        const landmarks=[];
        landmarks[11]={x:.64,y:.39,visibility:.99};
        landmarks[12]={x:.36,y:.39,visibility:.99};
        landmarks[15]={x:.70-.28*(1-Math.cos(Math.PI*Math.max(0,i-12)/4))/2,
          y:.39+.3*.28*video.videoWidth/video.videoHeight,visibility:.99};
        window.reply({landmarks,timestampMs:t});
      }
    } finally { performance.now=real; }
  });
  await expect(page.locator("#pose-rate")).toHaveText(/^(10|11)$/);
  await expect(page.locator("#effect")).toHaveText("Flame out");
  await page.click("#relight");
  await expect(page.locator("#effect")).toHaveText("Steady flame");
  await page.click("#camera");
  await expect(page.locator("#preview")).toBeHidden();
  expect(await page.evaluate(()=>[window.ended,window.streamTrack.readyState,
    document.querySelector("video").srcObject,localStorage.length])).toEqual([true,"ended",null,0]);
});

test("Air permission denial leaves translated controls and demo available",async({page})=>{
  await page.addInitScript(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException("Private","NotAllowedError");};
  });
  await page.setViewportSize({width:320,height:620});
  await page.goto("/air/?lang=uz");
  await page.click("#camera");
  await expect(page.locator("#hint")).toContainText("Kameraga ruxsat");
  await expect(page.locator(".practice")).toHaveAttribute("href","/?lang=uz");
  await page.click("#fast");
  await expect(page.locator("#effect")).toHaveText("Sham o‘chdi");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320);
});

test("Air can switch to the original 3D scene and back",async({page})=>{
  await page.goto("/air/?lang=en");
  await page.click("#scene");
  await expect(page.locator("#webgl canvas")).toBeVisible({timeout:18000});
  await expect(page.locator("#light")).toBeHidden();
  await page.click("#scene");
  await expect(page.locator("#webgl canvas")).toHaveCount(0);
  await expect(page.locator("#light")).toBeVisible();
});

test("optional story plays to smoke and relight, pauses, replays and enters the same language without camera",async({page})=>{
  const requests=[];
  page.on("request",r=>requests.push(r.url()));
  await page.setViewportSize({width:390,height:844});
  await page.clock.install({time:new Date("2026-01-01T00:00:00Z")});
  await page.clock.pauseAt(new Date("2026-01-01T00:01:00Z"));
  await page.goto("/legend/?lang=en");
  const click=selector=>page.locator(selector).evaluate(el=>el.click());
  await page.clock.runFor(100);
  await click("#play");
  await page.clock.fastForward(6000);
  await expect(page.locator("#caption")).toContainText("A tale");
  await click("#play");
  await page.clock.fastForward(10300);
  await expect(page.locator("#caption")).toContainText("smoke");
  await expect(page.locator("#fire")).toHaveAttribute("opacity","0.00");
  await page.clock.fastForward(5200);
  await expect(page.locator("#play")).toHaveText("Replay");
  await expect(page.locator("#fire")).toHaveAttribute("opacity","1.00");
  await click("#play");
  await page.clock.runFor(100);
  await expect(page.locator("#caption")).toContainText("A tale");
  await expect(page.locator("#join")).toHaveAttribute("href","/air/?lang=en");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
  expect(requests.some(s=>/\.task|\.wasm|pose-worker/.test(s))).toBe(false);
});

test("screen swipe works with no camera and focus mode closes with Escape",async({page})=>{
  await page.goto("/air/");
  await page.click("#focus");
  await expect(page.locator(".panel")).toBeHidden();
  await page.evaluate(()=>{
    const stage=document.querySelector(".stage");
    const real=performance.now.bind(performance), end=real();
    const emit=(type,i)=>stage.dispatchEvent(new PointerEvent(type,{pointerId:43,isPrimary:true,
      clientX:innerWidth*(.2+i*.05),clientY:innerHeight*.4,bubbles:true}));
    const capture=stage.setPointerCapture;
    try {
      stage.setPointerCapture=()=>{};
      for(let i=0;i<=12;i++){
        performance.now=()=>end-(12-i)*32;
        emit(i?"pointermove":"pointerdown",i);
      }
    }finally{performance.now=real;stage.setPointerCapture=capture;}
  });
  await expect(page.locator("#effect")).toHaveAttribute("data-state","out");
  await page.keyboard.press("Escape");
  await expect(page.locator(".panel")).toBeVisible();
  await expect(page.locator("#legend-link")).toHaveAttribute("href","/legend/?lang=ru");
  expect(await page.evaluate(()=>[document.querySelector("video").srcObject,localStorage.length])).toEqual([null,0]);
});

test("reduced motion starts paused and opt-in sound can be muted",async({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/legend/?lang=uz");
  await expect(page.locator("#play")).toHaveText("Ko‘rish");
  await page.click("#sound");
  await expect(page.locator("#sound")).toHaveAttribute("aria-pressed","true");
  await page.click("#play");
  await page.click("#sound");
  await expect(page.locator("#sound")).toHaveAttribute("aria-pressed","false");
  await page.click("#join");
  await expect(page.locator("html")).toHaveAttribute("lang","uz");
});

test("peak analysis distinguishes demonstration from input and lasts until the next attempt",async({page})=>{
  await page.clock.install({time:new Date("2026-01-01T00:00:00Z")});
  await page.clock.pauseAt(new Date("2026-01-01T00:01:00Z"));
  await page.goto("/air/?lang=ru");
  const press=selector=>page.locator(selector).evaluate(node=>node.click());
  await expect(page.locator("#fallback")).toHaveAttribute("display","none");
  await press("#observations summary");
  await press("#slow");
  await page.clock.runFor(1200);
  await expect(page.locator("#observation-source")).toHaveText("Демо · Плавный");
  await expect(page.locator("#motion-time")).toHaveText("600 мс");
  await expect(page.locator("#motion-speed")).toHaveText("1,09");
  await expect(page.locator("#motion-delay")).toHaveText("71 мс");
  await press("#fast");
  await page.clock.runFor(800);
  await expect(page.locator("#candlelit")).toHaveAttribute("opacity","0.00");
  await expect(page.locator("#motion-delay")).toHaveText("54 мс");
  await page.clock.runFor(3500);
  await expect(page.locator("#observation-source")).toHaveText("Демо · Быстрый");
  await expect(page.locator("#candlelit")).not.toHaveAttribute("opacity","0.00");
  await press("input[value=near]");
  await expect(page.locator("#motion-time")).toHaveText("—");
  expect(await page.evaluate(()=>localStorage.length)).toBe(0);
});

test("the vector fallback survives a missing wax render and the flame still responds",async({page})=>{
  await page.route(/wax-dark.*webp/,route=>route.abort());
  await page.goto("/air/?lang=uz");
  await expect(page.locator("#plates")).toHaveAttribute("visibility","hidden");
  await expect(page.locator("#fallback")).toBeVisible();
  await page.click("#fast");
  await expect(page.locator("#effect")).toHaveAttribute("data-state","out");
  await expect(page.locator("#fallback")).toBeVisible();
});

test("3D school changes viewpoint while paused and recovers to painting on GPU loss",async({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      const ctx=get.call(this,type,...args);
      if(type==="webgl2" && ctx)window.stageGL=ctx;
      return ctx;
    };
  });
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto("/legend/?lang=ru");
  const film=page.locator("#film");
  await expect(film).toHaveAttribute("data-stage","3d");
  await expect(page.locator("#play")).toHaveText("Смотреть");
  for(const [width,height] of [[1440,900],[1366,625],[390,844],[360,740],[320,640]]) {
    await page.setViewportSize({width,height});
    await page.waitForFunction(()=>document.querySelector("canvas").clientWidth===innerWidth);
    const positions=[];
    for(const angle of [-13,13]){
      const position=await page.evaluate(angle=>{
        const input=document.getElementById("yaw");
        input.value=angle;
        input.dispatchEvent(new Event("input"));
        const prop=document.querySelector("#prop").getBoundingClientRect();
        const box=document.querySelector("#film").getBoundingClientRect();
        return [(prop.x+.496*prop.width)/innerWidth,(prop.y+.4375*prop.height-box.y)/box.height,
          document.documentElement.scrollWidth];
      },angle);
      expect(position[0]).toBeGreaterThan(.5);
      expect(position[0]).toBeLessThan(.94);
      expect(position[1]).toBeGreaterThan(.22);
      expect(position[1]).toBeLessThan(.72);
      expect(position[2]).toBe(width);
      positions.push(position[0]);
    }
    expect(Math.abs(positions[0]-positions[1])).toBeGreaterThan(.001);
  }
  await page.click("#dimension");
  await expect(film).toHaveAttribute("data-stage","painting");
  await expect(page.locator("#yaw")).toBeHidden();
  await page.click("#dimension");
  await expect(film).toHaveAttribute("data-stage","3d");
  await page.evaluate(()=>window.stageGL.getExtension("WEBGL_lose_context").loseContext());
  await expect(film).toHaveAttribute("data-stage","painting");
  await expect(page.locator("#yaw")).toBeHidden();
  await expect(page.locator("#fire")).toBeVisible();
  expect(errors).toEqual([]);
});

test("10 Hz wrist overlay mirrors fresh samples, diagnoses a missing elbow and clears gaps and stop",async({page})=>{
  await page.addInitScript(()=>{
    window.Worker=class {
      postMessage({type,bitmap}) {
        bitmap?.close();
        if(type!=="init")return;
        window.sendSample=data=>this.onmessage({data:{type:"result",...data}});
        this.onmessage({data:{type:"ready",delegate:"CPU"}});
      }
      terminate(){window.stopped=true;}
    };
  });
  await page.goto("/air/?lang=ru");
  await page.click("#camera");
  await page.waitForFunction(()=>!!window.sendSample);
  const result=await page.evaluate(()=>{
    const original=performance.now.bind(performance);
    const end=original();
    const hint=()=>document.getElementById("hint").textContent;
    const ring=document.querySelector("#wrists i");
    const packet=(t,dx,elbow)=>{
      performance.now=()=>t;
      const landmarks=[],worldLandmarks=[];
      for(const [i,x,y,z] of [[11,.2,0,0],[12,-.2,0,0],[13,.2+dx/2,.31,.01],[15,.2+dx,.12,-.12]]){
        landmarks[i]={x:.5+x*.5,y:.32+y*.8,visibility:i===13&&!elbow ? .4 : 1};
        worldLandmarks[i]={x,y,z};
      }
      window.sendSample({timestampMs:t-15,landmarks,worldLandmarks});
    };
    try {
      for(let i=0;i<12;i++)packet(end-1300+i*100,.08,false);
      const before=hint();
      packet(end-100,.08,true);
      packet(end,-.02,true);
      return [before,hint(),ring.hidden,ring.style.left,ring.hasAttribute("data-supported")];
    } finally {performance.now=original;}
  });
  expect(result).toEqual(["Вижу кисть. Покажи и локоть, затем сделай широкий взмах.",
    "Кадры редкие. Проведи кистью поперёк груди за полсекунды.",false,"41%",true]);
  await expect(page.locator("#peak")).toHaveText("14");
  await expect(page.locator("#wrists")).toBeHidden();
  await expect(page.locator("#wrists i").first()).not.toHaveAttribute("style",/.+/);
  await expect(page.locator("#effect")).not.toHaveAttribute("data-state","out");
  await page.click("#camera");
  expect(await page.evaluate(()=>[window.stopped,localStorage.length])).toEqual([true,0]);
});

test("quarter-speed punch, pause and direct seeks share the same wick and never start Pose",async({page})=>{
  const errors=[],requests=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("request",r=>requests.push(r.url()));
  await page.setViewportSize({width:320,height:640});
  await page.clock.install({time:new Date("2026-01-01T00:00:00Z")});
  await page.clock.pauseAt(new Date("2026-01-01T00:01:00Z"));
  await page.goto("/legend/?lang=ru");
  const press=id=>page.locator("#"+id).evaluate(node=>node.click());
  const seek=seconds=>page.locator("#seek").evaluate((n,t)=>{
    n.value=t;
    n.dispatchEvent(new Event("input"));
  },seconds);
  await press("review");
  await expect(page.locator("#review")).toHaveAttribute("aria-pressed","true");
  await expect(page.locator("#caption")).toContainText("веса");
  await page.clock.fastForward(1800);
  await expect(page.locator("#seek")).toHaveValue("9.4");
  await expect(page.locator("#fire")).toHaveAttribute("opacity","1.00");
  await press("play");
  await page.clock.fastForward(2400);
  await expect(page.locator("#seek")).toHaveValue("9.4");
  await press("play");
  await page.clock.fastForward(1200);
  await expect(page.locator("#fire")).toHaveAttribute("opacity","0.00");
  await expect(page.locator("#vapour")).not.toHaveAttribute("opacity","0.00");
  await page.clock.fastForward(2800);
  await expect(page.locator("#review")).toHaveAttribute("aria-pressed","false");
  await expect(page.locator("#play")).toHaveText("Смотреть");
  await press("review");
  await seek(7.9);
  await expect(page.locator("#review")).toHaveAttribute("aria-pressed","false");
  if(await page.locator("#film").getAttribute("data-stage")==="3d"){
    await expect(page.locator("#prop")).toBeHidden();
    await press("dimension");
    await expect(page.locator("#prop")).toBeVisible();
  }
  for(const [at,opacity] of [[9.75,"0.00"],[5.1,"1.00"],[13.5,"1.00"],[9.75,"0.00"]]){
    await seek(at);
    await expect(page.locator("#fire")).toHaveAttribute("opacity",opacity);
  }
  expect(await page.evaluate(()=>[document.documentElement.scrollWidth,localStorage.length])).toEqual([320,0]);
  expect(requests.some(s=>/\.task|\.wasm|pose-worker/.test(s))).toBe(false);
  expect(errors).toEqual([]);
});

test("ink chapter is opt-in, seekable, translated, camera-free and linked to practice",async({page})=>{
  const external=[],errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("request",r=>{if(!r.url().startsWith("http://127.0.0.1:4173/"))external.push(r.url());});
  await page.setViewportSize({width:320,height:640});
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/air/?lang=uz");
  await expect(page.locator("#ink-link")).toHaveAttribute("href","/ink/?lang=uz");
  expect((await page.evaluate(()=>performance.getEntriesByType("resource").filter(e=>e.name.includes("/hall-")).length))).toBe(0);
  await page.click("#ink-link");
  await page.waitForSelector("body[data-ready=yes]");
  await expect(page.locator("#watch")).toHaveText("Ko‘rish");
  await expect(page.locator("#text")).toContainText("Qolgan");
  await page.selectOption("#lang","en");
  await page.click("#study");
  await expect(page.locator("#study")).toHaveAttribute("aria-pressed","true");
  await page.locator("#time").fill("18");
  await expect(page.locator("#study")).toHaveAttribute("aria-pressed","false");
  await expect(page.locator("#text")).toContainText("stop");
  await page.locator("#time").fill("3.75");
  await expect(page.locator("#text")).toContainText("river");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320);
  await page.click("#join");
  await expect(page.locator("html")).toHaveAttribute("lang","en");
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});

test("scripted pointer sweeps in both directions exercise the wick separately from movie time",async({page})=>{
  await page.setViewportSize({width:1366,height:625});
  await page.goto("/ink/?lang=ru");
  await page.waitForSelector("body[data-ready=yes]");
  await page.click("#try");
  const layer=page.locator("canvas");
  await expect(layer).toHaveAttribute("data-wick","lit");
  const sweep=async(reverse,ms)=>page.evaluate(([reverse,ms])=>{
    const c=document.querySelector("canvas"),r=c.getBoundingClientRect();
    const ts=performance.now();
    const capture=c.setPointerCapture,clock=performance.now;
    c.setPointerCapture=()=>{};
    try{
      for(let i=0;i<=12;i++) {
        const x=reverse ? .97-i*.05 : .37+i*.05;
        const ev=new PointerEvent(i?"pointermove":"pointerdown",{pointerId:4,isPrimary:true,
          clientX:r.left+x*r.width,clientY:r.top+.5*r.height});
        // The synthetic device and its receiver advance together.
        performance.now=()=>ts-ms+i*ms/12;
        Object.defineProperty(ev,"timeStamp",{value:performance.now()});
        c.dispatchEvent(ev);
      }
      c.dispatchEvent(new PointerEvent("pointerup",{pointerId:4}));
    } finally {c.setPointerCapture=capture;performance.now=clock;}
  },[reverse,ms]);
  await sweep(false,1200);
  await expect(layer).toHaveAttribute("data-wick","lean");
  await expect(layer).toHaveAttribute("data-wick","lit");
  for(const reverse of [false,true]){
    await sweep(reverse,265);
    await expect(layer).toHaveAttribute("data-wick","out");
    if(!reverse)await page.click("#try");
    await expect(layer).toHaveAttribute("data-wick","lit",{timeout:5000});
  }
  await page.click("#watch");
  await expect(page.locator("#watch")).toHaveText("Пауза");
  await expect(layer).not.toHaveAttribute("data-wick","out");
  expect(await page.evaluate(()=>localStorage.length)).toBe(0);
});

test("Poise shows both passes, slow return and practice without camera",async({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.addInitScript(()=>{
    window.opens=0;
    window.selfCopies=0;
    const context=CanvasRenderingContext2D.prototype,draw=context.drawImage;
    context.drawImage=function(source,...args){
      if(source===this.canvas)window.selfCopies++;
      return draw.call(this,source,...args);
    };
    navigator.mediaDevices.getUserMedia=()=>{window.opens++;throw Error("unexpected");};
  });
  await page.goto("/still/?lang=ru");
  await expect(page.locator("body")).toHaveAttribute("data-ready","yes");
  const seek=async(t,state)=>{
    await page.locator("#time").fill(t);
    await expect(page.locator("canvas")).toHaveAttribute("data-flame",state);
  };
  await seek("3.2","lean");await seek("6.45","out");await seek("9.26","relight");await seek("10","lit");
  expect(await page.evaluate(()=>window.selfCopies)).toBe(0);
  await page.click("#view");
  await expect(page.locator("body")).toHaveAttribute("data-view","close");
  await page.click("#study");
  await expect(page.locator("#study")).toHaveAttribute("aria-pressed","true");
  await page.click("#watch");
  await expect(page.locator("#watch")).toHaveText("Смотреть");
  await page.selectOption("#lang","uz");
  await expect(page.locator("#join")).toHaveText("Mashq");
  expect(await page.evaluate(()=>window.opens)).toBe(0);
  await page.click("#join");await page.click("#still-link");
  await expect(page.locator("html")).toHaveAttribute("lang","uz");
  await page.selectOption("#lang","en");
  await expect(page.locator("#story")).toHaveAttribute("href","/ink/?lang=en");
  await page.click("#story");await expect(page.locator("html")).toHaveAttribute("lang","en");
});

test("After the rain stays separate from practice and pauses on exit",async({page})=>{
  const assets=[];
  page.on("request",r=>assets.push(r.url()));
  await page.setViewportSize({width:320,height:640});
  await page.goto("/air/?lang=uz");
  expect(assets.filter(x=>/after-rain|monsoon/.test(x))).toEqual([]);
  await page.click("#rain");
  await expect(page.locator("#monsoon")).toBeVisible();
  expect(assets.some(x=>x.includes("after-rain"))).toBe(false);
  await page.click("#film");
  await expect(page.locator("#cinema")).toBeVisible();
  await page.click("#half");
  await page.waitForFunction(()=>document.querySelector("#take").currentTime>3.06);
  expect(await page.locator("#take").evaluate(v=>[v.playbackRate,v.muted])).toEqual([.5,true]);
  await page.click("#return");
  await expect(page.locator("#cinema")).toBeHidden();
  await expect(page.locator("#take")).toHaveJSProperty("paused",true);
  expect(await page.evaluate(()=>[document.documentElement.lang,document.documentElement.scrollWidth,
    document.querySelector("#preview video").srcObject,localStorage.length])).toEqual(["uz",320,null,0]);
  await page.click("#fast");
  await expect(page.locator("#effect")).toHaveAttribute("data-state","out");
  await page.click("#rain");
  await expect(page.locator("#light")).toBeVisible();
  await expect(page.locator("#effect")).toHaveAttribute("data-state","out");
  await page.click("#relight");
  await expect(page.locator("#effect")).toHaveAttribute("data-state","still");
});

test("Rain direct link, reduced motion and a missing backdrop leave practice usable",async({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.route("**/*monsoon*.webp",route=>route.abort());
  await page.goto("/air/?scene=rain&film=1&lang=en");
  await expect(page.locator("#take")).toHaveJSProperty("paused",true);
  await expect(page.locator("#rain")).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(page.locator("#light")).toBeVisible();
  await page.click("#slow");
  await expect(page.locator("#effect")).toHaveAttribute("data-state","sway");
  await expect(page.locator("#peak")).toHaveText("24");
});

test("Air keeps observing wrists during smoke without carrying a gesture through relight",async({page})=>{
  await page.addInitScript(()=>{
    window.Worker=class {
      postMessage({type,bitmap}) {
        bitmap?.close();
        if (type!=="init")return;
        window.packet=(t,x,right=false,delay=15)=>{
          const landmarks=[];
          landmarks[11]={x:.64,y:.39,visibility:1};
          landmarks[12]={x:.36,y:.39,visibility:1};
          if(x!==null)landmarks[right?16:15]={x,y:.39+.3*.28*16/9,visibility:.65};
          this.onmessage({data:{type:"result",landmarks,timestampMs:t-delay}});
        };
        this.onmessage({data:{type:"ready",delegate:"CPU"}});
      }
      terminate(){window.ended=true;}
    };
  });
  await page.setViewportSize({width:360,height:740});
  await page.goto("/air/?scene=rain&lang=ru");
  await expect(page.locator("#still-link")).toHaveText("Мера · 11 с");
  await page.click("#camera");
  await page.waitForFunction(()=>!!window.packet);
  await page.evaluate(()=>{
    const clock=performance.now.bind(performance),end=clock();
    try{
      for(let i=0;i<=16;i++){
        const t=end-1600+i*100;
        performance.now=()=>t;
        window.packet(t,.70-.28*(1-Math.cos(Math.PI*Math.max(0,i-12)/4))/2);
      }
    }finally{performance.now=clock;}
  });
  await expect(page.locator("#effect")).toHaveAttribute("data-state","out");
  const peak=await page.locator("#peak").textContent();
  // Test a freshly visible opposite hand while the wick is out.
  const rings=await page.evaluate(()=>{
    window.packet(performance.now(),.32,true);
    return Array.from(document.querySelectorAll("#wrists i"),r=>r.hidden);
  });
  expect(rings).toEqual([true,false]);
  await expect(page.locator("#hint")).toContainText("Огонь скоро вернётся");
  await expect(page.locator("#peak")).toHaveText(peak);
  await page.evaluate(()=>{
    document.getElementById("relight").click();
    window.packet(performance.now(),.68,true,100);
  });
  await expect(page.locator("#effect")).toHaveAttribute("data-state","still");
  await expect(page.locator("#peak")).toHaveText("0");
  await page.click("#camera");
  await expect(page.locator("#signal")).toBeHidden();
  expect(await page.evaluate(()=>[window.ended,document.querySelector("#usable").textContent,
    document.querySelector("#p95").textContent,localStorage.length])).toEqual([true,"—","—",0]);
});

test("Air distinguishes replies from usable wrists, expires a stall and resets on stop",async({page})=>{
  await page.addInitScript(()=>{
    window.Worker=class{
      postMessage({type,bitmap}){
        bitmap?.close();
        if(type!=="init")return;
        window.signalBatch=()=>{
          const clock=performance.now.bind(performance),end=clock();
          try{
            for(let i=0;i<=20;i++){
              const landmarks=[];
              landmarks[11]={x:.64,y:.39,visibility:1};
              landmarks[12]={x:.36,y:.39,visibility:1};
              landmarks[15]={x:.69,y:.48,visibility:i>15?.65:.64};
              landmarks[16]={x:.32,y:.48,visibility:i>18?.99:.2};
              const now=end-1000+50*i;
              performance.now=()=>now;
              this.onmessage({data:{type:"result",timestampMs:now-29,landmarks}});
            }
          }finally{performance.now=clock;}
        };
        this.onmessage({data:{type:"ready",delegate:"CPU"}});
      }
      terminate(){}
    };
  });
  await page.goto("/air/?lang=en");
  await expect(page.locator("#signal")).toBeHidden();
  await page.click("#camera");
  await page.waitForFunction(()=>!!window.signalBatch);
  await page.locator("#signal summary").click();
  const observed=await page.evaluate(()=>{
    window.signalBatch();
    return ["pose-rate","usable","left-rate","right-rate","p95","hint"].map(id=>document.getElementById(id).textContent);
  });
  expect(observed.slice(0,5)).toEqual(["20","5 / 20","5 / 20","2 / 20","29 ms"]);
  expect(observed[5]).toContain("dropping out");
  await expect(page.locator("#pose-rate")).toHaveText("0");
  await expect(page.locator("#p95")).toHaveText("—");
  await expect(page.locator("#usable")).toHaveText("—");
  await page.click("#camera");
  await expect(page.locator("#signal")).not.toHaveAttribute("open","");
});

test("a half-speed film cannot replay a pending demo into free practice",async({page})=>{
  await page.goto("/air/?lang=uz");
  await expect(page.locator("#still-link")).toHaveText("Me’yor · 11 s");
  await page.evaluate(()=>{
    for(const id of ["fast","film","half"])document.getElementById(id).click();
  });
  await page.waitForFunction(()=>document.querySelector("#take").currentTime>3.52);
  await page.click("#return");
  await expect(page.locator("#monsoon")).toBeVisible();
  await expect(page.locator("#source")).toHaveText("Kamerasiz");
  await expect(page.locator("#effect")).toHaveAttribute("data-state","still");
  await expect(page.locator("#peak")).toHaveText("0");
});

test("Air first screen fits the action and keeps the wick fixed while reading details",async({page})=>{
  for(const [width,height,lang] of [[320,640,"uz"],[360,740,"en"],[390,844,"ru"],[1366,625,"ru"],[1440,900,"ru"]]){
    await page.setViewportSize({width,height});
    await page.goto("/air/?scene=rain&lang="+lang);
    await expect(page.locator("#monsoon")).toBeVisible();
    const layout=()=>page.evaluate(()=>[".stage","#fast","#camera"].map(s=>{
      const r=document.querySelector(s).getBoundingClientRect();
      return [r.width,r.height,r.bottom];
    }));
    const before=await layout();
    expect(before.every(r=>r[2]<=height)).toBe(true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    await expect(page.locator("#relight")).toBeHidden();
    await page.locator("#observations summary").evaluate(e=>e.click());
    expect((await layout())[0]).toEqual(before[0]);
    await expect(page.locator("#input-tip")).not.toBeEmpty();
  }
});

test("Air distinguishes a demo from a player's gentle and fast swipes on the same wick",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.clock.install({time:new Date("2026-01-01T00:00:00Z")});
  await page.clock.pauseAt(new Date("2026-01-01T00:01:00Z"));
  await page.goto("/air/?lang=ru");
  const tip=page.locator("#input-tip");
  const press=selector=>page.locator(selector).evaluate(e=>e.click());
  await press("#fast");
  await page.clock.runFor(3700);
  await expect(tip).toContainText("Демо");
  const swipe=async (steps,reverse=false)=>{
    await page.evaluate(()=>{
      const stage=document.querySelector(".stage");
      stage.setPointerCapture=()=>{};
      window.drag=(type,x)=>{
        const r=stage.getBoundingClientRect();
        stage.dispatchEvent(new PointerEvent(type,{pointerId:17,isPrimary:true,
          clientX:r.left+x*r.width,clientY:r.top+.4*r.height,bubbles:true}));
      };
    });
    for(let i=0;i<=steps;i++){
      if(i)await page.clock.runFor(50);
      await page.evaluate(([i,x])=>window.drag(i?"pointermove":"pointerdown",x),[i,reverse ? .8-.6*i/steps : .2+.6*i/steps]);
    }
    await page.evaluate(()=>window.drag("pointerup",.5));
    await page.clock.runFor(400);
  };
  await swipe(18);
  await expect(tip).toContainText("качнулось");
  await expect(page.locator("#relight")).toBeHidden();
  await swipe(7,true);
  await expect(tip).toContainText("Оба взмаха");
  await expect(page.locator("#effect")).toHaveAttribute("data-state","out");
  await expect(page.locator("#relight")).toBeVisible();
  await page.clock.runFor(3100);
  await expect(page.locator("#relight")).toBeHidden();
  await expect(tip).toContainText("Оба взмаха");
  expect(await page.evaluate(()=>[localStorage.length,document.querySelector("#preview video").srcObject])).toEqual([0,null]);
});

test("Air welcome waits for a gesture, login ends camera and worker, guide can be replayed",async({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.setViewportSize({width:320,height:640});
  await page.addInitScript(()=>{
    const media=navigator.mediaDevices, open=media.getUserMedia.bind(media);
    window.opens=0;
    media.getUserMedia=async opts=>{
      window.opens++;
      const stream=await open(opts);
      window.track=stream.getVideoTracks()[0];
      return stream;
    };
    window.Worker=class{
      postMessage({type,bitmap}){
        bitmap?.close();
        if(type==="init"){window.started=true;this.onmessage({data:{type:"ready",delegate:"CPU"}});}
      }
      terminate(){window.terminated=true;}
    };
  });
  await page.route("**/api/account",route=>route.fulfill({status:503,json:{ok:false}}));
  await page.goto("/air/?intro=1&scene=rain&lang=ru");
  await expect(page.locator("#welcome")).toBeVisible();
  await expect(page.locator("#begin-camera")).toBeInViewport();
  expect(await page.evaluate(()=>[window.opens,document.querySelector("#trailer").paused])).toEqual([0,true]);
  await page.click("#begin-camera");
  await page.waitForFunction(()=>window.started);
  expect(await page.evaluate(()=>[window.opens,window.track.readyState])).toEqual([1,"live"]);
  await page.click("#account");
  await expect(page.locator("#auth-msg")).toContainText("временно недоступен");
  expect(await page.evaluate(()=>[window.terminated,window.track.readyState])).toEqual([true,"ended"]);
  await page.click("#dismiss");
  await page.click("#guide");
  await expect(page.locator("#welcome")).toBeVisible();
  expect(await page.evaluate(()=>window.opens)).toBe(1);
});

test("Air welcome passwordless profile handles invalid code, clears inputs and signs out",async({page})=>{
  const actions=[];
  await page.route("**/api/account",async route=>{
    const {action,otp}=route.request().postDataJSON();
    actions.push(action);
    const bad=action==="verify"&&otp!=="123456";
    await route.fulfill({status:bad?401:200,json:{ok:!bad,profile:!bad&&action==="verify"?"a".repeat(32):null}});
  });
  await page.goto("/air/?intro=1&lang=en");
  await page.click("#account");
  await page.fill("#identity","guest@example.invalid");
  await page.click("#confirm");
  expect(actions).toEqual(["session"]);
  await page.check("#adult");
  await page.click("#confirm");
  await page.fill("#code","111111");
  await page.click("#confirm");
  await expect(page.locator("#auth-msg")).toContainText("Invalid");
  await page.fill("#code","123456");
  await page.click("#confirm");
  await expect(page.locator("#elapsed")).toHaveText("Time in view · 0:00");
  await expect(page.locator("#identity")).toHaveValue("");
  await expect(page.locator("#code")).toHaveValue("");
  await page.click("#logout");
  await expect(page.locator("#login")).toBeHidden();
  await expect(page.locator("#welcome")).toBeVisible();
  expect(actions).toEqual(["session","request","verify","verify","logout"]);
  expect(await page.evaluate(()=>localStorage.length+sessionStorage.length)).toBe(0);
});

test("Air shows only fresh, independently visible arms and erases stale elbow offsets",async({page})=>{
  await page.addInitScript(()=>{
    window.Worker=class {
      postMessage({type,bitmap}){
        bitmap?.close();
        if(type!=="init")return;
        window.samplePacket=data=>this.onmessage({data:{type:"result",...data}});
        this.onmessage({data:{type:"ready",delegate:"CPU"}});
      }
      terminate(){}
    };
  });
  await page.goto("/air/?lang=ru");
  await page.click("#camera");
  await page.waitForFunction(()=>!!window.samplePacket);
  const seen=await page.evaluate(()=>{
    const now=performance.now(),arms=document.querySelectorAll("#wrists i");
    const label=document.getElementById("hand-side");
    const frame=(dt,a,b)=>{
      const landmarks=[],worldLandmarks=[];
      for(const [i,x,y] of [[11,.2,0],[12,-.2,0],[13,.23,.26],[14,-.23,.26],[15,.16,.1],[16,-.16,.1]]){
        landmarks[i]={x:.5+x/2,y:.3+y,visibility:i===15?a:i===16?b:1};
        worldLandmarks[i]={x,y,z:0};
      }
      window.samplePacket({timestampMs:now-dt,landmarks,worldLandmarks});
      return [label.hidden?null:label.textContent,...Array.from(arms,i=>!!i.style.getPropertyValue("--elbow-x"))];
    };
    return [frame(135,1,.64),frame(90,1,1),frame(30,.64,1),frame(215,1,1)];
  });
  expect(seen).toEqual([["Левая кисть",true,false],["Обе кисти",true,true],["Правая кисть",false,true],[null,false,false]]);
});

test("Air wrist help follows the mirrored preview and clears without a phantom gust",async({page})=>{
  await page.addInitScript(()=>{
    window.Worker=class {
      postMessage({type,bitmap}){
        bitmap?.close();
        if(type!=="init")return;
        window.inject=data=>this.onmessage({data:{type:"result",...data}});
        this.onmessage({data:{type:"ready",delegate:"CPU"}});
      }
      terminate(){}
    };
  });
  await page.goto("/air/?lang=en");
  await page.click("#camera");
  await page.waitForFunction(()=>!!window.inject);
  const hints=await page.evaluate(()=>{
    const real=performance.now.bind(performance),end=real();
    try{
      return [.94,null,null,.1,null,null,.55].map((x,i)=>{
        const t=end-600+100*i;
        performance.now=()=>t;
        const landmarks=[];
        for(const [index,u] of [[11,.64],[12,.36],[15,x]])
          if(u!==null)landmarks[index]={x:u,y:.46,visibility:1};
        window.inject({timestampMs:t,landmarks});
        return [document.querySelector("#hint").textContent,document.querySelector("#wrists").hidden];
      });
    }finally{performance.now=real;}
  });
  expect(hints[1]).toEqual(["Show one hand at chest height.",true]);
  expect(hints[2]).toEqual(["Move your hand right, toward the centre.",true]);
  expect(hints[5]).toEqual(["Move your hand left, toward the centre.",true]);
  expect(hints[6][1]).toBe(false);
  expect(hints[6][0]).not.toContain("centre");
  await expect(page.locator("#peak")).toHaveText("0");
  await page.click("#camera");
  await expect(page.locator("#hint")).toBeHidden();
});

test("SVECHA arcade has only title text, three separate flames and replay across rotation",async({page})=>{
  const external=[];
  page.on("request",r=>{
    const u=new URL(r.url());
    if(u.origin!=="http://127.0.0.1:4173"||u.pathname.startsWith("/api/"))external.push(u.pathname);
  });
  await page.addInitScript(()=>{
    window.cameraRequests=0;
    navigator.mediaDevices.getUserMedia=async()=>{window.cameraRequests++;throw Error("camera");};
  });
  await page.goto("/arcade/");
  const progress=page.locator("#progress"),stage=page.locator("main");
  await expect(page.locator("#wax svg")).toBeVisible();
  await page.mouse.click(145,205);
  await expect(progress).toHaveAttribute("aria-valuenow","0");
  for(const [i,[width,height]] of [[320,640],[680,320],[1366,625]].entries()){
    await page.setViewportSize({width,height});
    await expect(stage).not.toHaveAttribute("data-out","");
    await expect.poll(()=>page.evaluate(()=>document.body.innerText.trim())).toBe("SVECHA");
    await page.keyboard.press(i===1?"ArrowLeft":"ArrowRight");
    await expect(progress).toHaveAttribute("aria-valuenow",String(i+1));
    await expect(stage).toHaveAttribute("data-out","");
  }
  await page.click("#again");
  await expect(progress).toHaveAttribute("aria-valuenow","0");
  await expect(stage).not.toHaveAttribute("data-out","");
  expect(await page.evaluate(()=>window.cameraRequests)).toBe(0);
  expect(external).toEqual([]);
});

test("Arcade pilot requires explicit start and records a separate keyboard run",async({page})=>{
  const external=[];
  page.on("request",r=>{const u=new URL(r.url());if(u.origin!=="http://127.0.0.1:4173"||u.pathname.startsWith("/api/"))external.push(u.pathname);});
  await page.goto("/arcade/");
  await expect(page.locator("#pilot-ui")).toHaveCount(0);
  expect(await page.evaluate(()=>localStorage.length)).toBe(0);
  await page.goto("/arcade/?pilot=1&lang=en");
  await page.click("#pilot-toggle");
  await expect(page.locator("#pilot-panel")).toBeVisible();
  expect(await page.evaluate(()=>localStorage.length)).toBe(0);
  await page.click("#pilot-start");
  await expect(page.locator("#pilot-panel")).toBeHidden();
  for(let i=1;i<=3;i++){
    await expect(page.locator("main")).not.toHaveAttribute("data-out","");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#progress")).toHaveAttribute("aria-valuenow",String(i));
  }
  const key="svecha.arcade.pilot.v1";
  const row=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).runs[0],key);
  expect(row).toMatchObject({input:"keyboard",outcome:"complete",candles:3,attempts:3});
  expect(row.firstResponseMs).toBeGreaterThanOrEqual(0);
  expect(row.firstOutMs).toBeGreaterThanOrEqual(row.firstResponseMs);
  await page.click("#again");
  await expect(page.locator("#progress")).toHaveAttribute("aria-valuenow","0");
  await page.click("#pilot-toggle");
  await page.click("#pilot-stop");
  await expect(page.locator("#pilot-stats")).toContainText("Runs: 2");
  await expect(page.locator("#pilot-stats")).toContainText("Pointer response ≤60 s: 0/0");
  const [download]=await Promise.all([page.waitForEvent("download"),page.click("#pilot-download")]);
  expect(download.suggestedFilename()).toBe("svecha-pilot.json");
  expect(external).toEqual([]);
});

test("Arcade pilot opt-in is isolated, counts incomplete pointer runs and can clear local results",async({page})=>{
  await page.setViewportSize({width:320,height:640});
  await page.goto("/arcade/?pilot=1&lang=ru");
  await page.click("#pilot-toggle");
  await expect(page.locator("#pilot-start")).toBeInViewport();
  await page.click("#pilot-start");
  await page.mouse.click(150,245);
  await page.click("#pilot-toggle");
  await page.click("#pilot-stop");
  const key="svecha.arcade.pilot.v1";
  const data=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  expect(data.runs).toHaveLength(1);
  expect(data.runs[0]).toMatchObject({input:"pointer",outcome:"stopped",candles:0,attempts:1,firstResponseMs:null,firstOutMs:null});
  page.once("dialog",d=>d.accept());
  await page.click("#pilot-clear");
  expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBeNull();
  await page.goto("/arcade/?pilot=1&lang=uz");
  await expect(page.locator("#pilot-toggle")).toHaveText("Sinov mashg‘uloti");
  await page.goto("/arcade/");
  await expect(page.locator("#pilot-ui")).toHaveCount(0);
});

test("Arcade preserves a normalized keyboard sweep across viewport resize",async({page})=>{
  await page.goto("/arcade/");
  await expect(page.locator("#wax svg")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await page.setViewportSize({width:390,height:844});
  await expect(page.locator("#progress")).toHaveAttribute("aria-valuenow","1");
});

test("Air identifies stale responses separately and clears feedback on exit",async({page})=>{
  await page.addInitScript(()=>{
    window.Worker=class{
      postMessage({type,bitmap}){
        bitmap?.close();
        if(type!=="init")return;
        window.deliver=()=>{
          const clock=performance.now.bind(performance),end=clock();
          try{
            for(let i=0;i<=20;i++){
              const t=end-1000+50*i;
              performance.now=()=>t;
              this.onmessage({data:{type:"result",timestampMs:t-210,landmarks:[]}});
            }
            return ["usable-hz","late-rate","elbow-rate","hint"].map(id=>document.getElementById(id).textContent);
          }finally{performance.now=clock;}
        };
        this.onmessage({data:{type:"ready",delegate:"CPU"}});
      }
      terminate(){}
    };
  });
  await page.goto("/air/?lang=en");
  await page.click("#camera");
  await page.waitForFunction(()=>!!window.deliver);
  const stats=await page.evaluate(()=>window.deliver());
  expect(stats.slice(0,3)).toEqual(["0","20 / 20","0 / 20"]);
  expect(stats[3]).toContain("late or repeated");
  await page.click("#camera");
  await expect(page.locator("#late-rate")).toHaveText("—");
});

for(const [language,width,label] of [["ru",320,"Удалить аккаунт"],["uz",390,"Hisobni o‘chirish"],["en",1366,"Delete account"]]){
  test("Air · account removal requires a separate code · "+language,async({page})=>{
    const profile="d".repeat(32),key="svecha.practice.v1."+profile;
    const posted=[];
    await page.setViewportSize({width,height:680});
    await page.route("**/api/account",route=>{
      const payload=route.request().postDataJSON();
      posted.push(payload);
      return route.fulfill({json:payload.action==="session"?{ok:true,profile}:
        payload.action==="remove"?{ok:true,removed:true}:{ok:true}});
    });
    await page.goto("/air/?intro=1&lang="+language);
    await page.evaluate(k=>localStorage.setItem(k,"2000"),key);
    await page.click("#account");
    const remove=page.locator("#remove-account");
    await expect(remove).toHaveText(label);
    await expect(remove).toBeVisible();
    page.once("dialog",d=>d.dismiss());
    await remove.click();
    expect(posted).toEqual([{action:"session"}]);
    page.once("dialog",d=>d.accept());
    await remove.click();
    await expect(page.locator("#code")).toBeVisible();
    await expect(page.locator("#identity")).toBeHidden();
    await expect(page.locator("#confirm")).toHaveText(label);
    expect(await page.locator("#login").evaluate(d=>d.scrollWidth<=d.clientWidth)).toBe(true);
    await page.fill("#code","012345");
    await page.click("#confirm");
    await expect(page.locator("#identity")).toBeVisible();
    await expect(page.locator("#auth-msg")).not.toBeEmpty();
    expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBeNull();
    expect(posted).toEqual([{action:"session"},{action:"requestRemoval"},{action:"remove",otp:"012345"}]);
  });
}
