import test from 'node:test';
import assert from 'node:assert/strict';
import {HandForwardAnalyzer,inspectHandFraming} from '../src/vision/hand-forward-analyzer.js';
function points(w,h,x=.5,y=.5){
 const p=Array.from({length:21},()=>({x,y,z:0}));
 p[5]={x:x-w/2,y,z:0};p[17]={x:x+w/2,y,z:0};
 p[0]={x,y:y+h/2,z:0};p[9]={x,y:y-h/2,z:0};return p;
}
test('known small centered palm gives advice only, preserves quality and reset',()=>{
 const analyzer=new HandForwardAnalyzer(),p=points(.020,.026);
 assert.equal(inspectHandFraming([p]).hint,'too-small');
 const r=analyzer.analyze({hands:[p],fps:12,timestampMs:100});
 assert.equal(r.framingHint,'too-small');assert.deepEqual(r.quality,{ok:false,reasons:['hand-partly-hidden']});
 assert.equal(r.strike,null);assert.equal(r.previewMotion,null);assert.equal(r.trackingReset,true);
 assert.equal(analyzer.analyze({hands:[points(.08,.09)],fps:12,timestampMs:200}).trackingPrimed,true);
});
test('missing, ambiguous, off-center and degenerate hands are not labelled small',()=>{
 const p=points(.02,.026),a=new HandForwardAnalyzer();
 for(const [hands,hint] of [[[],'not-visible'],[[p,p],'ambiguous'],[[points(.02,.026,.04,.5)],'uncertain'],[[points(.001,.03)],'uncertain']]){
  assert.equal(inspectHandFraming(hands).hint,hint);
  assert.equal(a.analyze({hands,timestampMs:(a.lastFrameAt??0)+100,fps:12}).framingHint,undefined);
 }
 assert.equal(inspectHandFraming([points(.08,.09)]).hint,'within-geometry');
});
