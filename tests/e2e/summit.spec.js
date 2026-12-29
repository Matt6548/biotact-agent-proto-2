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
