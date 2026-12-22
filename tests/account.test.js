import test from "node:test";
import assert from "node:assert/strict";
import account from "../api/account.js";

process.env.VERCEL_PROJECT_ID="prj_AwqQytYivwcbAabIpao6DrLjlHeg";
const host="preview.example";
process.env.VERCEL_ENV="preview";
process.env.VERCEL_URL=host;
async function post(body,extra={},method="POST"){
  const headers={host,origin:"https://"+host,"x-svecha":"1","content-type":"application/json","sec-fetch-site":"same-origin",...extra};
  const out={};
  return account({method,body,headers},{
    setHeader(k,v){out[k]=v;},status(status){this.statusCode=status;return this;},
    json(data){return {status:this.statusCode,data,out};}
  });
}
const email="test@example.invalid",verify={action:"verify",email,otp:"024680"};
const token="__Secure-neon-auth.session_token=0123456789abcdefghijklmnopqrstuvwxyz";

test("Account: fail closed before network for wrong deployment, origin, content or fields",async t=>{
  const net=t.mock.method(globalThis,"fetch",()=>{throw Error();});
  process.env.VERCEL_ENV="production";
  assert.equal((await post(verify)).status,503);
  process.env.VERCEL_ENV="preview";
  assert.equal((await post(verify,{},"GET")).status,405);
  for(const h of [{host:"external"},{origin:"null"},{"sec-fetch-site":"same-site"},{"x-svecha":""}])
    assert.equal((await post(verify,h)).status,403);
  assert.equal((await post(verify,{"content-type":"text/plain"})).status,415);
  assert.equal((await post(verify,{"content-length":"1025"})).status,413);
  for(const bad of [null,{action:"constructor"},{...verify,coordinates:[]},{...verify,otp:123456},{...verify,email:"a@@b.co"}])
    assert.equal((await post(bad)).status,400);
  assert.equal(net.mock.callCount(),0);
});

test("Account: no secrets in responses, no unrelated cookies forwarded, verified session only, logout revokes",async t=>{
  let verified=false;
  const user={id:"abc",email,emailVerified:true};
  const calls=[];
  t.mock.method(globalThis,"fetch",async (url,opts)=>{
    calls.push([url,opts.headers.Cookie]);
    if(url.endsWith("/sign-in/email-otp"))return Response.json({user:{...user,emailVerified:verified},token},{headers:{"Set-Cookie":token+"; Secure; HttpOnly"}});
    if(url.endsWith("/sign-out"))return Response.json({success:true});
    return Response.json({user,session:{userId:user.id,token}});
  });
  assert.equal((await post(verify)).status,401);
  verified=true;
  const login=await post(verify);
  assert.match(login.data.profile,/^[0-9a-f]{32}$/);
  assert.deepEqual(Object.keys(login.data),["ok","profile"]);
  assert.match(login.out["Set-Cookie"],/^__Host-svecha=.+; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800$/);
  const cookie="vercel=private; "+login.out["Set-Cookie"].split(";")[0]+"; unrelated=1";
  const restored=await post({action:"session"},{cookie});
  assert.deepEqual(restored.data,login.data);
  assert.equal(restored.out["Cache-Control"],"private, no-store");
  const logout=await post({action:"logout"},{cookie});
  assert.match(logout.out["Set-Cookie"],/Max-Age=0$/);
  assert.deepEqual(calls.map(v=>v[1]),[undefined,undefined,token,token,token]);
  assert.equal((await post({action:"session"},{cookie:"__Host-svecha=invalid"})).data.profile,null);
  assert.equal(calls.length,5);
});

test("Account: email code requests are limited and strictly scoped",async t=>{
  const calls=[];
  t.mock.method(globalThis,"fetch",async(url,opts)=>{
    calls.push([url,JSON.parse(opts.body)]);
    return Response.json({success:true});
  });
  const request={action:"request",email};
  for(const status of [200,200,429])assert.equal((await post(request)).status,status);
  assert.equal(calls.length,2);
  assert.match(calls[0][0],/\/email-otp\/send-verification-otp$/);
  assert.deepEqual(calls[0][1],{type:"sign-in",email});
});

test("Account: no OTP handler on public project, ambiguous recipients and malformed cookies stop locally",async t=>{
  const net=t.mock.method(globalThis,"fetch",()=>{throw Error();});
  const project=process.env.VERCEL_PROJECT_ID;
  try{
    process.env.VERCEL_PROJECT_ID="public-showcase";
    assert.equal((await post(verify)).status,503);
  }finally{process.env.VERCEL_PROJECT_ID=project;}
  for(const email of ["a@b.co,c@d.co","a@b.co\n","a@b..co","mail<>@example.org"]){
    assert.equal((await post({action:"request",email})).status,400);
  }
  const cookie="__Host-svecha="+Buffer.from(token).toString("base64url")+"!";
  assert.equal((await post({action:"session"},{cookie})).data.profile,null);
  assert.equal(net.mock.callCount(),0);
});

test("Account: never accept a valid session for an unexpected address",async t=>{
  t.mock.method(globalThis,"fetch",async()=>Response.json({
    user:{id:"abc",email:"elsewhere@example.invalid",emailVerified:true},
    session:{userId:"abc"}
  },{headers:{"Set-Cookie":token+"; Secure; HttpOnly"}}));
  const reply=await post(verify);
  assert.equal(reply.status,401);
  assert.equal(reply.out["Set-Cookie"],undefined);
});
