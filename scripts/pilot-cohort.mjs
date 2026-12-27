import {readFileSync,readdirSync,lstatSync} from "node:fs";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {cohort} from "./cohort.mjs";
export function readRoster(folder){
  return readdirSync(folder).map(name=>{
    const m=/^P(0[1-9]|1\d|20)\.(?:(solo|help)\.json|(missing))$/.exec(name);
    if(!m)throw Error("Unexpected file");
    const file=join(folder,name),stat=lstatSync(file);
    if(!stat.isFile()||stat.size>65536||m[3]&&stat.size)throw Error("Invalid participant file");
    return {slot:Number(m[1]),kind:m[2]||m[3],raw:m[3]?null:readFileSync(file,"utf8")};
  });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  if(!process.argv[2])throw Error("Point to a private roster outside the repository");
  console.log(JSON.stringify(cohort(readRoster(process.argv[2])),null,2));
}
