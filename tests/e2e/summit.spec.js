import {test,expect} from '@playwright/test';
const begin=async(page,lang='ru')=>{
  await page.goto('/summit/?lang='+lang);await expect(page.locator('#loading')).toBeHidden();
};
const stage=async(page,i)=>{
  await page.click('#route');await page.locator('.choice').nth(i).click();
  if(i>=3)await page.click('#body .primary');
};
const hit=async(page,k,delay=1130)=>{
  await expect(page.locator('#play')).toHaveAttribute('data-ready','true');
  await page.keyboard.press(k);await page.waitForTimeout(Math.min(300,delay));
};
test('a clean journey through all seven stages, including memory and signals',async({page})=>{
  test.setTimeout(145000);
  await begin(page,'en');
  const steps=['rlr','aab','rlrl','albr','ralr','larbr','alarbr'];
  const keys={a:'Shift+ArrowRight',b:'Shift+ArrowLeft',r:'ArrowRight',l:'ArrowLeft'};
  for(let i=0;i<steps.length;i++){
    await stage(page,i);
    for(const [j,key] of [...steps[i]].entries()){
      if(i===4||i===6&&j%2)await expect(page.locator('#prompt')).toContainText('Now');
      await hit(page,keys[key],['a','b'].includes(key)?820:1190);
    }
    await expect(page.locator('#panel')).toBeVisible();
    await expect(page.locator('#body .metrics b').first()).toHaveText('100%');
    if(i<6)await page.keyboard.press('Escape');
  }
  await expect(page.locator('#title')).toHaveText('Summit reached');
  await page.reload();await page.click('#stats');await expect(page.locator('#body')).toContainText('21 / 21');
});
test('camera is opt-in, permission denial is recoverable, no nonlocal requests',async({page})=>{
  const traffic=[],issues=[];
  page.on('pageerror',e=>issues.push(e.message));page.on('request',r=>traffic.push(r));
  await page.addInitScript(()=>{
    window.calls=0;
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{window.calls++;throw new DOMException('denied','NotAllowedError')}});
  });
  await begin(page);await page.click('#camera');expect(await page.evaluate(()=>window.calls)).toBe(0);
  await page.click('#body .primary');await expect(page.locator('#body')).toContainText('Камера недоступна');
  await page.keyboard.press('Escape');await hit(page,'ArrowRight',150);
  await expect(page.locator('#sequence')).toContainText('1 / 3');
  expect(traffic.filter(r=>r.method()!=='GET'||new URL(r.url()).hostname!=='127.0.0.1')).toHaveLength(0);
  expect(issues).toEqual([]);
});
test('bundled worker boots on a synthetic video device, then the track ends',async({page})=>{
  test.setTimeout(50000);
  const requests=[];
  page.on('request',r=>requests.push(r.url()));
  await begin(page);await page.click('#camera');await page.click('#body .primary');
  await expect(page.locator('#hz')).toContainText('Hz',{timeout:43000});
  expect(requests.some(s=>s.includes('pose_landmarker_lite.task'))).toBe(true);
  expect(requests.some(s=>s.includes('.wasm'))).toBe(true);
  expect(requests.filter(s=>!s.startsWith('http://127.0.0.1:4173/'))).toEqual([]);
  const track=await page.locator('#video').evaluateHandle(v=>v.srcObject.getVideoTracks()[0]);
  await page.click('#settings');expect(await track.evaluate(t=>t.readyState)).toBe('ended');
  expect(await page.locator('#video').evaluate(v=>v.srcObject===null)).toBe(true);
});
test('touch viewport, swipe, visible coach, persisted language and accessible buttons',async({page})=>{
  await page.setViewportSize({width:360,height:640});await begin(page,'uz');
  await page.mouse.move(52,232);await page.mouse.down();await page.mouse.move(305,233);await page.mouse.up();
  await expect(page.locator('#sequence')).toContainText('1 / 3');
  await page.selectOption('#lang','en');await page.click('#coach');await expect(page.locator('#viewer canvas')).toBeVisible();
  await page.click('#viewer + p');await page.keyboard.press('Escape');
  await page.click('#settings');await page.locator('#panel input').first().check();await page.click('#body .primary');
  await expect(page.locator('#pad')).toBeVisible();await page.waitForTimeout(1200);await page.locator('#pad button').last().click();
  await expect(page.locator('#sequence')).toContainText('2 / 3');
  await page.goto('/summit/');await expect(page.locator('html')).toHaveAttribute('lang','en');
  await expect(page.locator('#pad')).toBeVisible();
});
test('missed move leads to an isolated three-repeat exercise',async({page})=>{
  await begin(page,'ru');await stage(page,1);
  for(const k of ['ArrowLeft','Shift+ArrowRight','Shift+ArrowRight','Shift+ArrowLeft'])await hit(page,k,k==='ArrowLeft'?1420:830);
  await page.click('#focus');await page.click('#body .primary');
  for(let i=0;i<3;i++)await hit(page,'Shift+ArrowLeft',850);
  await expect(page.locator('#title')).toHaveText('Движение отработано');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('svecha.summit.progress')).runs)).toBe(1);
});
test('daily, practice weather, player handoff and draw',async({page})=>{
  test.setTimeout(60000);await begin(page,'en');
  await page.click('#daily');await expect(page.locator('.token')).toHaveCount(5);
  await page.click('#body .primary');await expect(page.locator('#sequence')).toHaveText('0 / 5');
  await page.click('#free');await page.locator('#body select').first().selectOption('snow');
  await page.click('#body .primary');await expect(page.locator('#play')).toHaveAttribute('data-weather','snow');
  await page.click('#duel');await page.click('#body .primary');
  for(const i of [1,2]){
    await expect(page.locator('#camera')).toBeHidden();
    for(const key of ['ArrowLeft','ArrowRight','ArrowLeft','Shift+ArrowLeft','ArrowRight'])await hit(page,key,1190);
    if(i===1){await expect(page.locator('#panel')).toBeVisible();await page.click('#body .primary')}
  }
  await expect(page.locator('#title')).toHaveText('Tie');
});
test('early movement, pause, no progress on an interrupted round',async({page})=>{
  await begin(page);await stage(page,4);
  await page.keyboard.press('ArrowRight');await expect(page.locator('#prompt')).toContainText('Слишком рано');
  await expect(page.locator('#sequence')).toHaveText('0 / 4');
  await page.keyboard.press('Escape');await expect(page.locator('#panel')).toBeVisible();
  await page.click('#body .primary');await page.click('#stats');await expect(page.locator('#body')).toContainText('0/7');
});
test('device check closes the camera and does not change a live score',async({page})=>{
  test.setTimeout(80000);
  await begin(page,'en');await hit(page,'ArrowRight',400);
  await expect(page.locator('#play')).toHaveAttribute('data-ready','true');
  await page.click('#camera');await page.click('#measure');
  await expect(page.locator('#hz')).toContainText('Hz',{timeout:44000});
  const track=await page.locator('#video').evaluateHandle(v=>v.srcObject.getVideoTracks()[0]);
  await expect(page.locator('#body')).toContainText('Visibility',{timeout:18000});
  expect(await track.evaluate(t=>t.readyState)).toBe('ended');
  await expect(page.locator('#body')).toContainText('P95');
  await page.keyboard.press('Escape');await expect(page.locator('#sequence')).toHaveText('1 / 3');
  await hit(page,'ArrowLeft',140);await expect(page.locator('#sequence')).toHaveText('2 / 3');
  expect(await page.evaluate(()=>localStorage.getItem('svecha.summit.progress'))).toBeNull();
});

