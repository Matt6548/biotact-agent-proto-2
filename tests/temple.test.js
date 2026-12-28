import test from 'node:test';
import assert from 'node:assert/strict';
import {daily,journey,credit,challenge,decodeDuel,skies,climate} from '../temple/journey.mjs';
import {invitation,transfer} from '../temple/transfer.mjs';
import {poseAt,renderMentor} from '../temple/mentor.mjs';
import {parse,startRecord,day,encode} from '../temple/record.mjs';
import {readFileSync} from 'node:fs';

test('UZT midnight, distinct days and prerequisite order',()=>{
 const ms=Date.parse('2026-12-28T19:00:00Z');
 assert.equal(day(ms)-day(ms-1),1);
 const s={rounds:0,school:1,clean:1,dailyCount:0,lastDaily:0};
 assert.equal(journey(s).level,0);
 s.rounds=1;assert.equal(journey(s).level,3);
 for(const n of [2,3,4]){assert.ok(credit(s,n));assert.equal(credit(s,n),false)}
 assert.equal(credit(s,1),false);assert.equal(journey(s).level,5);
 assert.deepEqual(daily(42),daily(42));
 assert.notDeepEqual(daily(42).steps,daily(43).steps);
 assert.equal(new Set(Array.from({length:16},(_,i)=>daily(i).sky)).size,4);
});
test('weather changes tilt only on a lit flame, reduced motion respected',()=>{
 const paint=climate({getContext(){return {}},clientWidth:0,clientHeight:0});
 for(const sky of skies){
  const a={tilt:0,ignition:1};paint(sky,a,1000,true,false);assert.equal(a.tilt,0);
  paint(sky,a,1000,false,false);assert.equal(a.tilt!==0,sky!=='rain');
  const b={tilt:0,extinguished:true};paint(sky,b,2000,false,false);assert.equal(b.tilt,0);
 }
});
test('mentor has fixed arm lengths and separate projected views',()=>{
 for(const lesson of [0,1,2])for(let t=0;t<4.6;t+=.05){
  const pose=poseAt(t,lesson);
  for(const i of [-1,1]){
   const [a,b,c]=pose.arm(i),len=(a,b)=>Math.hypot(...a.map((v,j)=>v-b[j]));
   assert.ok(Math.abs(len(a,b)-.363)<1e-6);assert.ok(Math.abs(len(b,c)-.343)<1e-6);
   assert.ok(pose.knee(i).every(Number.isFinite));
  }
 }
 const frame=y=>{let p=new Uint8ClampedArray(192*192*4);renderMentor(192,192,p,new Float32Array(192*192),1,1,y);return p};
 assert.ok(frame(0).some(Boolean));assert.notDeepEqual(frame(-1),frame(1));
});
test('friendly links cannot carry pilot tokens, extra fields or out-of-range times',()=>{
 assert.deepEqual(decodeDuel(challenge(4,3551)),{tries:4,ms:3551});
 for(const s of ['D63.3.1600','D63.3.3311.token','D63.02.3210','P01','D63.5.9000000'])assert.equal(decodeDuel(s),null);
 assert.equal(challenge(2,3400),'');assert.equal(invitation('P21.'+'a'.repeat(32)),null);
 assert.equal(invitation('P01'),null);
});
const token=invitation('P02.'+'A'.repeat(32));
const tick=()=>new Promise(r=>setTimeout(r,16));
function rig(){
 let store=null;const posts=[];let online=true;
 const client=()=>transfer({get:()=>store,save:(_,data)=>store=data,clear:()=>store=null,change:()=>{},
  send:async (path,options)=>{
   assert.equal(path,'/api/score');
   const body=JSON.parse(options.body);posts.push(body);
   if(!online)throw Error();
   return {ok:true,json:async()=>({state:body.action==='withdraw'?'removed':'saved'})};
  }});
 return {client,posts,set:v=>online=v,replace:obj=>store=JSON.stringify({...JSON.parse(store),...obj})};
}
test('no consent or wrong slot means no network, withdrawal prevents subsequent sends',async()=>{
 const {client,posts}=rig(),c=client(),r=startRecord('P02','T');
 c.start(token,false);c.queue(r);assert.equal(posts.length,0);
 c.start(token,true);c.queue({...r,id:'P03'});assert.equal(posts.length,0);
 c.queue(r);await tick();assert.equal(c.state(),'sent');
 c.queue(r);assert.equal(posts.length,1);
 c.queue({...r,help:'N'});await tick();assert.equal(posts[1].revision,2);
 c.withdraw();await tick();assert.equal(posts[2].consent,false);assert.equal(posts[2].record,'');
 c.queue(r);assert.equal(posts.length,3);assert.equal(client().state(),'off');
});
test('offline queue retries, filters extra data and ignores corrupt storage',async()=>{
 const x=rig(),c=x.client();x.set(false);
 c.start(token,true);c.queue(startRecord('P02','C'));await tick();
 assert.equal(c.state(),'waiting');x.replace({photo:'excluded'});
 x.set(true);const fresh=x.client();await fresh.flush();assert.equal(fresh.state(),'sent');
 assert.equal(Object.hasOwn(x.posts.at(-1),'photo'),false);
 x.replace({pending:true,record:'garbage'});await x.client().flush();assert.equal(x.posts.length,2);
});
test('records incompatible with earlier cohorts and identical in client and collector',()=>{
 const code=encode(startRecord('P01','T'));
 assert.ok(parse(code));assert.equal(parse(code.replace('S63','S62')),null);
 assert.equal(readFileSync('temple/record.mjs','utf8'),readFileSync('pilot63/lib/record.mjs','utf8'));
});
