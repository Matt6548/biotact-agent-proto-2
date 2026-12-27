import {build} from "vite";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
const result=await build({root:"arcade",mode:"offline-pilot",configFile:false,publicDir:false,
  logLevel:"error",build:{write:false,assetsInlineLimit:500000,modulePreload:false,target:"es2022"}});
const scripts=result.output.filter(e=>e.type==="chunk");
const styles=result.output.filter(e=>e.fileName.endsWith(".css"));
assert.equal(scripts.length,1);
assert.equal(styles.length,1);
const script=scripts[0].code.replaceAll("\r\n","\n");
const css=styles[0].source;
assert(!/getUserMedia|\/api\/account|<\/script|\bfetch\(|WebSocket|sendBeacon|new Worker/.test(script));
assert(script.includes("svecha.arcade.pilot.v1"));
assert(css.includes("data:image/webp;base64,"));
const digest=createHash("sha256").update(script).digest("base64");
const csp="default-src 'none'; script-src 'sha256-"+digest+"'; img-src data:; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'";
const html=readFileSync("arcade/index.html","utf8")
  .replace('<html lang="en">','<html lang="ru">')
  .replace('<title>SVECHA</title>','<title>SVECHA · Three Lights · Pilot</title>')
  .replace('<link rel="stylesheet" href="./play.css">',()=>'<meta http-equiv="Content-Security-Policy" content="'+csp+'"><style>'+css+'</style>')
  .replace('<script type="module" src="./play.js"></script>',()=>'<script>'+script+'</script>');
assert(html.includes(digest)&&html.includes(script));
writeFileSync(process.argv[2]||"SVECHA-Pilot-6.html",html);
