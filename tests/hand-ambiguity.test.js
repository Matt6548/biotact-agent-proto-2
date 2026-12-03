import test from 'node:test';
import assert from 'node:assert/strict';
import {HandForwardAnalyzer as Candidate} from '../src/vision/hand-forward-analyzer.js';
import {HandForwardAnalyzer as Baseline} from './fixtures/hand-v35-combined-baseline.js';
function hand(s=1,x=.4){const p=Array.from({length:21},()=>({x,y:.5,z:0}));p[0].y+=.09*s;p[9].y-=.09*s;p[5].x-=.075*s;p[17].x+=.075*s;return p;}
function frame(t,s,count=1){return {timestampMs:t,fps:10,hands:count===0?[]:count===2?[hand(s),hand(.5,.75)]:[hand(s)]};}
function replay(A,frames){const a=new A();return frames.map(f=>a.analyze(f));}
test('observed second hand then brief disappearance: paired counterexample, no stale confirmation',()=>{
 const frames=[frame(0,1,2),... [1,1.2,1.44,1.44,1.2,1].map((s,i)=>frame(100+i*100,s))];
 assert.equal(replay(Baseline,frames).filter(r=>r.strike).length,1);
 const rows=replay(Candidate,frames);
 assert.equal(rows.filter(r=>r.strike).length,0);
 assert.equal(rows.filter(r=>r.previewMotion).length,0);
});
test('ambiguity quarantine survives loss and rewind, then permits a fresh gesture',()=>{
 const a=new Candidate();
 for(const f of [frame(100,1,2),frame(200,1,0),frame(150,1),frame(400,1)])assert.equal(a.analyze(f).quality.ok,false);
 assert.equal(a.analyze(frame(550,1)).trackingPrimed,true);
 const rows=[1.2,1.44,1.44,1.2,1].map((s,i)=>a.analyze(frame(650+i*100,s)));
 assert.equal(rows.filter(r=>r.strike).length,1);
 a.resetMotionState();assert.equal(a.analyze(frame(0,1)).trackingPrimed,true);
});
test('a hand never detected by SDK cannot be inferred by this policy',()=>{
 const frames=[1,1.2,1.44,1.44,1.2,1].map((s,i)=>frame(i*100,s));
 assert.equal(replay(Candidate,frames).filter(r=>r.strike).length,1);
});