test('direct unscored practice, hide UI and restore, opposite response and no camera',async({page})=>{
  await page.setViewportSize({width:360,height:640});
  const requests=[];page.on('request',r=>requests.push(r));
  await page.goto('/summit/?lang=uz&mode=free');await expect(page.locator('#goal')).toHaveText('Erkin mashq');
  await page.click('#hideUI');await expect(page.locator('nav')).toBeHidden();
  await page.keyboard.press('Escape');await expect(page.locator('nav')).toBeVisible();
  await page.click('#free');await page.locator('#body select').last().selectOption('-1');await page.click('#body .primary');
  await expect(page.locator('#breeze')).toContainText('←');await hit(page,'ArrowRight');
  await page.click('#free');await page.click('#mirror');await expect(page.locator('.mini-scene canvas')).toHaveCount(2);
  await expect(page.locator('.mini-scene b').first()).toContainText('Olov o‘chdi');
  await expect(page.locator('.mini-scene b').last()).toContainText('Egilish');
  await page.click('#body .primary');await expect(page.locator('#panel')).not.toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem('svecha.summit.progress'))).toBeNull();
  expect(requests.filter(r=>r.method()!=='GET'||r.url().includes('.task'))).toEqual([]);
});

test('replay, rewind, choose a sweep and copy a preview without double scoring',async({page})=>{
  test.setTimeout(45000);
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async v=>{window.copied=v}}}));
  await page.setViewportSize({width:320,height:568});await begin(page,'ru');
  await stage(page,1);
  for(const key of ['ArrowRight','Shift+ArrowLeft','Shift+ArrowRight','Shift+ArrowLeft'])await hit(page,key);
  await page.click('#mirror');await expect(page.locator('.mini-scene b').first()).toContainText('Огонь погас');
  const seek=page.locator('#scrub');
  await seek.focus();await page.keyboard.press('Home');await expect(seek).toHaveValue('0');
  await page.locator('.transport button').first().click();
  await expect.poll(()=>seek.inputValue()).not.toBe('0');
  await page.locator('.mirror-head button').last().click();await expect(page.locator('.mirror-head small')).toContainText('2 / 4');
  await page.keyboard.press('Escape');await page.click('#scorecard');
  const result=await page.locator('textarea').inputValue();
  expect(result).toContain('75%');expect(result).not.toMatch(/https|@|landmark|device|userId/);
  expect(await page.evaluate(()=>window.copied)).toBeUndefined();
  await page.click('#copyText');await expect.poll(()=>page.evaluate(()=>window.copied)).toBe(result);
  await page.keyboard.press('Escape');await page.click('#mirror');await page.click('#repeatMove');
  await expect(page.locator('#chapter')).toHaveText('Повтор движения');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('svecha.summit.progress')).runs)).toBe(1);
});

