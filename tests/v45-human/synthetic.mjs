// Reuse the unmodified synthetic fixtures. They load a selectable engine
// from <root>/src/features/free-practice.js. Supply a lab-only adapter.
import {execFileSync} from "node:child_process";
import {mkdirSync,mkdtempSync,writeFileSync,rmSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import assert from "node:assert/strict";

const url=f=>JSON.stringify(pathToFileURL(resolve(f)).href);
mkdirSync("test-results",{recursive:true});
const scratch=mkdtempSync("test-results/relative-");
try {
  const folder=join(scratch,"src/features");
  mkdirSync(folder,{recursive:true});
  for(const mode of ["baseline","B","C","E"]){
    const adapter=`
      import {FreePracticeEngine as Game} from ${url("src/features/free-practice.js")};
      import {geometry,phaseProbe} from ${url("tests/v45-human/geometry.mjs")};
      import {relativeProbe} from ${url("tests/v45-human/relative.mjs")};
      export class FreePracticeEngine extends Game {
        probe=${mode==="E"?"relativeProbe({turn:true})":mode==="C"?"relativeProbe()":"phaseProbe(true)"};
        events=0;
        onFrame(input){
          const frame={...input,diagnostics:input.diagnostics??{frameToResultMs:25}};
          const {analysis}=super.onFrame(frame);
          const hand=this.probe(frame.timestampMs+25,geometry(frame,analysis));
          if(hand)this.events++;
          return {analysis,strike:hand?{hand:hand==="L"?"left":"right"}:null,
            response:!!hand,strikeCount:this.events};
        }
      }`;
    writeFileSync(join(folder,"free-practice.js"),adapter);
    const run=(file,prefix="")=>{
      const root=mode==="baseline"?".":scratch;
      let raw;
      try {raw=execFileSync(process.execPath,[file,root],{encoding:"utf8"});}
      catch(e){
        // Original fixtures exit 1 after writing a complete negative result.
        if(e.status!==1||!e.stdout)throw e;
        raw=e.stdout;
      }
      assert.ok(raw.startsWith(prefix));
      return JSON.parse(raw.slice(prefix.length));
    };
    const hold=run("tests/v44-lab/holdout.mjs","HOLDOUT44 ");
    const dyn=run("tests/bosh-v44/dynamic-basis-probe.mjs");
    assert.equal(hold.totals.runs,1056);
    assert.equal(dyn.supportedCases,26);
    assert.equal(dyn.unsupportedCases,4);
    const rear=dyn.result.filter(x=>x.unsupported).reduce((n,x)=>n+x.hits,0);
    const failures=dyn.result.filter(x=>!x.unsupported&&x.hits!==x.expected).map(x=>[x.case,x.hand]);
    console.log("SYNTHETIC",JSON.stringify({mode,totals:hold.totals,rear,failures,
      supportedFailures:dyn.supportedFailures,fixture:hold.fixture}));
    if(["C","E"].includes(mode)&&(hold.failures||dyn.supportedFailures||rear))process.exitCode=1;
  }
}finally{rmSync(scratch,{recursive:true,force:true});}
