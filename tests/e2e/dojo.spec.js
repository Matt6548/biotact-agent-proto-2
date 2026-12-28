import {test,expect} from '@playwright/test';
const path='/dojo/?lang=ru';
async function play(page,dir=1){
  const {width,height}=page.viewportSize();
  const x=width/2,y=Math.floor(height*.415),delta=dir*.155*Math.min(width,height);
  await page.mouse.move(x-delta,y);await page.mouse.down();
  await page.mouse.move(x+delta,y,{steps:2});await page.mouse.up();
}
async function triple(page){
  for(let i=0;i<3;i++){await play(page);if(i<2)await page.waitForTimeout(960)}
}
test('guest practice, mentor, progress, duel and reset',async({page})=>{
  await page.goto(path);
  await expect(page.locator('#goal')).toHaveText('Погаси три огня');
  await triple(page);
  await expect(page.locator('#heading')).toHaveText('Все три огня погасли');
  await page.locator('dialog').getByRole('button',{name:'Мой прогресс'}).click();
  await expect(page.locator('.won')).toHaveCount(2);
  await page.locator('dialog').getByText('К свече',{exact:true}).click();
  await page.locator('#school').click();
  await page.keyboard.press('Shift+ArrowRight');await page.waitForTimeout(950);
  await page.keyboard.press('ArrowRight');await page.waitForTimeout(950);
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#heading')).toHaveText('Урок пройден');
  await page.locator('dialog').getByText('К свече',{exact:true}).click();
  await page.locator('#vs').click();await page.getByText('Игрок 1',{exact:true}).click();
  await triple(page);await page.locator('dialog button').first().click();await triple(page);
  await expect(page.locator('#heading')).toHaveText(/Победа|Ничья/);
  await page.locator('dialog').getByText('К свече',{exact:true}).click();await page.locator('#profile').click();
  await page.locator('dialog button').last().click();await page.locator('dialog button').last().click();
  await expect(page.locator('dialog')).not.toBeVisible();
  await page.locator('#profile').click();await expect(page.locator('.won')).toHaveCount(0);
});
test('P01 real touch, no automatic submission, no overwriting on reload',async({browser})=>{
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const p=await ctx.newPage(),requests=[];
  p.on('request',r=>requests.push(r));await p.goto('http://127.0.0.1:4173'+path+'#P01');
  const start=p.locator('dialog button').first();
  await expect(start).toBeDisabled();
  await expect(p.locator("#stage")).toBeHidden();
  await expect(p.locator("#prompt")).toBeHidden();
  await p.locator('input[type=checkbox]').check();await start.click();
  await expect(p.locator('#cam')).toBeHidden();
  const cd=await ctx.newCDPSession(p);
  for(let n=0;n<3;n++){
    for(const [type,x] of [['touchStart',95],['touchMove',195],['touchMove',285],['touchEnd',null]])
      await cd.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:354}]:[]});
    if(n<2)await p.waitForTimeout(950);
  }
  await p.locator('dialog select').first().selectOption('N');
  const code=await p.locator('#code').inputValue();
  expect(code).toMatch(/^S62\.P01\.T\.\d+\.\d+\.3\.3\.\d+\.F\.N/);
  await p.reload();await expect(p.locator('#code')).toHaveValue(code);
  expect(requests.every(r=>r.method()==='GET'&&r.url().startsWith('http://127.0.0.1:4173/')&&!r.url().includes('/api/'))).toBe(true);
  await ctx.close();
});
test('camera is optional and stops on leaving the scene',async({page})=>{
  const requests=[];
  page.on('request',r=>requests.push(r.url()));
  await page.goto(path);
  await page.locator('#cam').click();await page.locator('dialog button').first().click();
  await expect(page.locator('#prompt')).toHaveText(/плеча|света|руку|кисть|Кадры|Отойди|Подойди|Отодвинься|Замри|Проведи рукой/,{timeout:24000});
  const handle=await page.locator('video').evaluateHandle(v=>v.srcObject.getVideoTracks()[0]);
  await page.locator('#profile').click();expect(await handle.evaluate(track=>track.readyState)).toBe('ended');
  expect(requests.every(url=>url.startsWith('http://127.0.0.1:4173/')||url.startsWith('blob:'))).toBe(true);
});
for(const [width,height,lang] of [[320,568,'uz'],[390,844,'ru'],[1366,625,'en']]){
  test('view '+lang,async({page})=>{
    await page.setViewportSize({width,height});
    await page.goto('/dojo/?lang='+lang);await page.locator('#school').click();
    await expect(page.locator('#tutor')).toBeVisible();
    expect(await page.evaluate(()=>document.querySelector('nav').scrollWidth<=document.querySelector('nav').clientWidth+1)).toBe(true);
    await page.screenshot({path:'test-results/dojo-'+lang+'.png'});
  });
}

import {desk} from '../../scripts/build-dojo-desk.mjs';
import {startRecord,encode} from '../../dojo/record.mjs';
test('offline organizer accepts the same first run once and rejects invalid input',async({page})=>{
  const requests=[];page.on('request',r=>requests.push(r.url()));
  await page.route('**/desk-check.html',r=>r.fulfill({contentType:'text/html',body:desk()}));
  await page.goto('/desk-check.html');
  await expect(page.locator('#slots button')).toHaveCount(20);
  await expect(page.locator('#msg')).toHaveValue(/lang=ru#P01/);
  await page.locator('#lang').selectOption('uz');
  await expect(page.locator('#msg')).toHaveValue(/lang=uz#P01/);
  const r=startRecord('P01','T');
  r.start-=8;Object.assign(r,{why:'F',first:500,hits:3,tries:4,elapsed:3300,help:'N'});
  const submit=async value=>{await page.fill('#in',value);await page.click('#save')};
  await submit(encode(r));await submit(encode(r));await page.reload();
  await expect(page.locator('#solo')).toHaveText('1 / 20');
  await submit(encode({...r,first:20}));await expect(page.locator('#alert')).toContainText('отличается');
  await submit(encode({...r,back:1}));await expect(page.locator('#d7')).toHaveText('1 / 1');
  await submit(encode(r));await expect(page.locator('#alert')).toContainText('старее');
  await submit('S62.P01.wrong');await expect(page.locator('#alert')).toContainText('Проверь');
  expect(requests.every(u=>u.endsWith('desk-check.html'))).toBe(true);
});
test('return requires a sweep on day seven rather than just opening',async({page})=>{
  await page.goto(path);
  const r=startRecord('P02','T');r.start-=7;
  await page.evaluate(s=>localStorage.setItem('svecha.dojo62.slot',s),encode(r));
  await page.goto(path+'&pilot=1#P02');
  await expect(page.locator('#log')).toHaveText('P02');
  await play(page);await page.click('#log');
  await expect(page.locator('#code')).toHaveValue(encode({...r,back:1}));
});
