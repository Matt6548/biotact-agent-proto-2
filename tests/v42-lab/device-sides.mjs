// Real built UI and field.js. Clock, stream and Worker results are synthetic.
// Exercise actual JSON export without any physical camera or sensor recording.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const origin='http://127.0.0.1:4182';
const browser=await chromium.launch({executablePath:process.env.CANDLE_E2E_CHROMIUM_PATH||undefined});
const rows=[];
try {
  for (const [language,width,reverse=false] of [['ru',1366],['uz',320],['en',390],['uz',360,true]]) {
    const p=await browser.newPage({viewport:{width,height:750},reducedMotion:'reduce'});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',route=>{
      if(new URL(route.request().url()).origin===origin)return route.continue();
      errors.push('external'); return route.abort();
    });
    await p.addInitScript(()=>{
      Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
        const c=document.createElement('canvas'); c.width=640; c.height=480;
        const live=c.captureStream(1);
        c.getContext('2d').fillRect(0,0,640,480);
        return live;
      }});
      window.Worker=class {
        postMessage({type,bitmap}){
          bitmap?.close();
          if(type!=='init')return;
          window.emitPose=data=>this.onmessage({data:{type:'result',...data}});
          this.onmessage({data:{type:'ready',delegate:'CPU'}});
        }
        terminate(){}
      };
    });
    await p.goto(origin+'/?lang='+language);
    await p.locator('#primary-action').click();
    await p.waitForFunction(()=>document.querySelector('#camera-card').dataset.camera==='on');
    const details=await p.evaluate(reverse=>{
      const $=s=>document.querySelector(s);
      const saved=performance.now.bind(performance);
      let now=20000;
      performance.now=()=>now;
      function send(index,delta,mask=0){
        const l=Array(33).fill(null), w=Array(33).fill(null);
        for(const i of [11,12,13,14,15,16,23,24])l[i]={x:.5,y:.5,z:0,visibility:.98};
        for(const [i,x] of [[11,-.25],[12,.25],[23,-.16],[24,.16]])w[i]={x,y:i<20?.2:.68,z:0};
        w[15]={x:-.25,y:.2,z:-.15}; w[16]={x:.25,y:.2,z:-.15};
        w[index].z-=delta;
        for(let i=0;i<4;i++)if(mask & 1<<i)l[13+i].visibility=.64;
        emitPose({timestampMs:now-20,landmarks:l,worldLandmarks:w});
      }
      try{
        for(let i=0;i<35;i++){send(15,0);now+=33;}
        const control=document.querySelector('aside:last-of-type button');
        const start=now+5000;
        control.click();
        now=start+50;
        send(15,0,10);
        const labels=[];
        for(const [slot,index] of [[6,15],[13,16],[20,15],[27,16],[46,15],[53,16]]){
          now=start+slot*1000;
          const x=[...Array(32).fill(0),.08,.16,.24,.32,.4,.4,.4,.4,.4,
            ...Array.from({length:30},(_,k)=>.4*(1-(k+1)/30)),...Array(10).fill(0)];
          for(const d of x){send(reverse ? 31-index : index,d);now+=33;}
          labels.push($('#last-strike').textContent);
        }
        const movements=Number($('#live-count').textContent);
        now=start+65001;
        emitPose({timestampMs:now-20});
        const bounds=$('aside:last-of-type a').getBoundingClientRect();
        return {labels,movements,fits:bounds.left>=0 && bounds.right<=innerWidth+1 && bounds.height>0};
      }finally{performance.now=saved;}
    },reverse);
    const link=p.locator('aside:last-of-type a[download]');
    const [file]=await Promise.all([p.waitForEvent('download'),link.click()]);
    const report=JSON.parse(await readFile(await file.path(),'utf8'));
    assert.equal(report.armMasks[10],1);
    assert.equal(report.armMasks.reduce((a,b)=>a+b,0)+report.unknownVisibility,report.seconds.reduce((a,b)=>a+b.results,0));
    assert.equal(report.firstFreshAfterRevealMs,null); // no 39 s cue in this fast synthetic trial
    assert.ok(report.events.every(e=>e.replyMs-e.observedMs===20));
    const sides=report.events.map(e=>e.side).join('');
    const matches=report.slots.filter(s=>s.matching===1 && s.events===1).length;
    const row={language,width,reverse,...details,sides,matches,stopped:report.tracksStopped && report.workersStopped,errors};
    console.log('FIELD_SIDES '+JSON.stringify(row));
    rows.push(row);
    await p.close();
  }
  for (const r of rows) {
    assert.deepEqual(r.errors,[]);
    assert.equal(r.movements,6);
    assert.equal(r.sides,r.reverse?'RLRLRL':'LRLRLR');
    assert.equal(r.matches,r.reverse?0:6);
    assert.ok(r.stopped && r.fits);
  }
} finally {await browser.close();}
