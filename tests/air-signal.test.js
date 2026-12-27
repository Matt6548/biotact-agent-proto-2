import assert from "node:assert/strict";
import test from "node:test";
import {HandSignal} from "../src/air/signal.js";

test("wait for a full rolling second, keep left/right independent and count a pair once",()=>{
  const s=new HandSignal();
  s.add(0,0,[{},{}]);
  s.add(250,260,[{},null]);
  s.add(500,520,[null,{}]);
  s.add(750,780,[{},{}]);
  s.add(900,930,null);
  assert.equal(s.read(999),null);
  assert.deepEqual(s.read(1000),{replies:4,usable:3,left:2,right:2,p95:30});
  assert.deepEqual(s.read(1930),{replies:0,usable:0,left:0,right:0,p95:null});
});
test("180 ms is inclusive, duplicates, backwards, future and invalid samples are never usable",()=>{
  const s=new HandSignal();
  const add=(t,now)=>s.add(t,now,[{},null]);
  add(0,0);
  assert.equal(add(200,380),true);
  assert.equal(add(200,381),false);
  assert.equal(add(500,510),true);
  assert.equal(add(500,511),false);
  assert.equal(add(499,512),false);
  assert.equal(add(800,700),false);
  assert.equal(add(NaN,701),false);
  assert.equal(add(750,931),false);
  assert.deepEqual(s.read(1000),{replies:8,usable:2,left:2,right:0,p95:181});
});
test("p95 includes late replies and does not label 20 empty responses as tracked hands",()=>{
  const s=new HandSignal();
  s.add(0,0,null);
  for(let i=1;i<=20;i++)s.add(i*50-(i===20?201:i),i*50,null);
  assert.deepEqual(s.read(1000),{replies:20,usable:0,left:0,right:0,p95:19});
});
test("signal discards coordinates immediately and restarts after stop",()=>{
  const s=new HandSignal();
  const point={x:.123456,y:.98765,forearm:.5};
  for(let i=0;i<=300;i++)s.add(i*10,i*10,[point,point]);
  assert.equal(s.samples.length,100);
  assert(!JSON.stringify(s).includes("forearm"));
  assert(!JSON.stringify(s).includes(".123456"));
  s.reset();
  assert.equal(s.samples.length,0);
  assert.equal(s.read(5010),null);
  assert.equal(s.add(0,1,[null,point]),true);
});
test("time rejects and absent hands partition all replies and elbow support needs a fresh wrist",()=>{
  const s=new HandSignal();
  s.add(0,0,null);
  s.add(100,300,[{forearm:.3}]);
  s.add(400,410,null);
  s.add(450,460,[{forearm:.4},{forearm:.6}]);
  s.add(450,470,[{forearm:.4}]);
  s.add(500,520,[{}]);
  assert.deepEqual(s.diagnostics(1000),{replies:5,usable:2,left:2,right:1,p95:200,delayed:2,supported:1,missing:1});
  s.reset();
  assert.equal(s.diagnostics(3000),null);
});
