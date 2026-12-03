import test from 'node:test';
import assert from 'node:assert/strict';
import {boundedInputSize} from '../src/vision/input-size.js';
test('Hand input cap preserves aspect in landscape and portrait without upscale',()=>{
 assert.deepEqual(boundedInputSize(640,480,480),{resizeWidth:480,resizeHeight:360,resizeQuality:'medium'});
 assert.deepEqual(boundedInputSize(720,1280,480),{resizeWidth:270,resizeHeight:480,resizeQuality:'medium'});
 assert.equal(boundedInputSize(320,240,480),null);
 assert.equal(boundedInputSize(1280,720,null),null);
});
test('invalid dimensions and cap never fabricate an input size',()=>{
 for(const args of [[0,720,480],[640,NaN,480],[640,480,-1],[640,480,Infinity]])assert.equal(boundedInputSize(...args),null);
});
