// Run from the project root after npm ci. Both routes use the product scenes.
// Direct manipulation only. --3d adds the articulated film to the offline file.
// No worker, WebAssembly, camera runtime or external asset in either edition.
import {build} from "vite";
import {readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import assert from "node:assert/strict";

const rain=process.argv.includes("--rain");
const still=process.argv.includes("--still");
const ink=!still && process.argv.includes("--ink");
const articulated=!still && !ink && process.argv.includes("--3d");
const read=path=>readFileSync(path,"utf8");
async function page(route,entry){
  const html=read(route+"/index.html").split("<body>")[1].split("<script")[0];
  const built=await build({
    configFile:false,mode:articulated&&entry==="story"?"school":"portable",publicDir:false,logLevel:"error",
    build:{write:false,minify:true,target:"es2022",
      lib:{entry:resolve(entry==="reel"?"src/still":entry==="player"?"src/ink":"src/air",entry+".js"),formats:["iife"],name:"Svecha"}}
  });
  const files=built.flatMap(result=>result.output);
  const js=files.filter(file=>file.type==="chunk");
  const css=files.find(file=>file.fileName.endsWith(".css"));
  assert.equal(js.length,1);
  assert(css && js[0].code.includes("data:image/webp;base64,"));
  const banned=js[0].code.match(/getUserMedia|pose-worker|new Worker|\.wasm|<\/script/i);
  assert(!banned,banned?.[0]);
  assert.equal(js[0].code.includes("WebGLRenderer"),articulated&&entry==="story");
  return {html,css:css.source,js:js[0].code};
}
const film=rain?{css:"",html:"",js:""}:still?await page("still","reel"):ink?await page("ink","player"):await page("legend","story");
const play=await page("air","main");
if(rain)play.html=play.html
  .replace("/air/after-rain.webp","data:image/webp;base64,"+readFileSync("public/air/after-rain.webp").toString("base64"))
  .replace("/air/after-rain.webm","data:video/webm;base64,"+readFileSync("public/air/after-rain.webm").toString("base64"));
const output=`<!doctype html><html lang="ru"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>СВЕЧА</title>
<!-- ${read("public/third-party/ANIME-MIT.txt")} -->
${articulated?"<!-- "+read("public/third-party/THREE-MIT.txt")+read("public/third-party/web-ar-hand-tracking-MIT.txt")+" -->":""}
</head><body ${rain?"data-rain":""}>
<template id="film-page"><style>${film.css}</style>${film.html}</template>
<template id="play-page"><style>${play.css}
${rain?"#legend-link,#ink-link,#still-link":"#film"},#camera,.practice,.local,[data-t=instruction],#scene,${still?"#legend-link,#ink-link":ink?"#still-link,#legend-link":"#still-link,#ink-link"}{display:none!important}
#language{margin-left:auto}
</style>${play.html}</template>
<script>
const showPlay=${rain}||new URLSearchParams(location.search).has("play");
const layout=document.getElementById(showPlay?"play-page":"film-page");
document.body.replaceChildren(layout.content.cloneNode(true));
if(showPlay){
  ${play.js}
}else{
  ${film.js}
}
const suffix="?lang="+document.documentElement.lang;
for(const a of document.querySelectorAll("a")){
  if(${rain})a.removeAttribute("href");
  else a.href=suffix+(showPlay?"":"&play");
}
</script></body></html>`;
writeFileSync(process.argv.slice(2).find(arg=>!arg.startsWith("--"))??"SVECHA-School.html",output);