test('six gusts in the rain, no journey score, keyboard-only replay',async({page})=>{
  test.setTimeout(80000);
  await page.goto('/summit/?lang=en&mode=watch');
  await expect(page.locator('#title')).toHaveText('Flame keeper');
  await page.click('#body .primary');
  await expect(page.locator('#play')).toHaveAttribute('data-weather','rain');
  for(const sign of ['Left','Right','Right','Left','Right','Left']){
    await expect(page.locator('#play')).toHaveAttribute('data-ready','true');
    await expect(page.locator('#gauge')).toHaveAttribute('data-open','true',{timeout:11500});
    await hit(page,'Shift+Arrow'+sign);
  }
  await expect(page.locator('#title')).toHaveText('Six gusts weathered');
  await expect(page.locator('.metric b').first()).toHaveText('100%');
  await expect(page.locator('.metric b').nth(1)).toHaveText('0');
  await page.click('#mirror');await page.click('#repeatMove');await expect(page.locator('#gauge')).toBeHidden();
  expect(await page.evaluate(()=>localStorage.getItem('svecha.summit.progress'))).toBeNull();
});
test('a stalled automatic delegate retries once on CPU on the same track, stop cancels retry',async({page})=>{
  test.setTimeout(48000);
  await page.addInitScript(()=>{
    const open=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.captures=0;window.initLog=[];window.stoppedWorkers=0;
    navigator.mediaDevices.getUserMedia=(...args)=>{window.captures++;return open(...args)};
    window.Worker=class {
      postMessage(d){
        if(d.type==='init'){
          window.initLog.push(d.delegate);this.cpu=d.delegate==='CPU';
          queueMicrotask(()=>this.onmessage({data:{type:'ready',delegate:this.cpu?'CPU':'GPU'}}));
        }else if(d.type==='frame'){
          d.bitmap.close();
          if(this.cpu)setTimeout(()=>this.onmessage({data:{type:'result',landmarks:null,inferenceMs:20,timestampMs:d.timestampMs}}),20);
        }
      }
      terminate(){window.stoppedWorkers++}
    };
  });
  await begin(page,'en');
  const enable=async()=>{
    await page.click('#camera');await page.selectOption('#body select','auto');await page.click('#body .primary');
  };
  await enable();await expect(page.locator('#hz')).toContainText('Hz · CPU',{timeout:16000});
  expect(await page.evaluate(()=>[window.captures,...window.initLog])).toEqual([1,'AUTO','CPU']);
  await page.click('#camera');await enable();
  await expect.poll(()=>page.evaluate(()=>window.initLog.length)).toBe(3);
  const track=await page.locator('#video').evaluateHandle(v=>v.srcObject.getVideoTracks()[0]);
  await page.click('#camera');await page.waitForTimeout(6350);
  expect(await track.evaluate(t=>t.readyState)).toBe('ended');
  expect(await page.evaluate(()=>[window.captures,window.stoppedWorkers,...window.initLog])).toEqual([2,3,'AUTO','CPU','AUTO']);
  await expect(page.locator('#sequence')).toHaveText('0 / 3');
});

