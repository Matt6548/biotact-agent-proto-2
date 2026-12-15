// Only the source sampling / native PTS subset of the clip controls.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const clip=process.argv[2];
assert.ok(["boxing","motion"].includes(clip));
const {rows}=JSON.parse(readFileSync("numeric/"+clip+"-source-pts.json","utf8"));
const row=version=>rows.find(r=>r.version===version&&r.detectorClock==="pts"&&r.poseClock==="pts");
const current=row("v44");
assert.ok(current.sent>0&&current.quality>0&&!current.errors);
for(const [name,events] of Object.entries(current.geometry)){
  const windows=current.bursts?.map(b=>events.filter(([t])=>t>=b.start&&t<=b.end).length);
  console.log("CONTROL",JSON.stringify({clip,name,events,windows,admitted:current.quality,sent:current.sent,
    headCounts:current.headCounts,baseline:current.events.map(e=>e.sourceMs)}));
}
if(clip==="motion"){
  assert.ok(row("v43").events.some(e=>e.sourceMs===6042&&e.frameIndex===181&&e.hand==="left"));
  assert.equal(current.strikes,0);
  assert.equal(current.geometry.relative.length+current.geometry.oriented.length,0,"C/D motion false positive");
  assert.equal(current.geometry.angle.length+current.geometry.directed.length,0,"A/B motion false positive");
}else{
  assert.equal(current.matched,current.bursts.length,"Unconfirmed Boxer windows in product baseline");
}
