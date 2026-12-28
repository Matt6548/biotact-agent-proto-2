import test from "node:test";
import assert from "node:assert/strict";
import account from "../api/account.js";
import {createAccount} from "../server/account-handler.js";

const host="preview.example",project="prj_AwqQytYivwcbAabIpao6DrLjlHeg";
Object.assign(process.env,{VERCEL_PROJECT_ID:project,VERCEL_ENV:"preview",VERCEL_URL:host});
delete process.env.SVECHA_PREVIEW_DB;
const email="test@example.invalid";
const request={action:"request",email,adult:true},verify={action:"verify",email,otp:"024680"};
const token="__Secure-neon-auth.session_token=0123456789abcdefghijklmnopqrstuvwxyz";
const user={id:"abc",email,emailVerified:true};
const expiresAt=new Date(Date.now()+3600000).toISOString();
const data={user,session:{id:"first",userId:user.id,expiresAt}};
const saved="__Host-svecha="+Buffer.from(token).toString("base64url");
const tokenHeader={"Set-Cookie":token+"; Secure; HttpOnly"};

async function post(fn,body,extra={},method="POST",url="/api/account"){
  const headers={host,origin:"https://"+host,"x-svecha":"1","content-type":"application/json","sec-fetch-site":"same-origin",...extra};
  const out={};
  return fn({method,body,headers,url},{
    setHeader(k,v){out[k]=v;},status(status){this.statusCode=status;return this;},
    json(data){return {status:this.statusCode,data,out};}
  });
}
function gate(){
  const active=new Set();
  let sent=0;
  return {
    async admit(action,ip,mail,binding){
      if(action==="send"){
        if(++sent>2)return 429;
        active.add(binding);return 200;
      }
      return active.has(binding)?200:401;
    },
    async consume(binding){return active.delete(binding);},
    async remove(){throw Error("Unexpected removal");}
  };
}
const readNonce=res=>res.out["Set-Cookie"].find(s=>s.startsWith("__Host-svecha-code=")).split(";")[0];
function provider(t,sessionData=data){
  return t.mock.method(globalThis,"fetch",async(url,opts)=>{
    assert.equal(opts.redirect,"error");
    assert.equal(opts.cache,"no-store");
    if(url.endsWith("/sign-in/email-otp"))return Response.json({user,token},{headers:tokenHeader});
    if(url.endsWith("/get-session"))return Response.json(sessionData);
    return Response.json({success:true});
  });
}
test("Account: wrong project, origin, method, content, size, credentials and extra fields stop locally",async t=>{
  const net=t.mock.method(globalThis,"fetch",()=>{throw Error();});
  process.env.VERCEL_ENV="production";
  assert.equal((await post(account,verify)).status,503);
  process.env.VERCEL_ENV="preview";
  process.env.VERCEL_PROJECT_ID="public";
  assert.equal((await post(account,request)).status,503);
  process.env.VERCEL_PROJECT_ID=project;
  assert.equal((await post(account,verify,{},"GET")).status,405);
  for(const h of [{host:"external"},{origin:"null"},{"sec-fetch-site":"same-site"},{"x-svecha":""}])
    assert.equal((await post(account,verify,h)).status,403);
  assert.equal((await post(account,request,{},"POST","/api/account?test")).status,400);
  assert.equal((await post(account,verify,{"content-type":"text/plain"})).status,415);
  assert.equal((await post(account,verify,{"content-length":"1025"})).status,413);
  for(const bad of [null,{action:"constructor"},{...verify,coordinates:[]},{...verify,otp:123456},{...request,adult:false},
    {action:"request",email},{action:"remove",email,otp:"000000"},{action:"requestRemoval",id:"abc"}])
    assert.equal((await post(account,bad)).status,400);
  for(const email of ["a@@b.co","a@b.co,c@d.co","a@b.co\n","a@b..co","mail<>@example.org",".a@example.org","a@-example.org"])
    assert.equal((await post(account,{...request,email})).status,400);
  assert.equal((await post(account,request)).status,503); // no shared store
  assert.equal(net.mock.callCount(),0);
});

