// Explicit static allowlist. Run from repo root with node guest/build.mjs.
import {mkdir,copyFile,writeFile} from "node:fs/promises";
const root=new URL("../",import.meta.url);
const dest=new URL("../guest-dist/",import.meta.url);
await mkdir(dest);
for(const f of ["index.html","guest.js","mark.svg","style.css","src/core/body-direction.js",
  ...["monsoon.webp","flow.js","body.js","wick.js","sweep.js","rain.js"].map(x=>"src/air/"+x)]){
  const out=new URL(f,dest);
  await mkdir(new URL(".",out),{recursive:true});
  await copyFile(new URL(f.startsWith("src/")?f:"guest/"+f,root),out);
}
const headers={
  "Permissions-Policy":"camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy":"default-src 'self'; connect-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; worker-src 'none'",
  "Referrer-Policy":"no-referrer",
  "X-Content-Type-Options":"nosniff",
  "X-Frame-Options":"DENY",
  "X-Robots-Tag":"noindex, nofollow"
};
await writeFile(new URL("vercel.json",dest),JSON.stringify({framework:null,headers:[{source:"/(.*)",headers:Object.entries(headers).map(([key,value])=>({key,value}))}]}));
