import {createHash,randomBytes} from "node:crypto";
import {isIP} from "node:net";

const provider="https://ep-royal-scene-bh2yjxge.neonauth.c-10.eu-central-1.aws.neon.tech/neondb/auth";
const project="prj_AwqQytYivwcbAabIpao6DrLjlHeg";
const key="__Host-svecha", challengeKey="__Host-svecha-code";
const token=/^__Secure-neon-auth\.session_token=[A-Za-z0-9_.%+/=-]{10,3000}$/;
const fingerprint=value=>createHash("sha256").update(value).digest("hex");
const fields={request:"action,adult,email",verify:"action,email,otp",session:"action",logout:"action",
  requestRemoval:"action",remove:"action,otp"};

function readCookie(raw,name){
  const prefix=name+"=";
  const matches=raw?.split(/;\s*/).filter(v=>v.startsWith(prefix))||[];
  if(matches.length!==1)return "";
  const encoded=matches[0].slice(prefix.length);
  if(!encoded||encoded.length>4096||!/^[\w-]+$/.test(encoded))return "";
  const value=Buffer.from(encoded,"base64url").toString();
  return Buffer.from(value).toString("base64url")===encoded?value:"";
}
function cookie(name,value){
  const data=Buffer.from(value).toString("base64url");
  return name+"="+data+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+
    (data?(name===key?28800:300):0);
}
function validMail(value){
  if(typeof value!=="string"||value.length>254||value!==value.trim())return false;
  const [local,domain,...rest]=value.split("@");
  return !rest.length && !!domain && !value.includes("..") && !local.startsWith(".") && !local.endsWith(".") &&
    /^[A-Za-z0-9._%+-]{1,64}$/.test(local) && domain.includes(".") &&
    domain.split(".").every(part=>/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(part));
}
function identity(data){
  const u=data?.user,s=data?.session;
  if(!u?.id||typeof u.id!=="string"||!validMail(u.email)||u.emailVerified!==true||
    !s?.id||u.id!==s.userId||s.impersonatedBy||u.banned||
    !(Date.parse(s.expiresAt)>Date.now()))return null;
  return {id:u.id,email:u.email.toLowerCase(),sid:s.id};
}

