import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
const b=await chromium.launch();
try{
const p=await b.newPage({offline:true,viewport:{width:1366,height:625},reducedMotion:'reduce'});
await p.goto(pathToFileURL(process.argv[2]).href);
await p.waitForSelector('body[data-ready=yes]');
console.log(await p.evaluate(async()=>{
const range=document.querySelector('#time'),states=[],frames=[];
range.value="0";range.dispatchEvent(new Event("input"));
document.querySelector('#watch').click();
let last='',time=-1;
await new Promise(resolve=>{function sample(now){
 const u=range.valueAsNumber,tag=document.querySelector('canvas').dataset.flame;
 if(last!==tag){states.push([u,tag]);last=tag}
 if(time!==u){frames.push(now);time=u}
 if(u>=11)return resolve();requestAnimationFrame(sample)
}requestAnimationFrame(sample)});
const deltas=frames.slice(1).map((x,i)=>x-frames[i]).sort((a,b)=>a-b);
return {n:frames.length,rate:1000*deltas.length/(frames.at(-1)-frames[0]),p95:deltas[Math.floor(deltas.length*.95)],max:deltas.at(-1),states};
}));
} finally { await b.close(); }
