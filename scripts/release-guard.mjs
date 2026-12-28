import {readFileSync,readdirSync,lstatSync} from "node:fs";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
// Distribution sanity check, not a general secret detector. Never print contents.
export function audit(folder,publisher=false){
  let count=0,bytes=0;
  function visit(file){
    const stats=lstatSync(file);
    if(stats.isSymbolicLink())throw Error("Symlinks not allowed");
    if(stats.isDirectory()){
      for(const name of readdirSync(file)){
        if(/^(?:\.env|\.git|node_modules|private-pilot|svecha-pilot|P\d\d\.)|\.(?:sql|sqlite|map|log|key|pem|pfx|p12|har|trace|zip|y4m)$/i.test(name))
          throw Error("Private or development artifact");
        visit(join(file,name));
      }
      return;
    }
    if(!stats.isFile())throw Error("Unexpected entry");
    count++;bytes+=stats.size;
    if(!/\.(html|css|json|svg|js|mjs|txt)$/i.test(file))return;
    const body=readFileSync(file,"utf8");
    if(/SVECHA_PREVIEW_DB|svecha_rpc\.|__Secure-neon-auth\.session_token|-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|sk_live_|re_)[a-zA-Z0-9_-]{30,}|postgres(?:ql)?:\/\/[^\s/]+:[^\s/]+@|AKIA[0-9A-Z]{16}/.test(body))
      throw Error("Possible credential in release");
    if(publisher && /getUserMedia|\/api\/account|svecha\.arcade\.pilot|localStorage|indexedDB|sendBeacon|WebSocket|\bfetch\(|XMLHttpRequest|sessionStorage/i.test(body))
      throw Error("Publisher isolation failure");
  }
  visit(folder);
  if(!count)throw Error("Empty output");
  return {count,bytes};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  console.log(audit(process.argv[2]||"dist",process.argv.includes("--publisher")));
