import test from 'node:test';
import assert from 'node:assert/strict';
import {chapters,course,soft,direction,Round,blow,drag,judge,duelWinner,today,cleanStats,restore,score,nextChapter} from '../summit/engine.mjs';
import {Plume,geometry} from '../summit/fire.mjs';
import {entries,words,languages} from '../summit/strings.mjs';
import {AirGuide,sweep} from '../temple/motion.mjs';

const gesture=(dir=1,calm=false)=>({g:sweep(dir*.30,0,calm?850:138,.425)});
function play(r){
  let t=0;
  for(const [i,c] of r.seq.entries()){
    r.run(t);t+=r.gate+210;
    const res=r.attempt(t,gesture(direction(c)||1,soft(c)),'key');
    assert.ok(res.ok,JSON.stringify({n:r.n,i,c,res}));
    t+=890;
  }
  assert.ok(r.done);assert.equal(r.best,r.seq.length);
  assert.equal(r.attempt(t+1000,gesture(),'key'),null);
  return r;
}
test('seven stages attainable in sequence, seals credited only once',()=>{
  const stats=cleanStats();
  for(let n=0;n<chapters.length;n++){
    assert.equal(nextChapter(stats),n);
    const r=play(new Round(n));
    assert.equal(score(stats,r).marks,3);assert.equal(score(stats,r),null);
  }
  assert.equal(stats.runs,7);assert.equal(stats.marks.reduce((a,b)=>a+b),21);
  assert.equal(stats.hits,29);
  assert.deepEqual(restore(JSON.stringify(stats)),stats);
});
test('daily changes on Tashkent date boundary and all steps playable for 365 days',()=>{
  const d=Date.parse('2026-12-28T19:00Z');
  assert.equal(today(d),today(d-1)+1);const s=cleanStats();
  for(let day=20500;day<20865;day++){
    assert.deepEqual(course('daily',day),course('daily',day));
    const r=play(new Round('daily',day));
    assert.equal(score(s,r).fresh,true);
    assert.equal(score(s,play(new Round('daily',day))).fresh,false);
  }
  assert.equal(s.days,365);
});
test('a wrong direction still extinguishes, an air miss does not',()=>{
  const r=new Round(2);r.run(0);
  const a=r.attempt(100,gesture(-1),'touch');
  assert.equal(a.move.result,'reverse');assert.ok(a.g.out);assert.equal(r.hits,0);
  assert.equal(blow(gesture().g,1,'aim').out,false);
  r.run(1500);const b=r.attempt(1700,gesture(),'touch');assert.equal(b.ok,true);
  assert.equal(r.summary().accuracy,50);assert.equal(r.first,300);
});
test('wind changes a borderline sweep, not its direction',()=>{
  const g=sweep(.21,0,265,.425);
  assert.ok(blow(g,1).out);assert.ok(!blow(g,-1).out);assert.equal(blow(g,-1).sign,1);
  assert.ok(blow(gesture().g,-1).out);assert.ok(!blow(gesture(1,true).g,1).out);
});
test('tap, vertical, off-centre and horizontal drags give specific feedback',()=>{
  const v=geometry(360,640),p={at:0,x:90,y:v.mid};
  for(const [x,y,why] of [[95,v.mid,'wider'],[100,120,'flat'],[270,v.mid,'']])
    assert.equal(drag(p,{x,y,at:165},v).mistake,why);
  assert.equal(drag({...p,y:480},{x:268,y:480,at:132},v).mistake,'aim');
  assert.equal(drag({x:8,y:v.mid,at:0},{x:78,y:v.mid,at:132},v).mistake,'aim');
  assert.equal(judge('bend',null,'wider'),'wider');
});
test('no penalty for calibration, stopped frame or pause, no countdown timeout',()=>{
  const r=new Round(4);assert.equal(r.attempt(500,gesture(),'air'),null);
  r.run(18000);r.pause(18700);r.run(28000);
  assert.equal(r.remaining(28300),400);
  assert.equal(r.attempt(28300,gesture(),'air').move.result,'early');
  r.run(30000);assert.ok(r.attempt(60000,gesture(),'air').ok);
  assert.equal(r.first,31000);assert.equal(r.at(90500),31000);
});
test('remediation preserves a missed wind task but cannot earn records',()=>{
  const r=new Round(3);r.run(20);r.attempt(220,gesture(),'key');
  assert.ok(r.focus);const drill=new Round(3,today(),r.focus);
  assert.equal(drill.wind,1);assert.deepEqual(drill.seq,['softR','softR','softR']);
  const s=cleanStats();assert.equal(score(s,play(drill)),null);assert.equal(s.runs,0);
});
test('duel uses attempts then streak; no medals for player handoff',()=>{
  const a={tries:6,chain:4},b={tries:6,chain:3};
  assert.equal(duelWinner(a,b),1);assert.equal(duelWinner(a,a),0);
  assert.equal(duelWinner({...a,tries:7},b),2);assert.equal(score(cleanStats(),play(new Round('duel'))),null);
});
test('free history bounded with no screen coordinates',()=>{
  const r=new Round('free');
  for(let i=0;i<90;i++){r.run(i*1000);r.attempt(i*1000+100,gesture(),'air')}
  assert.equal(r.done,false);assert.equal(r.history.length,24);
  assert.ok(r.history.every(m=>!('x'in m)&&!('y'in m)));
});
test('bad stored data is discarded, no external properties restored',()=>{
  assert.deepEqual(restore('{'),cleanStats());
  const s=restore('{"tries":-2,"best":{"user":2,"3-air":4},"marks":[4,2,8],"photo":"x"}');
  assert.deepEqual(s.best,{'3-air':4});assert.equal(s.marks[1],2);assert.equal(s.marks[0],0);assert.equal(s.tries,0);assert.equal('photo'in s,false);
});
test('each locale covers all task codes, review and camera states',()=>{
  for(const row of Object.values(entries))assert.ok(row.length===3&&row.every(Boolean));
  for(const lang of languages)for(const key of [...chapters.flat(),...chapters.flat().map(c=>c+'Cue'),'dark','bright','hold','closer','frame','hand','backUp','late','ready','drillDone','mistakes']){
    assert.notEqual(words(lang)(key),key);
  }
});
test('plume transports a gust from wick to tip then relaxes, smoke dissipates',()=>{
  const f=new Plume();f.push(gesture(-1,true).g,0);
  for(let i=10;i<110;i+=10)f.step(i);
  assert.ok(f.sway[1]<f.sway[17]);assert.equal(f.light,1);
  for(let i=110;i<1600;i+=10)f.step(i,0,true);
  assert.ok(Math.abs(f.q)<.004);
  f.push(gesture().g,1600);
  for(let i=1600;i<1900;i+=10)f.step(i);
  assert.equal(f.light,0);assert.equal(f.smoke.length,1);
  f.relight(2200);f.step(2400);assert.ok(f.light>.9);f.step(4100);assert.equal(f.smoke.length,0);
});
function pose(dx,span,shift=0){
  const l=[],p=(x,y)=>({x:x+shift,y,visibility:.94});
  l[11]=p(.5+span/2,.4);l[12]=p(.5-span/2,.4);l[15]=p(.5-dx*span,.4+.24*span);
  l[13]=p(.5+span*(.55-dx*.35),.4+.70*span);
  return l;
}
for(const hz of [10,11,20,24,30])test('pose replay '+hz+' Hz, mirrored fast and slow, torso shift and recovery',()=>{
  for(const span of [.16,.28,.40])for(const sign of [-1,1])for(const offset of [0,.2,.4,.6,.8])for(const calm of [true,false]){
    const eye=new AirGuide(),bad=new AirGuide(),hits=[];
    for(let i=0;i<hz*4;i++){
      const time=i*1000/hz;
      const dx=sign*Math.max(0,Math.min(.70,(time-1500-offset*1000/hz)*(calm?.00105:.0035)));
      const r=eye.read(pose(dx,span),time,time+26,140);
      if(r.g)hits.push(r.g);
      const lost=i===hz*2?null:pose(i<hz*2?0:sign*.72,span,.05*Math.sin(time*.005));
      assert.ok(!bad.read(lost,time,time+30,140).g);
    }
    assert.equal(hits.length,1,JSON.stringify({hz,span,sign,offset,calm,hits}));
    assert.equal(hits[0].out,!calm);assert.equal(hits[0].sign,sign);
  }
});
import {Meter,TARGET_HZ} from '../summit/meter.mjs';
test('the 10 s check cannot award a pass for stale, fast frames',()=>{
  const m=new Meter();
  assert.equal(TARGET_HZ,20);assert.equal(m.report(1e6),null);
  for(let i=0;i<250;i++)m.add(100+i*40,{hint:'ready',late:i%2?181:80});
  assert.equal(m.report(10099),null);
  const result=m.report(10100);
  assert.equal(result.hz,12.5);assert.equal(result.rawHz,25);assert.equal(result.hint,'slowDevice');assert.equal(result.coverage,50);
});
test('the 20 Hz boundary requires visible tracking as well as timeliness',()=>{
  for(const ready of [0,129,130,200]){
    const m=new Meter();
    for(let i=0;i<200;i++)m.add(i*50,{late:55,hint:i<ready?'ready':'frame'});
    const a=m.report(10000);
    assert.equal(a.hz,TARGET_HZ);assert.equal(a.hint,ready>=130?'steady':'frameAdvice');
  }
});
