import test from "node:test";
import assert from "node:assert/strict";
import {cohort} from "../scripts/cohort.mjs";
import {readRoster} from "../scripts/pilot-cohort.mjs";
import {mkdtempSync,writeFileSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
function report(slot,kind="solo",change={}){
  const first={day:20000,attempts:3,activeMs:80000+slot,input:"pointer",outcome:"complete",
    firstResponseMs:60000,firstOutMs:60100,candles:3,...change};
  return {slot,kind,raw:JSON.stringify({schema:"svecha.arcade.pilot.v1",version:1,firstDay:first.day,truncated:false,
    summary:{completed:999},exportDay:20008,runs:[first,{...first,day:20007,input:"pointer",firstResponseMs:200}]})};
}
test("fixed first-run denominator includes late, assisted, keyboard and abandoned runs",()=>{
  const rows=Array.from({length:16},(_,i)=>report(i+1));
  assert.equal(cohort(rows,20008).thresholdReached,null);
  rows.push(report(17,"help"),report(18,"solo",{input:"keyboard"}),report(19,"solo",{firstResponseMs:60001}),{slot:20,kind:"missing"});
  const r=cohort(rows,20008);
  assert.equal(r.firstResponse60,16);assert.equal(r.firstRoundComplete,17);
  assert.equal(r.thresholdReached,true);
  assert.equal(r.d7Observed,18);assert.equal(r.d7Returned,18);assert.equal(r.d7Unknown,2);
  rows[0]=report(1,"solo",{input:"mixed"});
  assert.equal(cohort(rows,20008).thresholdReached,false);
});
test("early exports never mature on disk and unknown is not zero retention",()=>{
  const e=report(1),data=JSON.parse(e.raw);
  data.runs.pop();data.exportDay=20007;
  const run=()=>cohort([{...e,raw:JSON.stringify(data)}],20090);
  assert.equal(run().d7Unknown,1);
  data.exportDay=20008;
  assert.equal(run().d7Observed,1);assert.equal(run().d7Returned,0);
});
test("replays, duplicates, damaged histories, future and truncated exports fail",()=>{
  const e=report(1);
  for(const next of [e,{...e,slot:2},{...e,slot:0},{...e,kind:"unknown"},{...e,raw:"{"}])
    assert.throws(()=>cohort([e,next],20008));
  assert.throws(()=>cohort([e],20007));
  for(const change of [{schema:"other"},{firstDay:19999},{truncated:true},{exportDay:20006},{runs:[]}]){
    assert.throws(()=>cohort([{...e,raw:JSON.stringify({...JSON.parse(e.raw),...change})}],20008));
  }
});
test("roster accepts explicit absence but never an ambiguous filename",t=>{
  const dir=mkdtempSync(join(tmpdir(),"cohort-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  writeFileSync(join(dir,"P01.solo.json"),report(1).raw);
  writeFileSync(join(dir,"P02.missing"),"");
  const result=cohort(readRoster(dir),20008);
  assert.equal(result.missing,1);assert.equal(result.enrolled,2);
  writeFileSync(join(dir,"name.json"),"{}");
  assert.throws(()=>readRoster(dir));
});
