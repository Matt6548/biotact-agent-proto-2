import test from "node:test";
import assert from "node:assert/strict";
import {relativeProbe} from "./v45-human/relative.mjs";
const rest={angle:45,forward:.2,reach:.21,side:0,vertical:0};
const high={...rest,angle:115,forward:.45,reach:.48};
const down={...rest,angle:108,forward:.4,reach:.43};
const run=(end,turn=true,t=120,mid=high)=>{
  const detect=relativeProbe({turn});
  return [rest,rest,mid,end].map((L,i)=>detect(i===3?t:40*i,L?{L,R:rest}:null));
};
test("two qualifying observations with reversal confirm only at receipt",()=>{
  assert.deepEqual(run(down),[null,null,null,"L"]);
  assert.equal(run(down,false).at(-1),null);
});
test("no turn after loss, single spike, gap, or inconsistent direction",()=>{
  for(const end of [null,rest,{...down,angle:85},{...down,forward:.46},{...down,reach:.5}])
    assert.equal(run(end).at(-1),null);
  assert.equal(run(down,true,140).at(-1),null);
  assert.equal(run(down,true,120,null).at(-1),null);
});
test("a simultaneous turn never wins a side",()=>{
  const detect=relativeProbe({turn:true});
  for(const [i,p] of [rest,rest,high,down].entries())assert.equal(detect(i*40,{L:p,R:p}),null);
});
