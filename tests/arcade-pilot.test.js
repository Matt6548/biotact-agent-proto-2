import test from "node:test";
import assert from "node:assert/strict";
import {blank,parsePilot,appendRun,PilotRun,summary,MAX_RUNS} from "../arcade/pilot-metrics.js";

function run(day=20600,mode="pointer",response=900){
  const r=new PilotRun(day,0);
  r.attempt(mode,350);
  r.observe({tilt:.12},response);
  r.candle(1,1000);r.candle(2,2200);r.candle(3,3900);
  return r.end("complete",4000);
}
test("candidate reports first visible response and extinction separately",()=>{
  const row=run();
  assert.deepEqual(row,{day:20600,activeMs:4000,attempts:1,input:"pointer",firstResponseMs:900,firstOutMs:1000,candles:3,outcome:"complete"});
  assert.equal(summary(appendRun(blank(),row),20601).pointerWithinMinute,1);
});
test("idle or tiny tilts cannot count as a response; hidden time excluded",()=>{
  const r=new PilotRun(20600,0);
  r.observe({tilt:1},100);
  r.attempt("pointer",200);
  r.observe({tilt:.079},500);
  r.visibility(true,1000);
  r.observe({tilt:1},8000);
  r.attempt("keyboard",9000);
  r.visibility(false,11000);
  r.observe({tilt:-.08},11200);
  const row=r.end("left",11500);
  assert.equal(row.firstResponseMs,1200);
  assert.equal(row.activeMs,1500);
  assert.equal(row.attempts,1);
  assert.equal(row.input,"pointer");
  assert.equal(row.candles,0);
  assert.equal(r.end("left",11501),null);
});
test("keyboard, pointer and mixed runs stay separate for the direct-input KPI",()=>{
  const mixed=new PilotRun(20600,0);mixed.attempt("keyboard",100);mixed.attempt("pointer",200);mixed.candle(1,350);
  const data=[run(),run(20600,"keyboard"),mixed.end("stopped",700)].reduce(appendRun,blank());
  assert.deepEqual(summary(data,20601),{runs:3,completed:2,pointerRuns:1,pointerCompleted:1,pointerWithinMinute:1,repeatRuns:2,day7:null});
});
test("local D7 is unknown before day 7 and false only after the window",()=>{
  let data=appendRun(blank(),run());
  assert.equal(summary(data,20606).day7,null);
  assert.equal(summary(data,20607).day7,null);
  assert.equal(summary(data,20608).day7,false);
  data=appendRun(data,run(20607));
  assert.equal(summary(data,20607).day7,true);
});
test("storage is bounded and old data not used to infer D7 after truncation",()=>{
  const data=Array.from({length:MAX_RUNS+1},(_,i)=>run(20600+i)).reduce(appendRun,blank());
  assert.equal(data.runs.length,MAX_RUNS);
  assert.equal(data.truncated,true);
  assert.equal(summary(data,20700).day7,null);
});
test("reject corrupt records and strip unknown fields",()=>{
  const row=run(),data=appendRun(blank(),row);
  assert.deepEqual(parsePilot(JSON.stringify({...data,runs:[{...row,email:"not stored",coordinates:[1,2]}]})),data);
  assert.deepEqual(parsePilot(JSON.stringify({...data,runs:[{...row,firstResponseMs:8000}]})),blank());
  assert.deepEqual(parsePilot("{"),blank());
});
test("no gesture cannot be represented as completion; repeated candle events ignored",()=>{
  const r=new PilotRun(20600,0);
  r.candle(1,100);r.attempt("pointer",200);r.candle(1,300);r.candle(1,310);r.candle(3,400);
  const row=r.end("stopped",500);
  assert.equal(row.candles,1);
  assert.equal(row.firstOutMs,300);
  assert.equal(row.outcome,"stopped");
});
