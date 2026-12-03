import test from 'node:test';
import assert from 'node:assert/strict';
import {HandForwardAnalyzer} from '../src/vision/hand-forward-analyzer.js';
import {HandForwardAnalyzer as Baseline} from './fixtures/hand-v35-combined-baseline.js';
const points=(scale=1,x=.45)=>{const y=.48,p=Array.from({length:21},()=>({x,y,z:0}));
 p[0]={x,y:y+.10*scale,z:0};p[5]={x:x-.075*scale,y,z:0};p[9]={x,y:y-.08*scale,z:0};p[17]={x:x+.075*scale,y,z:0};return p;};
function frame(t,scale=1,count=1,fps=10){return {timestampMs:t,fps,hands:count===0?[]:count===2?[points(scale),points(.7,.70)]:[points(scale)]};}
const pulse=[1,1.10,1.25,1.40,1.55,1.48,1.34,1.20,1.08,1,1];
function replay(a,frames){return frames.map(f=>a.analyze(f));}
test('observed two hands then immediate single-hand apparent pulse: baseline confirms, candidate neutral',()=>{
 const frames=[frame(0,1,2),...pulse.map((s,i)=>frame((i+1)*100,s))];
 const old=replay(new Baseline(),frames),now=replay(new HandForwardAnalyzer(),frames);
 assert.equal(old.filter(r=>r.strike).length,1);
 assert.equal(now.filter(r=>r.strike||r.previewMotion).length,0);
 assert.ok(now.slice(1).every(r=>!r.quality.ok));
});
test('observed ambiguity recovery needs real stable time, then fresh gesture works at 7/10/15 FPS',()=>{
 for(const fps of [7,10,15]){
  const dt=1000/fps,a=new HandForwardAnalyzer();let t=0;
  a.analyze(frame(t,1,2,fps));
  for(let i=0;i<3;i++){t+=dt;assert.equal(a.analyze(frame(t,1,1,fps)).quality.ok,false);}
  t+=dt;a.analyze(frame(t,1,0,fps));
  // Gap, rewind, loss, low FPS and renewed ambiguity cannot advance the anchor.
  t+=500;assert.equal(a.analyze(frame(t,1,1,fps)).quality.ok,false);
  assert.equal(a.analyze(frame(t-10,1,1,fps)).quality.ok,false);
  t+=dt;assert.equal(a.analyze(frame(t,1,1,6)).quality.ok,false);
  t+=dt;a.analyze(frame(t,1,2,fps));
  const start=t+dt;let first=null;
  while(t<start+1000){t+=dt;const r=a.analyze(frame(t,1,1,fps));if(r.quality.ok)first??=t;assert.equal(r.strike,null);}
  assert.ok(first!==null&&first-start>=650-1e-8);
  let count=0;const startPulse=t+dt;
  while(t<startPulse+1500){t+=dt;const u=(t-startPulse)/820;const s=u<=0||u>=1?1:Math.exp(Math.log(1.65)*(u<.42?u/.42:(1-u)/.58));count+=!!a.analyze(frame(t,s,1,fps)).strike;}
  assert.equal(count,1);
 }
});
test('explicit reset clears ambiguity recovery; ordinary missing hand still resets partial motion',()=>{
 const a=new HandForwardAnalyzer();a.analyze(frame(0,1,2));a.resetMotionState();
 assert.equal(a.analyze(frame(0)).trackingPrimed,true);
 a.analyze(frame(100,1.2));a.analyze(frame(200,1.4));a.analyze(frame(300,1,0));
 assert.equal(a.analyze(frame(400,1.3)).trackingPrimed,true);
 for(const r of replay(a,[frame(500,1.2),frame(600,1.1),frame(700,1)]))assert.equal(r.strike,null);
});
