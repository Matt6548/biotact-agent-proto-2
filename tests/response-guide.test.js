import test from "node:test";
import assert from "node:assert/strict";
import { responseText, summaryText, summaryHint } from "../src/response-guide.js";
import { OriginalProgress } from "../src/features/original-progress.js";
import { localize } from "../src/original-language.js";
import { PoseTracker } from "../src/vision/pose-tracker.js";
import { FreePracticeEngine } from "../src/features/free-practice.js";

for (const lang of ["ru","uz","en"]) {
  test("Only an accepted increment announces an achievement · "+lang,()=>{
    const t = key=>localize(lang,key);
    const state = new OriginalProgress();
    for (const [fps,age,valid,confirmed] of [
      [20,181,true,true],[19,0,true,true],[30,0,false,true],[30,0,true,false],
    ]) {
      const timestampMs=state.lastResult===null?0:state.lastResult+40;
      state.observe({timestampMs,fps,valid,confirmed},timestampMs+age);
      assert.equal(responseText(0,state.movements,true,t),"");
    }
    state.observe({timestampMs:500,fps:20,valid:true,confirmed:true},680);
    assert.equal(responseText(0,state.movements,false,t),t("Первое движение зачтено!"));
    assert.equal(responseText(1,1,true,t),"");
    assert.equal(responseText(0,3,true,t),"");
    assert.equal(responseText(2,3,true,t),t("Три отклика! Продолжай свободно."));
    assert.equal(responseText(2,3,false,t),t("Движения")+" · 3");
    assert.equal(responseText(3,4,true,t),t("Движения")+" · 4");
    const messages=summaryText({seconds:0,movements:0},t);
    assert.equal(messages.length,3);
    assert.equal(summaryText({seconds:1,movements:0},t).length,2);
    assert.equal(summaryText({seconds:1,movements:1},t).length,1);
    if (lang!=="ru") assert.doesNotMatch(messages.join(" "),/[а-яё]/i);
  });

  test("A zero result retains the observed cause without blaming framing · "+lang,()=>{
    const t = key=>localize(lang,key);
    const slow = new OriginalProgress();
    for (let now=1000; now<=6000; now+=55)
      slow.observe({timestampMs:now,fps:19,valid:false,confirmed:false},now);
    assert.equal(slow.status(6000),"slow");
    const lowRate = t(summaryHint(["low-frame-rate"],slow.status(6000)));
    const result = summaryText(slow,t,lowRate).join(" ");
    assert.ok(result.includes(t("Меньше 20 Гц. Попробуй лёгкую сцену.")));
    assert.ok(!result.includes(t("Держи плечи, руки и корпус в кадре")));
    assert.deepEqual([slow.seconds,slow.movements],[0,0]);
    assert.equal(t(summaryHint(["low-frame-rate"],"slow",true)),t("Меньше 20 Гц. Закрой лишние приложения."));
    assert.equal(t(summaryHint(["low-frame-rate"],"receiving",true)),t("Недостаточно данных для оценки частоты. Повтори попытку."));
    assert.equal(t(summaryHint(["no-pose","low-frame-rate"],"slow")),t("Встань перед камерой, чтобы были видны плечи и руки"));
    for (const [reasons,status] of [[[],"waiting"],[[],"stalled"],[["no-pose"],"receiving"],[["tracking-gap"],"receiving"]]) {
      const reason = t(summaryHint(reasons,status));
      assert.ok(reason.length);
      const text = summaryText({seconds:0,movements:0},t,reason).join(" ");
      assert.ok(text.includes(reason));
      if (lang!=="ru") assert.doesNotMatch(text,/[а-яё]/i);
    }
    // Once usable frames return, old failures must not be explained as current.
    assert.equal(summaryHint([],"receiving"),"");
    assert.equal(summaryText({seconds:2,movements:0},t)[1],t("Движение не подтверждено."));
    assert.equal(summaryText({seconds:2,movements:1},t,lowRate).length,1);
  });
}


test("A healthy short start stays uncertain while sustained low rate is diagnosed",context=>{
  let now = 1000;
  context.mock.method(performance,"now",()=>now);
  function replay(period,count) {
    const engine = new FreePracticeEngine();
    engine.start();
    const progress = new OriginalProgress();
    let last;
    const tracker = new PoseTracker({onResult(frame) {
      const {analysis,strike} = engine.onFrame(frame);
      progress.observe({timestampMs:frame.timestampMs,fps:frame.fps,
        valid:analysis.quality.ok,confirmed:!!strike},now);
      last = {fps:frame.fps,reasons:analysis.quality.reasons,status:progress.status(now)};
    }});
    const landmarks = Array(33).fill(null), worldLandmarks = Array(33).fill(null);
    for (const i of [11,12,13,14,15,16,23,24])
      landmarks[i]={x:.5,y:.5,z:0,visibility:.98};
    for(const [i,x] of [[11,-.25],[12,.25],[23,-.16],[24,.16]])
      worldLandmarks[i]={x,y:i < 20 ? .2 : .68,z:0};
    worldLandmarks[15]={x:-.25,y:.2,z:-.15};
    worldLandmarks[16]={x:.25,y:.2,z:-.15};
    for (let i=0; i<count; i++) {
      now=1000+i*period;
      tracker.handleWorkerMessage({type:"result",timestampMs:now,landmarks,worldLandmarks});
    }
    return {...last,progress};
  }

  // The first 15 healthy 30 Hz replies span only 467 ms: the rate window is not full.
  const short = replay(1000/30,15);
  assert.equal(short.fps,15);
  assert.equal(short.status,"receiving");
  assert.deepEqual(short.reasons,["low-frame-rate"]);
  // 55 ms arrivals keep the product's inclusive one-second count at 19 for over 4 s.
  const slow = replay(55,80);
  assert.equal(slow.fps,19);
  assert.equal(slow.status,"slow");
  assert.deepEqual(slow.reasons,["low-frame-rate"]);
  for (const {progress} of [short,slow])
    assert.deepEqual([progress.seconds,progress.movements],[0,0]);

  for (const lang of ["ru","uz","en"]) {
    const t = key=>localize(lang,key);
    const shortReason = t(summaryHint(short.reasons,short.status,true));
    const slowReason = t(summaryHint(slow.reasons,slow.status,true));
    assert.equal(shortReason,t("Недостаточно данных для оценки частоты. Повтори попытку."));
    assert.equal(slowReason,t("Меньше 20 Гц. Закрой лишние приложения."));
    const shortText = summaryText(short.progress,t,shortReason).join(" ");
    const slowText = summaryText(slow.progress,t,slowReason).join(" ");
    assert.ok(shortText.includes(shortReason));
    assert.ok(!shortText.includes(slowReason));
    assert.ok(slowText.includes(slowReason));
    if (lang!=="ru") assert.doesNotMatch(shortText+" "+slowText,/[а-яё]/i);
  }
});
