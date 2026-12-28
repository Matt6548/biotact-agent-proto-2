import test from 'node:test';
import assert from 'node:assert/strict';
import {Flame,AirGuide,sweep,training,duelWinner} from '../dojo/motion.mjs';
import {startRecord,parse,day,encode,qualify,sameFirst,validId} from '../dojo/record.mjs';
import {translator} from '../dojo/words.mjs';

const gesture=(dx=.27,time=140,y=.42)=>sweep(dx,0,time,y);
test('horizontal, speed, direction, distance',()=>{
  const g=gesture();
  assert.ok(g.out&&!gesture(.27,740).out);
  assert.ok(g.power>gesture(.27,140,.85).power);
  assert.ok(g.delay<gesture(.27,140,.85).delay);
  assert.equal(gesture(-.28).sign,-1);
  assert.equal(gesture(.04),null);
  assert.equal(sweep(.25,0,120,.425,false,.28).out,false);
  assert.equal(sweep(-.12,.18,130,.3),null);
  assert.equal(gesture(NaN),null);
});
test('lean decays and resets, wind is delayed and signed',()=>{
  const f=new Flame();f.push(gesture(-.24,710),10);assert.equal(f.update(15).tilt,0);
  assert.ok(f.update(55).tilt<0);
  for(let t=70;t<1550;t+=16)f.update(t);
  assert.ok(Math.abs(f.tilt)<.01);
  f.push(gesture(),1600);assert.ok(f.update(1690).extinguished);
  f.reset(1800);assert.ok(!f.update(2100).extinguished);
});
test('mentor and ranking',()=>{
  assert.equal(training(0,gesture()),'softer');
  assert.equal(training(0,gesture(.25,690)),'ok');
  assert.equal(training(1,gesture(-.27)),'right');
  assert.equal(training(2,gesture(-.27)),'ok');
  const a={tries:3,ms:3000};
  assert.equal(duelWinner(a,{tries:4,ms:1000}),1);
  assert.equal(duelWinner(a,{tries:3,ms:2900}),2);
  assert.equal(duelWinner(a,a),0);
});
const pose=(dx=0,w=.26,elbow=true)=>{
  const a=[],p=(x,y)=>({x,y,visibility:.9});
  a[11]=p(.5+w/2,.45);a[12]=p(.5-w/2,.45);
  a[15]=p(.5+.32*w-dx*w,.45+.24*w);a[13]=p(.5+w*.55-(elbow?dx*w*.35:0),.45+.7*w);
  return a;
};
function calibrate(w=.26,hz=10){
  const g=new AirGuide();let t=0,r;
  for(;t<1000;t+=1000/hz)r=g.read(pose(0,w),t,t+10,110);
  assert.equal(r.hint,'ready');assert.ok(!r.g);return {g,t};
}
for(const w of [.16,.29,.41])for(const hz of [10,11,24])test('pose '+w+' at '+hz+'Hz',()=>{
  const {g,t}=calibrate(w,hz);let action;
  for(let i=0;i<=Math.ceil(hz*.22);i++){
    const at=t+i*1000/hz;const r=g.read(pose(.7*i/Math.ceil(hz*.2),w),at,at+20,120);
    action??=r.g;
  }
  assert.ok(action?.out);
});
test('loss, stationary elbow, glare, dim frame and stale input',()=>{
  const {g,t}=calibrate();
  assert.ok(!g.read(pose(.28,.26,false),t,t+10,120).g);
  assert.ok(!g.read(pose(.7,.26,false),t+100,t+110,120).g);
  assert.equal(g.read(null,t+200,t+202,120).hint,'frame');
  assert.equal(g.read(pose(.8),t+300,t+302,120).hint,'hold');
  assert.equal(g.read(pose(),t+400,t+420,10).hint,'dark');
  assert.equal(g.read(pose(),t+500,t+520,255).hint,'bright');
  assert.equal(g.read(pose(),t+600,t+820,122).hint,'late');
});
test('20 slots, fixed calendar, strict report, no replacing first run',()=>{
  for(let i=1;i<=20;i++)assert.ok(validId('P'+String(i).padStart(2,'0')));
  assert.equal(day(Date.UTC(2026,11,28,19)),day(Date.UTC(2026,11,28,18,59))+1);
  const r=startRecord('P01','T');r.elapsed=650;r.first=250;r.tries=1;r.hits=1;
  assert.deepEqual(parse(encode(r)),r);assert.ok(!qualify(r));r.help='N';assert.ok(qualify(r));
  assert.ok(!sameFirst(r,{...r,first:90}));
  for(const patch of [{id:'P21'},{back:1},{why:'F'},{first:850},{tries:0},{device:'X'},{elapsed:NaN}])
    assert.equal(parse(encode({...r,...patch})),null);
  assert.equal(parse(encode(r)+'.extra'),null);
});
test('languages have the same game prompts',()=>{
  for(const lang of ['ru','uz','en'])for(const key of ['ready','game','classic','again','hold','pilot','consent','report','copy']){
    assert.ok(translator(lang)(key).length);assert.notEqual(translator(lang)(key),key);
  }
});
test('fast sweeps survive sub-frame offsets without false action after a tracking gap',()=>{
  for(const hz of [10,11,24,30])for(const w of [.16,.28,.40])
    for(const dir of [-1,1])for(const phase of [0,.3,.6,.9]){
      const eye=new AirGuide(),gap=new AirGuide();
      let count=0;
      for(let k=0;k<4*hz;k++){
        const t=k*1000/hz;
        const dx=Math.max(0,Math.min(.72,(t-1700-phase*100)*.0035))*dir;
        const lm=pose(dx,w);
        lm[15].x+=w*Math.sin(phase+k*1.7)*.009;
        const r=eye.read(lm,t,t+40,125);
        if(dx===0)assert.ok(!r.g);
        if(r.g?.out){assert.equal(r.g.sign,dir);count++}
        const input=k===hz?null:pose(k<hz?0:dir*.7,w);
        if(input)input.forEach(p=>p.x+=Math.sin(phase+k)*.02);
        assert.ok(!gap.read(input,t,t+18,145).g);
      }
      assert.equal(count,1,JSON.stringify({hz,w,dir,phase}));
    }
});