export function createAccount(openStore){
  return async function account(req,res){
    res.setHeader("Cache-Control","private, no-store");
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Content-Security-Policy","default-src 'none'; frame-ancestors 'none'");
    res.setHeader("Referrer-Policy","no-referrer");
    const reply=(status,result)=>res.status(status).json(result);
    const fail=(status=400)=>{
      if(status===429)res.setHeader("Retry-After","60");
      return reply(status,{ok:false});
    };
    const host=process.env.VERCEL_URL,h=req.headers;
    if(process.env.VERCEL_ENV!=="preview"||!host||process.env.VERCEL_PROJECT_ID!==project)return fail(503);
    if(req.url?.includes("?"))return fail();
    if(req.method!=="POST"){res.setHeader("Allow","POST");return fail(405);}
    const origin="https://"+host;
    if(h.host!==host||h.origin!==origin||h["sec-fetch-site"]!=="same-origin"||h["x-svecha"]!=="1")return fail(403);
    if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(h["content-type"]||""))return fail(415);
    if(h["content-encoding"]||Number(h["content-length"])>1024)return fail(413);
    const cookies=new Map();
    function set(name,value=""){
      cookies.set(name,cookie(name,value));
      res.setHeader("Set-Cookie",[...cookies.values()]);
    }
    const clear=()=>{set(key);set(challengeKey);};
    try{
      const body=req.body;
      if(!body||typeof body!=="object"||Array.isArray(body)||Buffer.byteLength(JSON.stringify(body))>1024)return fail();
      const {action,otp}=body;
      if(typeof action!=="string"||!Object.hasOwn(fields,action)||Object.keys(body).sort().join(",")!==fields[action])return fail();
      if(action==="request"&&body.adult!==true)return fail();
      const closing=action==="requestRemoval"||action==="remove";
      const sending=action==="request"||action==="requestRemoval";
      if((action==="verify"||action==="remove")&&(typeof otp!=="string"||!/^\d{6}$/.test(otp)))return fail();
      if((action==="request"||action==="verify")&&!validMail(body.email))return fail();
      const saved=readCookie(h.cookie,key);
      const session=token.test(saved)?saved:"";
      const call=async(path,params,auth)=>{
        const resp=await fetch(provider+path,{
          method:params?"POST":"GET",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(7000),
          headers:{Origin:origin,Accept:"application/json",...(params?{"Content-Type":"application/json"}:{}),...(auth?{Cookie:auth}:{})},
          body:params?JSON.stringify(params):undefined
        });
        const data=resp.ok?await resp.json():null;
        const tokens=resp.headers.getSetCookie().map(v=>v.split(";")[0]).filter(v=>token.test(v));
        return {data,status:resp.status,session:tokens.length===1?tokens[0]:""};
      };
      if(action==="logout"){
        clear(); // Never leave a usable local cookie on a shared device after a failed sign-out.
        if(session){
          const r=await call("/sign-out",{},session);
          if(!r.data?.success&&r.status!==401)return fail(502);
        }
        return reply(200,{ok:true});
      }
      const profile=user=>reply(200,{ok:true,profile:user?fingerprint("svecha-local:"+user.id).slice(0,32):null});
      let current;
      if(action==="session"||closing){
        if(!session)return closing?fail(401):profile(null);
        const old=await call("/get-session",null,session);
        if(old.status===429)return fail(429);
        if(old.status!==200&&old.status!==401)return fail(502);
        current=identity(old.data);
        if(!current){clear();return closing?fail(401):profile(null);}
        if(action==="session"){
          if(old.session)set(key,old.session);
          return profile(current);
        }
      }
      // A sign-in code cannot authorize account deletion. Bind the request to
      // this browser, deployment, purpose and (for removal) the existing session.
      const email=closing?current.email:body.email.toLowerCase();
      const nonce=sending?randomBytes(32).toString("hex"):readCookie(h.cookie,challengeKey);
      if(!/^[a-f0-9]{64}$/.test(nonce))return fail(401);
      const binding=fingerprint(JSON.stringify([origin,closing?"remove":"login",current?.sid||"",email,nonce]));
      const ip=h["x-vercel-forwarded-for"];
      const status=await openStore().admit(sending?"send":"verify",isIP(ip||"")?ip:"shared",email,binding);
      if(status!==200)return fail([401,429].includes(status)?status:503);
      if(sending){
        const r=await call("/email-otp/send-verification-otp",{type:"sign-in",email});
        if(r.status===429)return fail(429);
        if(r.data?.success!==true)return fail(502);
        set(challengeKey,nonce);
        return reply(200,{ok:true});
      }
      const login=await call("/sign-in/email-otp",{email,otp,name:"Svecha"});
      if(login.status===429)return fail(429);
      if(!login.session||login.data?.user?.emailVerified!==true||
        login.data?.user?.email?.toLowerCase()!==email)return fail(login.status>=500?502:401);
      let accepted=false;
      try{
        const checked=await call("/get-session",null,login.session);
        const fresh=identity(checked.data);
        if(checked.status===429)return fail(429);
        if(!fresh||fresh.email!==email||fresh.id!==login.data.user.id||
          (closing&&(fresh.id!==current.id||fresh.sid===current.sid)))return fail(checked.status>=500?502:401);
        if(!await openStore().consume(binding))return fail(401);
        set(challengeKey);
        if(closing){
          if(!await openStore().remove(current.sid,fresh.sid))return fail(409);
          accepted=true;
          clear();
          return reply(200,{ok:true,removed:true});
        }
        accepted=true;
        set(key,checked.session||login.session);
        return profile(fresh);
      }finally{
        if(!accepted)await call("/sign-out",{},login.session).catch(()=>{});
      }
    }catch{return fail(503);}
  };
}
