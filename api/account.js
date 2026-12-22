import {createHash} from "node:crypto";

// The only upstream is the isolated preview Auth branch. No DB or admin key.
const provider="https://ep-royal-scene-bh2yjxge.neonauth.c-10.eu-central-1.aws.neon.tech/neondb/auth";
const key="__Host-svecha";
const token=/^(?:__Secure-|__Host-)?[\w.-]{1,80}\.session_token=[A-Za-z0-9_.%+/=-]{10,3000}$/;
const fingerprint=value=>createHash("sha256").update(value).digest("hex");
const limits=new Map();

// Extra per-instance throttling. The provider also applies its own limits.
function allow(id,count,now=Date.now()){
  const k=fingerprint(id);
  if(limits.size>=2048)for(const [k,v] of limits)if(v.end<=now)limits.delete(k);
  let item=limits.get(k);
  if(!item||item.end<=now){
    if(limits.size>=2048)return false;
    item={end:now+60000,used:0};
    limits.set(k,item);
  }
  return ++item.used<=count;
}
function fromBrowser(raw){
  const saved=raw?.split(/;\s*/).find(v=>v.startsWith(key+"="))?.slice(key.length+1);
  if(!saved||saved.length>4096||!/^[\w-]+$/.test(saved))return "";
  const value=Buffer.from(saved,"base64url").toString();
  return token.test(value)&&Buffer.from(value).toString("base64url")===saved?value:"";
}
function cookie(value){
  const data=value?Buffer.from(value).toString("base64url"):"";
  return key+"="+data+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+(data?28800:0);
}
export default async function account(req,res){
  res.setHeader("Cache-Control","private, no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  const reply=(status,result)=>res.status(status).json(result);
  const fail=(status=400)=>reply(status,{ok:false});
  const host=process.env.VERCEL_URL;
  if(process.env.VERCEL_ENV!=="preview"||!host||
      process.env.VERCEL_PROJECT_ID!=="prj_AwqQytYivwcbAabIpao6DrLjlHeg")return fail(503);
  if(req.url?.includes("?"))return fail(400);
  const h=req.headers;
  const origin="https://"+host;
  if(req.method!=="POST")return fail(405);
  if(h.host!==host||h.origin!==origin||h["sec-fetch-site"]!=="same-origin"||h["x-svecha"]!=="1")return fail(403);
  if(!/^application\/json(?:;|$)/i.test(h["content-type"]||""))return fail(415);
  if(Number(h["content-length"])>1024)return fail(413);
  try{
    const body=req.body;
    if(!body||typeof body!=="object"||Array.isArray(body)||Buffer.byteLength(JSON.stringify(body))>1024)return fail();
    const {action,email,otp}=body;
    const fields={request:"action,email",verify:"action,email,otp",session:"action",logout:"action"};
    if(typeof action!=="string"||!Object.hasOwn(fields,action)||Object.keys(body).sort().join(",")!==fields[action])return fail();
    const session=fromBrowser(h.cookie);
    const call=async(path,params,auth)=>{
      const resp=await fetch(provider+path,{
        method:params?"POST":"GET",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(9000),
        headers:{Origin:origin,Accept:"application/json",...(params?{"Content-Type":"application/json"}:{}),...(auth?{Cookie:auth}:{})},
        body:params?JSON.stringify(params):undefined
      });
      const data=resp.ok?await resp.json():null;
      return {data,status:resp.status,session:resp.headers.getSetCookie().map(v=>v.split(";")[0]).find(v=>token.test(v))};
    };
    if(action==="logout"){
      if(session){
        const r=await call("/sign-out",{},session);
        if(!r.data?.success&&r.status!==401)return fail(502);
      }
      res.setHeader("Set-Cookie",cookie(""));
      return reply(200,{ok:true});
    }
    if(action==="session"&&!session)return reply(200,{ok:true,profile:null});
    let active=session;
    if(action==="request"||action==="verify"){
      if(typeof email!=="string"||email.length>254||email!==email.trim()||
          !/^[A-Za-z0-9._%+-]{1,64}@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/.test(email)||email.includes(".."))return fail();
      if(action==="verify"&&(typeof otp!=="string"||!/^\d{6}$/.test(otp)))return fail();
      const ip=h["x-vercel-forwarded-for"]||req.socket?.remoteAddress||"shared";
      if(!allow(action+":"+ip,action==="request"?8:20)||!allow(action+":"+email.toLowerCase(),action==="request"?2:5))return fail(429);
      if(action==="request"){
        const r=await call("/email-otp/send-verification-otp",{type:"sign-in",email});
        if(r.status===429)return fail(429);
        return r.data?.success?reply(200,{ok:true}):fail(502);
      }
      const r=await call("/sign-in/email-otp",{email,otp,name:"Svecha"});
      if(r.status===429)return fail(429);
      if(!r.session||!r.data?.user?.emailVerified||
         r.data.user.email?.toLowerCase()!==email.toLowerCase())return fail(r.status>=500?502:401);
      active=r.session;
    }
    const r=await call("/get-session",null,active);
    if(r.status===429)return fail(429);
    if(r.status!==200 && r.status!==401)return fail(502);
    const u=r.data?.user;
    if(!u?.id||!u.emailVerified||(action==="verify"&&u.email?.toLowerCase()!==email.toLowerCase())||!r.data?.session||u.id!==r.data.session.userId){
      res.setHeader("Set-Cookie",cookie(""));
      return action==="session"?reply(200,{ok:true,profile:null}):fail(401);
    }
    if(action==="verify"||r.session)res.setHeader("Set-Cookie",cookie(r.session||active));
    return reply(200,{ok:true,profile:fingerprint("svecha-local:"+u.id).slice(0,32)});
  }catch{return fail(503);}
}
