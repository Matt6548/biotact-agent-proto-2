import {neon} from "@neondatabase/serverless";
import {createHash} from 'node:crypto';
import {parse} from '../lib/record.mjs';
const sha=text=>createHash('sha256').update(text).digest('hex');
export function packet(body){
 if(!body||Array.isArray(body)||typeof body!=='object')return false;
 const allowed=['ref','invite','browser','action','revision','record','consent'];
 if(Object.keys(body).length!==allowed.length||Object.keys(body).some(k=>!allowed.includes(k)))return false;
 const {ref,invite,browser,action,revision,record,consent}=body;
 if(![ref,invite,browser,action,record].every(x=>typeof x==='string')||
    !/^(P(0[1-9]|1[0-9]|20)|Q00)$/.test(ref)||!/^[A-Za-z0-9_-]{32}$/.test(invite)||
    !/^[a-f0-9]{48}$/.test(browser)||!Number.isInteger(revision)||revision<1||revision>200)return false;
 if(action==='withdraw')return record===''&&consent===false;
 if(consent!=='v63.1'||action!=='save'||record!==record.trim()||!record.startsWith('S63.'+ref+'.'))return false;
 const r=parse(ref==='Q00'?record.replace('.Q00.','.P01.'):record);
 return !!r && !(r.tries===0&&r.first!==-1);
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store, private');res.setHeader('X-Content-Type-Options','nosniff');
 const end=(status,state)=>res.status(status).json({state});
 if(req.method!=='POST')return end(405,'method');
 const h=req.headers;
 if(h.origin!=='https://svecha-dojo-63.vercel.app'||h.host!=='svecha-dojo-63.vercel.app'||
   (h['sec-fetch-site']&&h['sec-fetch-site']!=='same-origin')||!/^application\/json(?:;|$)/i.test(h['content-type']||''))return end(403,'denied');
 if(Number(h['content-length'])>1024)return end(413,'size');
 try {
  const b=req.body;
  if(!packet(b))return end(400,'invalid');
  const sql=neon(process.env.S63_WRITE);
  const [out]=await sql`select rpc.s63_collect(${b.ref},${sha(b.invite)},${sha(b.browser)},${b.action},${b.revision},${b.record}) as state`;
  return ['saved','removed'].includes(out?.state)?end(200,out.state):end(409,'unavailable');
 }catch{return end(503,'later')}
}
