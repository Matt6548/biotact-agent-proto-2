import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
export function desk(){
 const src=readFileSync('dojo/record.mjs','utf8').replace(/^export /gm,'');
 return readFileSync('scripts/dojo-desk.html','utf8').replace('/*record*/',()=>src);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const file=process.argv[2];
 if(!file||!file.endsWith('.html')||['dist','public','dojo'].some(x=>resolve(file).startsWith(resolve(x)+sep)))throw Error('Pass a private HTML destination');
 writeFileSync(file,desk(),{flag:'wx'});
}
