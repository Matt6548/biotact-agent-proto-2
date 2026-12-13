import test from "node:test";
import assert from "node:assert/strict";
import { responseText, summaryText } from "../src/response-guide.js";
import { OriginalProgress } from "../src/features/original-progress.js";
import { localize } from "../src/original-language.js";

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
}
