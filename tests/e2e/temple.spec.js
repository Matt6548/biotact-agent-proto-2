import {test,expect} from '@playwright/test';
const url='/temple/?lang=ru';
test('3D lesson, weather, milestones and daily trial',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto(url);
 await expect(page.locator('#goal')).toBeVisible();
 await page.click('#sky');await expect(page.locator('.world')).toHaveCount(4);
 await page.locator('.world').last().click();await expect(page.locator('#stage')).toHaveAttribute('data-sky','night');
 await page.click('#journey');await expect(page.locator('.step')).toHaveCount(5);
 await page.keyboard.press('Escape');await page.click('#daily');
 await expect(page.locator('.step')).toHaveCount(3);
 await page.locator('dialog button').first().click();
 await expect(page.locator('#daily')).toHaveAttribute('aria-pressed','true');
 await page.click('#school');await page.click('#enlarge');
 await expect(page.locator('#studio canvas')).toBeVisible();
 await page.locator('dialog button').last().click();
 await page.keyboard.press('Shift+ArrowRight');await page.waitForTimeout(950);
 await page.keyboard.press('ArrowRight');await page.waitForTimeout(950);
 await page.keyboard.press('ArrowLeft');await expect(page.locator('#heading')).toHaveText('Урок пройден');
});
test('guest duel can return a result without pilot or personal data',async({page})=>{
 await page.goto('/temple/?lang=en#D63.5.9100');
 await expect(page.locator('#heading')).toHaveText('Friend challenge');
 await page.locator('dialog button').first().click();await expect(page.locator('#cam')).toBeHidden();
 const {width:w,height:h}=page.viewportSize();
 for(let i=0;i<3;i++){
  await page.mouse.move(w/2-h*.16,h*.42);await page.mouse.down();
  await page.mouse.move(w/2+h*.16,h*.42,{steps:2});await page.mouse.up();
  if(i!==2)await page.waitForTimeout(965);
 }
 await expect(page.locator('#link')).toHaveValue(/^https:\/\/svecha-dojo-63\.vercel\.app\/temple\/\?lang=en#D63\.3\.\d+$/);
});
for(const agree of [false,true])test('separate optional consent '+agree,async({page})=>{
 await page.setViewportSize({width:360,height:640});
 const origin='https://svecha-dojo-63.vercel.app',posts=[];
 await page.route(origin+'/**',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.pathname==='/api/score'){
   const row=req.postDataJSON();posts.push(row);
   return route.fulfill({json:{state:row.action==='withdraw'?'removed':'saved'}});
  }
  const res=await route.fetch({url:'http://127.0.0.1:4173'+u.pathname+u.search});
  return route.fulfill({response:res});
 });
 await page.goto(origin+'/temple/?lang=uz#P02.'+'B'.repeat(32));
 const auto=page.locator('#auto');
 await expect(auto).toBeEnabled();await expect(auto).not.toBeChecked();
 await expect(page.locator('dialog .solid')).toBeDisabled();
 await page.locator('input[type=checkbox]').first().check();
 if(agree)await auto.check();
 await page.click('dialog .solid');await expect(page.locator('#cam')).toBeHidden();await page.click('#exit');
 await expect(page.locator('#code')).toHaveValue(/^S63\.P02\.T\./);
 if(agree){
  await expect.poll(()=>posts.length).toBe(1);
  expect(posts[0].consent).toBe('v63.1');expect(posts[0].action).toBe('save');
  await page.click('#withdraw');await expect.poll(()=>posts.length).toBe(2);
  expect(posts[1].consent).toBe(false);expect(posts[1].record).toBe('');
  await expect(page.locator('#withdraw')).toBeHidden();
 }else{
  await expect(page.locator('#withdraw')).toBeHidden();
  await page.reload();await expect(page.locator('#code')).toBeVisible();expect(posts).toEqual([]);
 }
});
test('a qualifying gesture on day seven updates the original result and can be retried',async({page})=>{
 const origin='https://svecha-dojo-63.vercel.app',posts=[];
 await page.route(origin+'/**',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.pathname==='/api/score'){
   posts.push(req.postDataJSON());
   return posts.length===1?route.fulfill({status:503,json:{state:'later'}}):route.fulfill({json:{state:'saved'}});
  }
  const res=await route.fetch({url:'http://127.0.0.1:4173'+u.pathname+u.search});
  return route.fulfill({response:res});
 });
 await page.addInitScript(()=>{
  const start=Math.floor((Date.now()+18000000)/86400000)-7;
  const record='S63.P12.C.'+start+'.1534.3.4.4350.F.N.G.Y.0';
  localStorage.setItem('svecha.dojo63.slot',record);
  localStorage.setItem('svecha.dojo63.delivery',JSON.stringify({
   ref:'P12',invite:'H'.repeat(32),browser:'c'.repeat(48),consent:'v63.1',action:'save',revision:2,record,pending:false
  }));
 });
 await page.goto(origin+'/temple/?lang=ru#P12.'+'H'.repeat(32));
 await expect(page.locator('#goal')).toBeVisible();expect(posts.length).toBe(0);
 const {width:w,height:h}=page.viewportSize();
 await page.mouse.move(w/2-h*.15,h*.42);await page.mouse.down();
 await page.mouse.move(w/2+h*.15,h*.42,{steps:2});await page.mouse.up();
 await expect.poll(()=>posts.length).toBe(1);
 expect(posts[0].record).toMatch(/\.1534\.3\.4\.4350\.F\.N\.G\.Y\.1$/);
 await page.click('#log');await expect(page.locator('#retry')).toBeVisible();
 await page.click('#retry');await expect(page.locator('#retry')).toBeHidden();
 expect(posts).toHaveLength(2);expect(posts[0]).toEqual(posts[1]);
});
