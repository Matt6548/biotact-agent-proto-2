// Run from the project root after npm ci. Both routes use the product scenes.
// This export only carries the lightweight render and direct manipulation.
import {build} from "vite";
import {readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import assert from "node:assert/strict";

const read=path=>readFileSync(path,"utf8");
async function page(route,entry){
  const html=read(route+"/index.html").split("<body>")[1].split("<script")[0];
  const built=await build({
    configFile:false,mode:"portable",publicDir:false,logLevel:"error",
    build:{write:false,minify:true,target:"es2022",
      lib:{entry:resolve("src/air",entry+".js"),formats:["iife"],name:"Svecha"}}
  });
  const files=built.flatMap(result=>result.output);
  const js=files.filter(file=>file.type==="chunk");
  const css=files.find(file=>file.fileName.endsWith(".css"));
  assert.equal(js.length,1);
  assert(css && js[0].code.includes("data:image/webp;base64,"));
  assert(!/getUserMedia|pose-worker|new Worker|\.wasm|WebGLRenderer|<\/script/i.test(js[0].code));
  return {html,css:css.source,js:js[0].code};
}
const film=await page("legend","story");
const play=await page("air","main");
const output=`<!doctype html><html lang="ru"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>СВЕЧА</title>
<!-- ${read("public/third-party/ANIME-MIT.txt")} -->
</head><body>
<template id="film-page"><style>${film.css}</style>${film.html}</template>
<template id="play-page"><style>${play.css}
#camera,.practice,.local,[data-t=instruction],#scene{display:none}
#language{margin-left:auto}
</style>${play.html}</template>
<script>
const showPlay=new URLSearchParams(location.search).has("play");
const layout=document.getElementById(showPlay?"play-page":"film-page");
document.body.replaceChildren(layout.content.cloneNode(true));
if(showPlay){
  ${play.js}
}else{
  ${film.js}
}
const suffix="?lang="+document.documentElement.lang;
for(const a of document.querySelectorAll("a"))a.href=suffix+(showPlay?"":"&play");
</script></body></html>`;
writeFileSync(process.argv[2]??"SVECHA-School.html",output);
