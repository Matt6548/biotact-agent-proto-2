import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkTransport} from './checks.mjs';
import {trackerForLab} from './instrument.mjs';
import {PoseTracker} from '../../src/vision/pose-tracker.js';
function stream() {
  const input=[{sourceUs:1000,stamp:1,post:2},{sourceUs:36000,stamp:36,post:46}];
  return {arm:'wake',marked:false,verified:true,terminating:0,maxPending:1,receiptsAtStop:2,posts:input,
    captures:input.map((p,i)=>({kind:'sent',sourceUs:p.sourceUs,notifiedMediaUs:p.sourceUs,
      timestampMs:p.stamp,notifiedAt:p.stamp,captureAt:p.post-1,postAt:p.post,trigger:i?'release':'callback'})),
    results:input.map(p=>({stamp:p.stamp,seenStamp:p.stamp,frameProbe:{sourceUs:p.sourceUs,width:640,height:480}})),
    bitmaps:input.map(()=>({w:640,h:480}))};
}
test('rejects a mismatched worker reply or an age reset on a retained notification',()=>{
  const r=stream();
  assert.equal(checkTransport(r,r.results).pass,true);
  r.results[1].frameProbe.sourceUs=1000;
  assert.ok(checkTransport(r,r.results).errors.includes('accounting'));
  const s=stream();
  const c=s.captures[1];
  s.results[1].stamp=s.results[1].seenStamp=s.posts[1].stamp=c.timestampMs=c.captureAt;
  assert.ok(checkTransport(s,s.results).errors.includes('source'));
});
test('a renamed callback cannot claim wake and an empty run cannot pass',()=>{
  const r=stream();
  r.captures[1].trigger='callback';
  assert.ok(checkTransport(r,r.results).errors.includes('wake-not-exercised'));
  assert.equal(checkTransport(stream(),[]).pass,false);
});
test('unsupported browser explicitly retains PoseTracker and is excluded from the comparison',()=>{
  const old=globalThis.qa;
  try {
    globalThis.qa={arm:'wake'};
    const t=trackerForLab({video:{},sourcePacing:true});
    assert.equal(t.constructor,PoseTracker);
    assert.equal(globalThis.qa.verified,false);
    assert.ok(t.sourceClock);
    const r={...stream(),verified:false};
    assert.ok(checkTransport(r,r.results).errors.includes('unexpected-fallback'));
  } finally {if(old===undefined) delete globalThis.qa; else globalThis.qa=old;}
});
