import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,writeFileSync,rmSync,symlinkSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {audit} from "../scripts/release-guard.mjs";
test("release guard rejects credentials, raw pilot files, symlinks and recording in publisher mode",t=>{
  const root=mkdtempSync(join(tmpdir(),"release-"));
  t.after(()=>rmSync(root,{force:true,recursive:true}));
  const save=(name,value)=>writeFileSync(join(root,name),value);
  save("one.js","localStorage.clear()");
  assert.equal(audit(root).count,1);
  assert.throws(()=>audit(root,true),/isolation/);
  save("one.js","ghp_"+"x".repeat(36));
  assert.throws(()=>audit(root),/credential/);
  for(const value of ["SVECHA_PREVIEW_DB","svecha_rpc.remove_self","__Secure-neon-auth.session_token"]){
    save("one.js",value);assert.throws(()=>audit(root),/credential/);
  }
  save("one.js","ok");
  for(const name of [".env.production","P01.solo.json","svecha-pilot.json","secret.key"]){
    save(name,"data");assert.throws(()=>audit(root));rmSync(join(root,name));
  }
  if(process.platform!=="win32"){
    symlinkSync(join(root,"one.js"),join(root,"two.js"));
    assert.throws(()=>audit(root),/Symlinks/);
  }
});
