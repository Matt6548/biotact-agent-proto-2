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
