// Produce an allowlisted, static guest deployment from an existing build.
// No account backend, tests, invitation handlers or operator files.
import {readFileSync,writeFileSync,copyFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {audit} from './release-guard.mjs';
const [root='dist',out='summit-static']=process.argv.slice(2);
if(existsSync(out)&&readdirSync(out).length)throw Error('Use a fresh destination');
function copy(path){
  const dest=join(out,'public',path);
  mkdirSync(dirname(dest),{recursive:true});copyFileSync(join(root,path),dest);
}
for(const f of ['index.html','pass.webp','mark.svg','game.css','engine.mjs','camera.mjs','frames.mjs','mirror.mjs','meter.mjs','sound.mjs','fire.mjs','strings.mjs','game.mjs','path.mjs','echo.mjs','check.mjs'])copy('summit/'+f);
for(const f of ['motion.mjs','mentor.mjs','words.mjs'])copy('temple/'+f);
const scene=readFileSync(join(root,'temple','scene.mjs'),'utf8').split('\n').filter(row=>/^export const (mentor|pose)=/.test(row));
if(scene.length!==2)throw Error('Missing local assets');
writeFileSync(join(out,'public','temple','scene.mjs'),scene.join('\n')+'\n');
const assets=scene.map(line=>line.match(/\.\.\/(assets\/[\w.-]+)/)[1]);
const worker=assets.find(n=>n.includes('pose-worker'));
const bundle=readFileSync(join(root,worker),'utf8').match(/vision_bundle-[\w-]+\.js/)?.[0];
if(!bundle)throw Error('Missing worker runtime');
for(const file of [...assets,'assets/'+bundle])copy(file);
for(const file of readdirSync(join(root,'mediapipe/wasm')))if(/^(vision_wasm_(module_|nosimd_)?internal\.(js|wasm)|provenance\.json)$/.test(file))copy('mediapipe/wasm/'+file);
for(const file of ['models/pose_landmarker_lite.task','models/pose_landmarker_lite.provenance.txt','third-party/LICENSE-MEDIAPIPE.txt'])copy(file);
const {headers}=JSON.parse(readFileSync('vercel.json','utf8'));
headers[0].headers.push({key:'X-Robots-Tag',value:'noindex, nofollow'});
writeFileSync(join(out,'vercel.json'),JSON.stringify({headers,redirects:[{source:'/',destination:'/summit/',permanent:false}]}));
console.log(audit(out));
