import test from "node:test";
import assert from "node:assert/strict";
import {handFramingMessage} from "../src/features/hand-framing-message.js";
import {HandForwardAnalyzer} from "../src/vision/hand-forward-analyzer.js";
const result=(reason,framingHint)=>({quality:{ok:false,reasons:[reason]},framingHint});
test("only explicit observed undersized geometry gets size-specific guidance",()=>{
  assert.match(handFramingMessage(result("hand-partly-hidden","too-small")),/Кисть слишком мала/);
  for (const reason of ["hand-not-visible","ambiguous-hands","tracking-gap","low-tracking-fps","invalid-timestamp"]) {
    assert.doesNotMatch(handFramingMessage(result(reason,"too-small")),/Кисть слишком мала/);
  }
  assert.equal(handFramingMessage(result("hand-partly-hidden")),"Покажи одну кисть целиком");
  assert.equal(handFramingMessage(undefined),"Покажи одну кисть целиком");
  assert.equal(handFramingMessage({quality:{ok:true},framingHint:"too-small"}),"Всё готово · двигайся свободно");
});
test("actual analyzer rejected small palm maps to advice, then loss clears it",()=>{
  const a=new HandForwardAnalyzer();
  const p=Array.from({length:21},()=>({x:.5,y:.5,z:0}));
  p[5].x=.49;p[17].x=.51;p[0].y=.513;p[9].y=.487;
  const small=a.analyze({hands:[p],fps:10,timestampMs:100});
  assert.equal(small.quality.ok,false);
  assert.equal(small.strike,null);
  assert.equal(small.previewMotion,null);
  assert.match(handFramingMessage(small),/Кисть слишком мала/);
  assert.equal(handFramingMessage(a.analyze({hands:[],fps:10,timestampMs:200})),"Покажи одну кисть целиком");
});
