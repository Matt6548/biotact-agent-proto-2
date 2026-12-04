import fs from 'node:fs';import assert from 'node:assert/strict';
const edge=process.argv[2],a=JSON.parse(fs.readFileSync('cv-a1-evidence/'+edge+'-VIDEO.json')),b=JSON.parse(fs.readFileSync('cv-a1-evidence/'+edge+'-IMAGE.json'));
assert.equal(a.sceneHash,b.sceneHash,'identical deterministic frame descriptors and logical timestamps');
assert.equal(a.fixtureSHA256,b.fixtureSHA256);assert.equal(a.dualGitBlob,b.dualGitBlob);
const scenes=a.scenes.map(v=>{const w=b.scenes.find(x=>x.label===v.label);assert.equal(v.frames,w.frames);return {label:v.label,frames:v.frames,expectedTwo:v.expectedTwo,video:v,image:w};});
const out={edge,sceneHash:a.sceneHash,scenes,video:a.timings,image:b.timings,videoMemory:a.memory,imageMemory:b.memory,privacy:{video:a.attempts,image:b.attempts},deltaP90Ms:b.timings.roundTrip.p90-a.timings.roundTrip.p90};
fs.writeFileSync('cv-a1-evidence/paired-'+edge+'.json',JSON.stringify(out,null,2));console.log('CV_A1_PAIR '+JSON.stringify({...out,scenes:scenes.filter(x=>/hidden|genuine|single-0.4-|dual-occluded-motion/.test(x.label)),videoMemory:undefined,imageMemory:undefined}));
