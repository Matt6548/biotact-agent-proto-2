import {execFileSync} from "node:child_process";
import {mkdirSync} from "node:fs";
import {join} from "node:path";
import {holdout} from "./holdout.mjs";

const dir=process.argv[2];
mkdirSync(dir);
for(const {file,dir:folder} of holdout){
  execFileSync("curl",["-fsSL","--retry","3","--max-time","90","-A",
    "SvechaLocalTest/1.0 (https://github.com/Matt6548/biotact-agent-proto-2)",
    "https://upload.wikimedia.org/wikipedia/commons/"+folder+"/"+file,"-o",join(dir,file)]);
}
