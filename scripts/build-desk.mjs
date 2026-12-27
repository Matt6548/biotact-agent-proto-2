// Standalone operator tool. Same acceptance code as the CLI, no external assets.
import {build} from "vite";
import {writeFileSync,readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
const [r]=await build({configFile:false,publicDir:false,logLevel:"error",build:{write:false,
  lib:{entry:"scripts/desk.js",name:"PilotDesk",formats:["iife"]}}});
const js=r.output[0].code.replaceAll("\r\n","\n");
assert(!/localStorage|fetch\(|sendBeacon|WebSocket|<\/script/.test(js));
const sha=createHash("sha256").update(js).digest("base64");
const html=readFileSync("scripts/desk.html","utf8").replace("SCRIPT_HASH",sha)
  .replace("<!--bundle-->",()=>"<script>"+js+"</script>");
assert(html.includes(sha)&&html.includes(js));
writeFileSync(process.argv[2]||"SVECHA-Desk-6.html",html);
