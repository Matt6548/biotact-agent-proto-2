// Keep the guest pilot separate from the account and publisher bundles.
// Reuse the pinned V6.1 worker, masked mentor and flame renderer from Vite.
import {copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
const out=process.argv[2]||'dist', assets=join(out,'assets'), target=join(out,'dojo');
const names=readdirSync(assets);
function asset(prefix,ext){
  const found=names.filter(f=>f.startsWith(prefix+'-')&&f.endsWith('.'+ext));
  if(found.length!==1)throw Error('Unresolved dojo asset '+prefix+' '+ext);
  return '../assets/'+found[0];
}
mkdirSync(target,{recursive:true});
for(const f of ['index.html','dojo.css','motion.mjs','record.mjs','words.mjs','play.mjs','camera.mjs'])
  copyFileSync(join('dojo',f),join(target,f));
writeFileSync(join(target,'scene.mjs'),[
  'export {rainScene} from '+JSON.stringify(asset('rain','js'))+';',
  'export const rain='+JSON.stringify(asset('monsoon','webp'))+';',
  'export const mentor='+JSON.stringify(asset('mask','webp'))+';',
  'export const pose='+JSON.stringify(asset('pose-worker','js'))+';'
].join('\n'));
if(!readFileSync(join(out,asset('rain','js').slice(3)),'utf8').includes('rainScene'))throw Error('Missing renderer');


// V6.3 is an independent guest exercise. Do not bundle any operator assets here.
const temple=join(out,'temple');
mkdirSync(temple,{recursive:true});
for(const f of ['index.html','dojo.css','motion.mjs','record.mjs','words.mjs','play.mjs','camera.mjs','transfer.mjs','mentor.mjs','journey.mjs'])
  copyFileSync(join('temple',f),join(temple,f));
copyFileSync(join(target,'scene.mjs'),join(temple,'scene.mjs'));

// Summit has separate progress, no invitation handling and no data collector.
const summit=join(out,'summit');
mkdirSync(summit,{recursive:true});
for(const file of ['index.html','pass.webp','mark.svg','game.css','strings.mjs','engine.mjs','fire.mjs','sound.mjs','camera.mjs','frames.mjs','mirror.mjs','meter.mjs','game.mjs','path.mjs','echo.mjs','check.mjs'])
  copyFileSync(join('summit',file),join(summit,file));