test('echo builds a private task link, plays from memory and shares the result only on request',async({page})=>{
  test.setTimeout(85000);
  const requests=[],errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r));
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.chosen=t}}}));
  await page.setViewportSize({width:360,height:640});
  await page.goto('/summit/?mode=echo&lang=ru&extra=discard#413');
  await expect(page.locator('#title')).toHaveText('Эхо огня');
  await page.click('#editEcho');await expect(page.locator('#previewEcho')).toBeDisabled();
  for(const index of [3,2,0,2])await page.locator('.echo-tools button').nth(index).click();
  await page.locator('.editor-slots button').nth(1).click();
  await page.click('#previewEcho');await page.click('#shareEcho');
  const link=await page.locator('#echoLink').inputValue();
  expect(link).toBe('https://svecha-summit-72.vercel.app/summit/?lang=ru&mode=echo#413');
  expect(await page.evaluate(()=>window.chosen)).toBeUndefined();
  await page.click('#sendEcho');await expect.poll(()=>page.evaluate(()=>window.chosen)).toBe(link);
  await page.keyboard.press('Escape');await page.check('#echoMemory');await page.click('#startEcho');
  await expect(page.locator('#sequence svg')).toHaveCount(0);
  for(const key of ['ArrowRight','ArrowLeft','Shift+ArrowRight'])await hit(page,key);
  await expect(page.locator('#title')).toHaveText('Серия повторена');
  await expect(page.locator('.metric b').first()).toHaveText('100%');
  await page.click('#shareEcho');await page.keyboard.press('Escape');
  await expect(page.locator('#title')).toHaveText('Серия повторена');
  await page.click('#scorecard');const card=await page.locator('textarea').inputValue();
  expect(card).toContain('413   ·   По памяти');expect(card.split('\n')).toHaveLength(7);
  expect(await page.evaluate(()=>window.chosen)).toBe(link);
  await page.keyboard.press('Escape');await page.click('#mirror');await page.click('#repeatMove');
  await expect(page.locator('#chapter')).toHaveText('Повтор движения');
  expect(await page.evaluate(()=>localStorage.getItem('svecha.summit.progress'))).toBeNull();
  expect(requests.filter(r=>r.method()!=='GET'||/\.task|#413|\/api\//.test(r.url())||new URL(r.url()).hostname!=='127.0.0.1')).toEqual([]);
  expect(errors).toEqual([]);
});
test('echo rejects malformed input, supports three languages and respects reduced motion',async({page})=>{
  test.setTimeout(60000);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:320,height:568});
  for(const [lang,name] of [['uz','Olov aks-sadosi'],['en','Flame echo'],['ru','Эхо огня']]){
    await page.goto('/summit/?lang='+lang+'&mode=echo#123x');
    await expect(page.locator('#openCode')).toBeVisible();
    await page.fill('#enterPattern','1244444');await page.click('#openCode');
    await expect(page.locator('#enterPattern')).toBeVisible();
    await page.fill('#enterPattern','123441');await page.press('#enterPattern','Enter');
    await expect(page.locator('#title')).toHaveText(name);
    await expect(page.locator('.echo-track .current')).toHaveCount(1);
    await expect(page.locator('.echo-track span')).toHaveCount(6);
    expect(await page.locator('#panel').evaluate(d=>d.scrollWidth<=d.clientWidth+1)).toBe(true);
    await page.click('#startEcho');await expect(page.locator('#sequence svg')).toHaveCount(6);
  }
});
test('three free sweeps become a replayable challenge, a curved miss gets no credit',async({page})=>{
  test.setTimeout(60000);
  await page.setViewportSize({width:390,height:830});await begin(page,'en');
  await page.mouse.move(70,303);await page.mouse.down();
  for(const x of [166,222,240])await page.mouse.move(x,118);
  await page.mouse.move(337,303);await page.mouse.up();
  await expect(page.locator('#sequence')).toContainText('0 / 3');
  await expect(page.locator('#prompt')).toContainText('centre');
  await page.click('#free');await page.click('#body .primary');
  for(const key of ['Shift+ArrowLeft','ArrowLeft','ArrowRight'])await hit(page,key);
  await page.click('#free');await page.click('#myEcho');
  await expect(page.locator('.echo-scene span')).toHaveText('214');
  await page.click('#startEcho');await expect(page.locator('#goal')).toHaveText('Gently left');
  expect(await page.evaluate(()=>localStorage.getItem('svecha.summit.progress'))).toBeNull();
});
test('sweep rehearsal does not start without consent and a stop discards its state',async({page})=>{
  test.setTimeout(60000);
  await begin(page,'en');await hit(page,'ArrowRight');
  await expect(page.locator('#play')).toHaveAttribute('data-ready','true');
  await page.click('#camera');expect(await page.locator('#video').evaluate(v=>v.srcObject)).toBeNull();
  await page.click('#responseTest');
  await expect(page.locator('#play')).toHaveAttribute('data-check','true');
  await expect.poll(()=>page.locator('#video').evaluate(v=>!!v.srcObject)).toBe(true);
  const track=await page.locator('#video').evaluateHandle(v=>v.srcObject.getVideoTracks()[0]);
  await page.keyboard.press('ArrowLeft');await page.click('#camera');
  expect(await track.evaluate(t=>t.readyState)).toBe('ended');
  await expect(page.locator('#sequence')).toContainText('1 / 3');
  expect(await page.evaluate(()=>localStorage.getItem('svecha.summit.progress'))).toBeNull();
});
