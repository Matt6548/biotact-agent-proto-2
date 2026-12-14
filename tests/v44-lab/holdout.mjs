// Frozen synthetic acceptance fixture. Inputs generated independently of detector internals.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [root = '.', destination] = process.argv.slice(2);
const {FreePracticeEngine} = await import(pathToFileURL(resolve(root,'src/features/free-practice.js')));
const hash = url => createHash('sha256').update(readFileSync(url)).digest('hex');
const fixture = hash(new URL(import.meta.url));
const plan = hash(new URL('../../docs/v44/holdout-plan.md',import.meta.url));
const slot = 1800, start = 480, reach = 185;
const scenarios = ['front','offAxis','up','side','back','retract','rest','lean','floor','occluded','absent'];
const hasRecovery = action => action === 'occluded' || action === 'absent';
const rad = a => a * Math.PI / 180;
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t*t*t*(10+t*(6*t-15));

function sample(p, action, t, elapsed) {
  const {fps,yaw,tilt,parity,mirror,hand} = p;
  const stamp = {timestampMs:2000+elapsed, fps};
  const disrupted = t>=80 && t<=185;
  if (action==='absent' && disrupted) return stamp;
  const landmarks=Array(33).fill(null), worldLandmarks=Array(33).fill(null);
  // Local axes across the torso, down the spine and out of the chest.
  const lean = action==='floor' ? (79-tilt)*ease(t/350)
    : action==='lean' ? 30*(ease(t/reach)-ease((t-415)/710)) : 0;
  const a=rad(tilt+lean), b=rad(yaw);
  function joint(i,across,down,forward,visibility=.99) {
    const depth = down*Math.sin(a)-forward*Math.cos(a);
    const x = parity*(across*Math.cos(b)+depth*Math.sin(b));
    const y = down*Math.cos(a)+forward*Math.sin(a);
    const z = depth*Math.cos(b)-across*Math.sin(b);
    worldLandmarks[i]={x,y,z};
    const scale=1/(3+z);
    landmarks[i]={x:.5+mirror*x*1.1*scale,y:.61+y*1.2*scale,z:z*scale,visibility};
  }
  for (const i of [0,1]) {
    const sign=i?1:-1;
    const arm = i?'right':'left';
    const moving = (arm===hand || action==='floor') && !['rest','lean'].includes(action);
    const time = t-(action==='floor'?350:0);
    const amount = action==='retract' ? 1-ease(time/reach)
      : ease(time/reach)-ease((time-415)/710);
    const length=.207+(moving ? .407*amount : 0);
    const bend=Math.sqrt(.328**2-(length/2)**2);
    const theta = moving ? rad(({side:90,back:180,offAxis:11})[action]??0) : 0;
    const up=moving && action==='up';
    const ex=sign*Math.sin(theta), ey=up?-1:0, ez=up?0:Math.cos(theta);
    const sx=sign*.198, sy=-.504;
    joint(23+i,sign*.141,0,0);
    joint(11+i,sx,sy,0);
    joint(13+i,sx+ex*length/2,sy+ey*length/2+(up?0:bend),ez*length/2+(up?bend:0));
    joint(15+i,sx+ex*length,sy+ey*length,ez*length,
      action==='occluded' && moving && disrupted ? .05 : .99);
  }
  return {...stamp,landmarks,worldLandmarks};
}

function run(p, action) {
  const engine = new FreePracticeEngine();
  engine.start();
  const recovery = hasRecovery(action);
  const expected = ['front','offAxis'].includes(action)?0:recovery?1:null;
  const out = {frames:0,valid:0,positive:expected===null?0:1,negative:expected===0?0:1,
    hit:0,miss:0,extra:0,negativeHits:0,invalidEvent:0,integrity:0,unobserved:0,faults:0};
  let prior=0, readyBefore=false;
  for(let n=0;n*1000/p.fps<slot*(recovery?2:1);n++){
    const elapsed=n*1000/p.fps;
    const index=Math.floor(elapsed/slot);
    const t=elapsed-index*slot-start;
    const input=sample(p,index?'front':action,t,elapsed);
    engine.tick(1/p.fps);
    const {strike,response,strikeCount,analysis}=engine.onFrame(input);
    out.frames++;
    const valid=analysis.quality.ok;
    if(valid) out.valid++;
    if(!index && t<0 && valid) readyBefore=true;
    if(recovery && !index && t>=80 && t<=185){
      out.faults++;
      if(valid || !analysis.quality.reasons.includes(action==='absent'?'no-pose':'arm-occluded'))
        out.integrity++;
    }
    if(!!strike!==!!response || strikeCount!==prior+Number(!!strike))out.integrity++;
    prior=strikeCount;
    if(!strike)continue;
    if(index!==expected)out.negativeHits++;
    if(!valid)out.invalidEvent++;
    if(valid && !out.hit && index===expected && t>=180 && t<=400 && strike.hand===p.hand)out.hit++;
    else out.extra++;
  }
  if(!readyBefore)out.unobserved++;
  if(recovery && !out.faults)out.integrity++;
  out.miss=out.positive-out.hit;
  engine.stop();
  return out;
}

const groups={}, totals={}, failed=[];
function accumulate(summary,out) {
  summary.runs=(summary.runs||0)+1;
  for(const [k,v] of Object.entries(out))summary[k]=(summary[k]||0)+v;
}
for(const action of scenarios)
for(const hand of ['left','right'])
for(const yaw of [-35,0,35])
for(const tilt of [0,12])
for(const parity of [-1,1])
for(const mirror of [-1,1])
for(const fps of [25,30]){
  const p={hand,yaw,tilt,parity,mirror,fps};
  const out=run(p,action);
  accumulate(groups[action]??={},out);
  accumulate(totals,out);
  if(out.miss || out.extra || out.invalidEvent || out.integrity || out.unobserved)
    failed.push({action,...p,miss:out.miss,extra:out.extra,invalidEvent:out.invalidEvent,
      integrity:out.integrity,unobserved:out.unobserved});
}
assert.deepEqual([totals.runs,totals.positive,totals.negative],[1056,384,864]);
const summary={fixture,plan,totals,groups,failures:failed.length};
console.log('HOLDOUT44 '+JSON.stringify(summary));
if(destination)writeFileSync(destination,JSON.stringify({...summary,failed},null,2)+'\n',{flag:'wx'});
if(failed.length)process.exitCode=1;
