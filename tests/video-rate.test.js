import assert from "node:assert/strict";
import test from "node:test";
import { VideoRate } from "../src/vision/video-rate.js";
import { originalHint } from "../src/features/original-progress.js";
import { summaryHint } from "../src/response-guide.js";
import { localize } from "../src/original-language.js";

const frame = (n,t) => ({presentedFrames:n,presentationTime:t});

test("presentation count measures 30 fps even when callbacks run at 15 Hz",()=>{
  const rate = new VideoRate();
  for (let i=0;i<15;i++) rate.observe(frame(1+i*2,i*1000/15));
  assert.equal(rate.fps,null);
  rate.observe(frame(31,1000));
  assert.equal(rate.fps,30);
  for (let i=1;i<=15;i++) rate.observe(frame(31+i,1000+i*1000/15));
  assert.equal(rate.fps,15);
});

test("missing metadata, time reversal, counter restart or a stall clear the rate",()=>{
  for (const next of [undefined,{},frame(31,1001),frame(32,995),frame(33,2000),frame(1,1020)]) {
    const rate = new VideoRate();
    for(let i=0;i<=30;i++) rate.observe(frame(1+i,i*1000/30));
    assert.equal(rate.fps,30);
    rate.observe(next);
    assert.equal(rate.fps,null);
  }
});

test("slow input is distinct from slow Pose, with framing taking priority",()=>{
  const reasons=["low-frame-rate"];
  const slow=originalHint(reasons,"slow",true,15);
  assert.match(slow,/Видео ниже 20/);
  assert.equal(summaryHint(reasons,"slow",true,15),slow);
  assert.equal(new Set(["ru","uz","en"].map(lang=>localize(lang,slow))).size,3);
  for(const rate of [null,undefined,20,30]) {
    assert.equal(originalHint(reasons,"slow",false,rate),"Меньше 20 Гц. Попробуй лёгкую сцену.");
  }
  assert.equal(originalHint([...reasons,"poor-framing"],"slow",false,15),"Держи плечи, руки и корпус в кадре");
});
