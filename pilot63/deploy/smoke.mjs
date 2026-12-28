import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
const ref="Q00",origin='https://svecha-dojo-63.vercel.app',day=Math.floor((Date.now()+18000000)/86400000);
const test={ref,invite:process.env.S63_QA,browser:randomBytes(24).toString('hex'),action:'save',revision:1,consent:'v63.1',record:'S63.Q00.T.'+day+'.511.3.4.5110.F.N.G.Y.0'};
async function check(p,status,state){
 const res=await fetch(origin+'/api/score',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify({...test,...p})});
 console.log("S63",state,res.status);assert.equal(res.status,status);assert.equal((await res.json()).state,state);
}
await check({consent:false},400,'invalid');
await check({image:'not accepted'},400,'invalid');
await check({},200,'saved');
await check({},200,'saved');
await check({browser:'a'.repeat(48)},409,'unavailable');
await check({revision:2,record:test.record.replace('.G.Y.','.A.Y.')},200,'saved');
await check({record:'',action:'withdraw',consent:false},200,'removed');
await check({},409,'unavailable');