test("Account: two instances share limits, bind the browser and consume once, no private fields returned",async t=>{
  const db=gate(),first=createAccount(()=>db),second=createAccount(()=>db),net=provider(t);
  const challenge=await post(first,request);
  assert.equal(challenge.status,200);
  assert.match(challenge.out["Set-Cookie"][0],/HttpOnly; Secure; SameSite=Strict; Max-Age=300$/);
  const cookie=readNonce(challenge);
  assert.equal((await post(second,verify)).status,401);
  assert.equal((await post(second,{...verify,email:"other@example.invalid"},{cookie})).status,401);
  const login=await post(second,verify,{cookie});
  assert.match(login.data.profile,/^[0-9a-f]{32}$/);
  assert.deepEqual(Object.keys(login.data),["ok","profile"]);
  assert.match(login.out["Set-Cookie"][1],/^__Host-svecha=.+; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800$/);
  assert.equal((await post(first,verify,{cookie})).status,401);
  const restored=await post(first,{action:"session"},{cookie:"other=1; "+saved});
  assert.deepEqual(restored.data,login.data);
  assert.equal(restored.out["Cache-Control"],"private, no-store");
  const logout=await post(second,{action:"logout"},{cookie:saved});
  assert.ok(logout.out["Set-Cookie"].every(s=>s.endsWith("Max-Age=0")));
  assert.deepEqual(net.mock.calls.map(v=>v.arguments[1].headers.Cookie),[undefined,undefined,token,token,token]);
  assert.deepEqual(JSON.parse(net.mock.calls[0].arguments[1].body),{type:"sign-in",email});
  assert.equal((await post(first,request)).status,200);
  const limited=await post(second,request);
  assert.equal(limited.status,429);
  assert.equal(limited.out["Retry-After"],"60");
  assert.equal(net.mock.callCount(),6);
});

test("Account: malformed, duplicate or unrelated cookies do not reach provider",async t=>{
  const net=provider(t);
  for(const cookie of [saved+"!",saved+"; "+saved,"__Host-svecha=bad","__Host-svecha="+Buffer.from(token.replace("neon-auth","another")).toString("base64url")])
    assert.equal((await post(account,{action:"session"},{cookie})).data.profile,null);
  assert.equal(net.mock.callCount(),0);
});

test("Account: verified email, live session, matching IDs and correct recipient are required",async t=>{
  const db=gate(),fn=createAccount(()=>db);
  let sessionData;
  t.mock.method(globalThis,"fetch",async url=>url.endsWith("/get-session")?
    Response.json(sessionData):Response.json({user,success:true},{headers:tokenHeader}));
  const cookie=readNonce(await post(fn,request));
  for(const u of [{...user,emailVerified:false},{...user,email:"elsewhere@example.invalid"},{...user,id:"xyz"},{...user,banned:true}]){
    sessionData={user:u,session:{...data.session,userId:u.id}};
    assert.equal((await post(fn,verify,{cookie})).status,401);
  }
  for(const s of [{userId:"other"},{expiresAt:"2001-01-01"},{impersonatedBy:"test"}]){
    sessionData={user,session:{...data.session,...s}};
    assert.equal((await post(fn,verify,{cookie})).status,401);
  }
});

test("Account: deletion needs a separate code bound to the current account and two distinct sessions",async t=>{
  const db=gate(),fn=createAccount(()=>db);
  const removed=[];
  db.remove=async(...ids)=>{removed.push(ids);return true;};
  const newer=token+"2";
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    if(url.endsWith("/get-session"))return Response.json(options.headers.Cookie===newer?
      {user,session:{...data.session,id:"second"}}:data);
    if(url.endsWith("/sign-in/email-otp"))return Response.json({user},{headers:{"Set-Cookie":newer+"; Secure; HttpOnly"}});
    return Response.json({success:true});
  });
  const start={action:"requestRemoval"},end={action:"remove",otp:"012345"};
  assert.equal((await post(fn,start)).status,401);
  const login=readNonce(await post(fn,request));
  assert.equal((await post(fn,end,{cookie:saved+"; "+login})).status,401);
  const cookie=saved+"; "+readNonce(await post(fn,start,{cookie:saved}));
  assert.equal((await post(fn,verify,{cookie})).status,401);
  const result=await post(fn,end,{cookie});
  assert.deepEqual(result.data,{ok:true,removed:true});
  assert.deepEqual(removed,[["first","second"]]);
  assert.ok(result.out["Set-Cookie"].every(x=>x.endsWith("Max-Age=0")));
});

test("Account: provider outage clears local session and never reports successful revocation",async t=>{
  t.mock.method(globalThis,"fetch",async()=>{throw Error("private upstream error");});
  const result=await post(account,{action:"logout"},{cookie:saved});
  assert.equal(result.status,503);
  assert.deepEqual(result.data,{ok:false});
  assert.ok(result.out["Set-Cookie"].every(v=>v.endsWith("Max-Age=0")));
});
