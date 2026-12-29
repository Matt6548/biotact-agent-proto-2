import {words,languages} from './strings.mjs';
import {Round,course,drag,soft,direction,waitAt,today,score,restore,nextChapter,duelWinner,total} from './engine.mjs';
import {sweep} from '../temple/motion.mjs';
import {mentorView} from '../temple/mentor.mjs';
import {mentor} from '../temple/scene.mjs';
import {Plume,painter} from './fire.mjs';
import {effects} from './sound.mjs';
import {camera} from './camera.mjs';
import {Meter,TARGET_HZ} from './meter.mjs';

const $=id=>document.getElementById(id), play=$('play'), dialog=$('panel'), body=$('body');
const now=()=>performance.now(), params=new URLSearchParams(location.search);
let persistent=true;
const get=key=>{try{return localStorage.getItem('svecha.summit.'+key)}catch{persistent=false;return null}};
const put=(key,val)=>{try{localStorage.setItem('svecha.summit.'+key,JSON.stringify(val))}catch{persistent=false}};
let stats=restore(get('progress')),prefs={assist:true,pad:false,reduce:matchMedia('(prefers-reduced-motion: reduce)').matches,weather:'clear',lang:'ru'};
const climates=['clear','snow','rain','dawn','night'];
try{
  const saved=JSON.parse(get('prefs'));
  for(const k of ['assist','pad','reduce'])if(typeof saved?.[k]==='boolean')prefs[k]=saved[k];
  if(climates.includes(saved?.weather))prefs.weather=saved.weather;
  if(languages.includes(saved?.lang))prefs.lang=saved.lang;
}catch{}
if(languages.includes(params.get('lang')))prefs.lang=params.get('lang');
let t=words(prefs.lang);
const fire=new Plume(),view=painter($('flame')),sfx=effects();
let round,cam,tracking='loading',low=false,hand=null,player=1,first=null,feedback=null;
let showTime=0,waitMark=false,hiddenMove=false,pausedUntil=0,down=null,trail=[],speaking=false;
let closeAction,studioFrame,settled=false,playing=false,lastRender=-100,lastCamera=0;
let current=nextChapter(stats),freeWind=0,probe=null,useGPU=false;
const mobile=matchMedia('(pointer:coarse)');
const chapter=n=>typeof n==='number', isFree=()=>round.n==='free';
const theme=()=>isFree()?prefs.weather:round.n==='daily'?climates[round.day%5]:['clear','snow','rain','clear','night','snow','dawn'][round.n]||'clear';
const wind=()=>isFree()?freeWind:round.wind;
const cue=code=>t(code+'Cue');
const secs=ms=>(ms/1000).toFixed(2)+' '+t('sec');
const ep=n=>String(n+1).padStart(2,'0');
const label=n=>chapter(n)?ep(n)+'  /  '+t('ch'+n):n==='duel'?t('player')+' '+player:n==='free'?t('free'):t('daily');
const keys=()=>cam?t('ready'):prefs.pad?t('padTip'):mobile.matches?t('swipe'):t('keys');
const waiting=()=>round.remaining(now())>0;
function set(el,text){if(el.textContent!==String(text))el.textContent=text}
function node(tag,text,parent=body,cls=''){
  const el=document.createElement(tag);el.className=cls;
  if(text!==null)el.textContent=text;
  parent.append(el);return el;
}
function btn(label,fn,primary=false,parent=body){
  const el=node('button',label,parent,primary?'primary':'');el.onclick=fn;return el;
}
function tag(el,text){el.title=text;el.setAttribute('aria-label',text)}
function note(text){return node('p',text,body,'note')}
function metrics(data){
  const box=node('div',null,body,'metrics');
  for(const [key,val] of data){const m=node('div',null,box,'metric');node('b',val,m);node('span',t(key),m)}
}
function tokens(seq){
  const box=node('div',null,body,'sequence');
  for(const [i,key] of seq.entries())node('span',(i+1)+'  ·  '+t(key),box,'token');
}
function open(title,kicker='SVECHA  /  7.0',dismiss=resume){
  cancelAnimationFrame(studioFrame);round.pause(now());down=null;trail=[];
  if(cam){stopCamera();refresh()}
  closeAction=dismiss;body.replaceChildren();
  const top=node('div',null,body,'line');node('div',kicker,top,'eyebrow');
  if(dismiss)tag(btn('×',dismiss,false,top),t('close'));
  node('h2',title).id='title';
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  body.querySelector('button')?.focus({preventScroll:true});
}
function dismiss(){
  cancelAnimationFrame(studioFrame);dialog.close();down=null;play.focus({preventScroll:true});
}
function resume(){
  if(round.done){if(settled)start(current);else finish();return}
  dismiss();refresh();sync();
}
function canAct(at){
  return playing&&!dialog.open&&!document.hidden&&!round.done&&!feedback&&!probe&&
    at>=pausedUntil&&(!cam||tracking==='ready'&&at-lastCamera<=225);
}
function sync(at=now()){
  const ready=canAct(at);
  if(ready)round.run(at);else round.pause(at);
  if(play.dataset.ready!==String(ready))play.dataset.ready=String(ready);
}
function stopCamera(){
  cam?.stop();cam=null;probe=null;low=false;tracking='loading';hand=null;
  $('monitor').hidden=true;$('hand').hidden=true;$('meter').value=0;$('hz').textContent='';
  view.resize(false);
}
function start(n,who=1,exercise=null){
  stopCamera();
  dismiss();round=new Round(n,today(),exercise);settled=false;playing=true;player=who;freeWind=0;
  if(chapter(n))current=n;
  feedback=null;trail=[];waitMark=false;showTime=0;hiddenMove=n===5&&!exercise;fire.init();pausedUntil=0;
  refresh();sync();
}
function showChapter(n){
  if(![3,4,5,6,'daily'].includes(n)){start(n);return}
  open(n==='daily'?t('daily'):t('ch'+n),n==='daily'?new Date(today()*864e5).toISOString().slice(0,10)+'   /   UTC +5':t('route')+'  /  '+ep(n),round.done?()=>start(current):resume);
  if(n===3||n===6||n==='daily')node('p',t('windTip'));
  if(n===4||n===6)node('p',t('holdNote'));
  if(n===5)node('p',t('memory'));
  if(n==='daily'){note(t('todayNote'));if(stats.daily===today())note(t('dailyDone'))}
  tokens(course(n,today()));btn(t('start'),()=>start(n),true);
}
function route(){
  open(t('choose'),t('route')+'    /    '+stats.marks.filter(Boolean).length+'  ·  7',round.done?()=>start(nextChapter(stats)):resume);
  note(t('any'));
  for(let n=0;n<total;n++){
    const b=btn(ep(n)+'　'+t('ch'+n),()=>showChapter(n));b.className='choice';
    node('small','◆'.repeat(stats.marks[n])+'◇'.repeat(3-stats.marks[n]),b);
    b.setAttribute('aria-pressed',String(round.n===n));
  }
}
function duel(){
  open(t('duel'),t('summit'),round.done?()=>start(current):resume);
  node('p',t('duelNote'));tokens(course('duel'));
  btn(t('player')+' 1',()=>{first=null;start('duel',1)},true);
}
function settings(){
  open(t('more'));
  node('p',t('explain'));note(t('keys'));
  for(const id of ['pad','assist','reduce']){
    const l=node('label',t(id)),field=node('input',null,l);
    field.type='checkbox';field.checked=prefs[id];
    field.onchange=()=>{prefs[id]=field.checked;put('prefs',prefs);refresh()};
  }
  const row=node('div',null,body,'actions');
  btn(t('resume'),resume,true,row);btn(t('restart'),()=>round.n==='duel'?start('duel',player):round.exercise?start(round.n,1,round.exercise):showChapter(round.n),false,row);
  btn(t('lesson3d'),coach);btn(t('profile'),profile);
  if(location.hostname==='127.0.0.1')btn(t('old'),()=>location.assign('/temple/?lang='+prefs.lang));
  note(t(persistent?'local':'memoryOnly'));
}
function freePlay(){
  open(t('freeTitle'),t('practice'));note(t('explain'));
  const climate=node('label',t('world')),s=node('select',null,climate,'pill');
  for(const key of climates){const o=node('option',t(key),s);o.value=key}
  s.value=prefs.weather;
  const force=node('label',t('wind')),select=node('select',null,force,'pill');
  for(const [value,title] of [[0,'—'],[-1,'←'],[1,'→']])node('option',title,select).value=value;
  select.value=freeWind;
  btn(t('start'),()=>{prefs.weather=s.value;put('prefs',prefs);start('free');freeWind=Number(select.value);refresh()},true);
  if(isFree()&&round.tries)btn(t('moves'),()=>{open(t('moves'),t('free'));review(round);btn(t('resume'),resume,true)});
}
function profile(){
  open(t('profile'),t('summit'),round.done?()=>start(nextChapter(stats)):resume);
  metrics([['wins',stats.marks.filter(Boolean).length+'/7'],['accuracy',stats.tries?Math.round(stats.hits*100/stats.tries)+'%':'—'],['days',stats.days]]);
  if(!stats.runs)node('p',t('empty'));
  else node('p',t('mark')+'  ·  '+stats.marks.reduce((a,b)=>a+b,0)+' / 21');
  note(t('info'));note(t(persistent?'local':'memoryOnly'));
  btn(t('continue'),()=>showChapter(nextChapter(stats)),true);btn(t('route'),route);
  btn(t('erase'),()=>{
    open(t('sure'),'SVECHA  /  7.0',profile);
    btn(t('cancel'),profile,true);btn(t('erase'),()=>{
      try{localStorage.removeItem('svecha.summit.progress')}catch{persistent=false}
      stats=restore('');first=null;start(0);
    });
  });
}
function coach(){
  const code=round.target,step=soft(code)?0:direction(code)===-1?2:1;
  open(t(code==='free'?'lesson3d':code),t('coach')+'    /    3D');
  if(round.n===5&&!round.exercise)tokens(round.seq);
  const frame=node('div',null);frame.id='viewer';
  const c=node('canvas',null,frame);tag(c,t('rotate'));c.width=c.height=300;
  if(code==='softL')c.style.transform='scaleX(-1)';
  const demo=mentorView(c);let frozen=prefs.reduce,still=frozen;
  function draw(ts){if(!dialog.open||!c.isConnected)return;demo.draw(ts,step,false,still);studioFrame=requestAnimationFrame(draw)}
  studioFrame=requestAnimationFrame(draw);
  node('p',cue(code));note(t('rotate'));
  const row=node('div',null,body,'actions');
  const pause=btn(t(frozen?'resume':'pause'),()=>{
    still=false;
    frozen=!frozen;demo.pause(frozen);pause.textContent=t(frozen?'resume':'pause');
  },false,row);
  btn(t('replay'),()=>{still=false;frozen=false;demo.reset();demo.pause(false);pause.textContent=t('pause')},false,row);
  btn(t('toPlay'),resume,true);
}
function refresh(){
  document.documentElement.lang=prefs.lang;$('lang').value=prefs.lang;document.title='SVECHA · '+t('summit');
  const air=!!cam,pad=!air&&prefs.pad;
  tag($('brand'),t('guide'));tag($('audio'),t('audio'));tag($('settings'),t('more'));tag($('monitor'),t('reset'));
  $('camera').hidden=round.n==='duel';$('camera').setAttribute('aria-pressed',String(air));
  tag($('camera'),t(air?'stopCam':'cam'));set($('camera').querySelector('span'),t(air?'stopCam':'cam'));
  $('coachText').replaceChildren(t('coach'));node('small',t('show'),$('coachText'));
  tag($('coach'),t('show'));$('coach').hidden=round.n==='duel';
  $('monitor').hidden=!air;
  $('pad').hidden=!pad;play.dataset.pad=String(pad);
  for(const [i,code] of ['left','softL','softR','right'].entries())tag($('pad').children[i],t(code));
  for(const id of ['route','free','daily','duel','stats']){
    set($(id).querySelector('span'),t(id==='daily'?'today':id));
    $(id).setAttribute('aria-pressed',String(round.n===id||id==='route'&&chapter(round.n)));
  }
  play.dataset.weather=theme();
  set($('chapter'),round.exercise?t('drill'):label(round.n));
  const code=feedback?.move.code||round.target;
  set($('goal'),isFree()?t('freeTitle'):hiddenMove&&!feedback?t('recall'):t(code));
  const seq=$('sequence');seq.replaceChildren();
  if(!isFree()){
    for(let i=0;i<round.seq.length;i++)node('i',null,seq,i<round.hits?'got':i===round.hits?'now':'').setAttribute('aria-hidden','true');
    node('small',round.hits+' / '+round.seq.length,seq);
  }
  $('series').hidden=!round.chain||isFree();
  set($('series').querySelector('span'),t('chain'));set($('series').querySelector('b'),'×'+round.chain);
  const field=feedback?.wind??wind();
  set($('breeze'),field?t('wind')+(field<0?'   ←':'   →'):'');
  message();
}
function message(){
  const prompt=$('prompt'),tip=$('tip');
  let title='',sub=keys(),tone='';
  if(probe){
    title=tracking==='loading'?t('loading'):t('measuring')+'  ·  '+Math.ceil(probe.left(now())/1000)+' '+t('sec');
    sub=tracking==='ready'?t('hold'):tracking==='loading'?t('frame'):t(tracking);
  }else if(feedback){
    tone=feedback.ok?'good':'hint';
    title=feedback.ok?(isFree()?t(feedback.g?.out?'outcome':'lit'):'✓  '+t('ok')):t(feedback.move.result);
    sub=feedback.ok?(isFree()?t('practice'):round.hits+' / '+round.seq.length):cue(feedback.move.code);
  }else if(cam&&tracking!=='ready'){
    title=t(tracking);sub=low?t('slowHz'):t('reset');
  }else if(waiting()){title=t('wait');sub=t('holdNote')}
  else if(hiddenMove){title=t('recallCue');sub=t('remind')}
  else{
    title=(round.gate?t('go')+'  ·  ':'')+cue(round.target);
    if(cam&&low)sub=t('slowHz');
  }
  set(prompt,title);prompt.dataset.tone=tone;set(tip,sub);
}
function review(r,container=body){
  for(const mv of r.history){
    const line=node('div',mv.sign===1?'→':mv.sign===-1?'←':"·",container,'review');
    node('span',mv.result==='ok'?'✓ '+t(mv.out?'outcome':'lit'):t(mv.result),line);
  }
}
function finish(){
  if(settled)return;
  settled=true;
  const s=round.summary();
  if(round.n==='duel'){
    if(player===1){
      first=s;open(t('pass'),t('duel'),null);
      metrics([['attempts',s.tries],['chain',s.chain]]);
      btn(t('player')+' 2',()=>start('duel',2),true);btn(t('route'),route);return;
    }
    const w=duelWinner(first,s);
    open(w?t('win')+' · '+t('player')+' '+w:t('draw'),t('duel'),()=>start(current));
    [first,s].forEach((v,i)=>{node('p',t('player')+' '+(i+1));metrics([['attempts',v.tries],['chain',v.chain]])});
    btn(t('againDuel'),duel,true);btn(t('route'),route);return;
  }
  if(round.exercise){
    const n=round.n,focus=round.exercise;
    open(t('drillDone'),t('drill'),()=>showChapter(n));
    metrics([['attempts',s.tries],['accuracy',s.accuracy+'%'],['chain',s.chain]]);
    node('p',t(s.advice));
    btn(t('returnStage'),()=>showChapter(n),true);
    btn(t('retry'),()=>start(n,1,focus));btn(t('route'),route);return;
  }
  const medal=score(stats,round);put('progress',stats);
  const n=round.n,last=n===6,day=n==='daily';
  open(t(day?'dailyWin':last&&stats.marks.every(Boolean)?'complete':'completed'),label(n),()=>start(n));
  if(!day)node('div','◆  '.repeat(medal.marks)+'◇  '.repeat(3-medal.marks),body,'eyebrow');
  metrics([['accuracy',s.accuracy+'%'],['attempts',s.tries],['chain',s.chain]]);
  node('p',t('tip')+'  ·  '+t(s.advice));
  if(!persistent)note(t('memoryOnly'));
  if(day&&!medal.fresh)note(t('dailyDone'));
  if(round.focus){
    const focus=round.focus;
    const practice=btn(t('work')+'   ·   '+t(focus.code),()=>{
      open(t(focus.code),t('drill'),()=>start(n));
      node('p',cue(focus.code));note(t(focus.result));note(t('three'));
      btn(t('start'),()=>start(n,1,focus),true);btn(t('returnStage'),()=>showChapter(n));
    },true);practice.id='focus';
  }
  if(!day&&!last)btn(t('next')+'    ·    '+t('ch'+(n+1))+'   →',()=>showChapter(n+1),!round.focus);
  else btn(t('route'),route,true);
  const row=node('div',null,body,'actions');
  btn(t('retry'),()=>start(n),false,row);btn(t('stats'),profile,false,row);
  const exp=node('details',null);node('summary',t('mistakes'),exp);
  node('p',t('active')+'  ·  '+secs(s.time)+'   /   '+t(s.source==='pad'?'tap':s.source),exp);
  if(medal.previous)node('p',t('prev')+'  ·  '+medal.previous,exp);
  node('p',t('timeNote'),exp,'note');
  const reviewBox=node('div',null,exp);
  review(round,reviewBox);
}
function airPanel(failed=false){
  if(cam){stopCamera();refresh();sync();return}
  open(t('cam'));
  if(failed)node('p',t('failed'));
  node('p',t('cameraNote'));note(t('cameraInfo'));
  const choice=node('label',t('compute')),sel=node('select',null,choice,'pill');
  node('option','CPU',sel).value='cpu';node('option',t('auto'),sel).value='auto';
  sel.value=useGPU?'auto':'cpu';sel.onchange=()=>{useGPU=sel.value==='auto'};
  function launch(measure){
    dismiss();tracking='loading';round.pause(now());lastCamera=0;down=null;trail=[];
    probe=measure?new Meter():null;
    cam=camera($('video'),sample,()=>{stopCamera();refresh();airPanel(true)},useGPU);
    view.resize(true);refresh();
  }
  btn(t(failed?'retryCam':'enable'),()=>launch(false),true);
  btn(t('measure'),()=>launch(true)).id='measure';
  note(t('explainCheck'));btn(t('noCam'),resume);
}
function measured(result){
  stopCamera();refresh();open(t('measuring'),'SVECHA   /   10 '+t('sec'));
  metrics([['throughput',result.hz.toFixed(1)+' Hz'],['delay',result.median+' ms'],['visibility',result.coverage+'%']]);
  node('p',t(result.hint));
  note(t('checkNote'));note('Σ  '+result.rawHz.toFixed(1)+' Hz    ·    P95  '+result.p95+' ms');
  btn(t('keep'),resume,result.hint==='slowDevice');
  btn(t('cam'),()=>airPanel(),result.hint!=='slowDevice');
}
function sample(r){
  if(!cam||dialog.open||document.hidden)return;
  lastCamera=now();
  if(probe)probe.add(lastCamera,r);
  const changed=tracking!==r.hint,wasLow=low;
  tracking=r.hint;low=!!r.fps&&r.fps<TARGET_HZ;
  $('meter').value=r.level;
  set($('hz'),r.fps?Math.floor(r.fps)+' Hz':t('reset'));
  $('hand').hidden=!r.x;
  if(r.x){
    $('hand').style.left=(r.x*100)+'%';
    if(hand!==null&&!feedback)fire.preview=Math.max(-.22,Math.min(.22,(r.x-hand)*2.6));
    hand=r.x;
  }else hand=null;
  sync(lastCamera);
  if(r.g&&!probe)act({g:{...r.g,air:true}},'air');
  if(changed||wasLow!==low)message();
}
function act(stroke,source){
  const at=now();
  if(!canAct(at)||cam&&source!=='air')return;
  const field=wind();
  const played=round.attempt(at,stroke,source);
  if(!played)return;
  feedback={...played,wind:field};play.dataset.ready='false';
  if(played.g){
    fire.push(played.g,at);
    if(speaking)sfx.play(played.g.out);
  }
  if(!played.ok)hiddenMove=false;
  showTime=at+(played.ok?(played.g?.out?720:540):1000);
  if(isFree())showTime=at+(played.g?.out?780:490);
  if(round.done&&cam)stopCamera();
  refresh();
}
function tick(at){
  if(!playing||document.hidden||dialog.open){requestAnimationFrame(tick);return}
  if(probe){
    const result=probe.report(at);
    if(result){measured(result);requestAnimationFrame(tick);return}
    if(at-lastRender>120)message();
  }
  if(cam&&tracking==='ready'&&at-lastCamera>225){
    tracking='late';hand=null;$('hand').hidden=true;
    round.pause(lastCamera);message();
  }
  if(feedback&&at>=showTime){
    if(round.done){finish();requestAnimationFrame(tick);return}
    if(feedback.g?.out){
      fire.relight(showTime);pausedUntil=showTime+170;
      if(speaking)sfx.play(false,true);
    }
    if(round.n===5&&!round.exercise&&feedback.ok)hiddenMove=true;
    feedback=null;refresh();
  }
  sync(at);
  if(waitMark!==waiting()){waitMark=waiting();message()}
  if(at-lastRender>=(cam?(probe||tracking!=='ready'?130:low?64:32):prefs.reduce?48:16)){
    const v=view.view;
    const code=round.target;
    while(trail.length&&at-trail[0].at>255)trail.shift();
    if(v)view.draw(fire,at,{wind:feedback?.wind??wind(),low:!!cam||low,quiet:prefs.reduce,weather:theme(),
      guide:prefs.assist&&!feedback&&!cam&&!hiddenMove&&!waiting()&&!isFree()&&!prefs.pad,
      sign:direction(code),slow:soft(code),trail,waiting:waiting()});
    lastRender=at;
  }
  requestAnimationFrame(tick);
}
function synthetic(sign,gentle,source){
  act({g:sweep(sign*.3,0,gentle?850:138,.425)},source);
}
play.addEventListener('click',e=>{if(round?.done&&!settled&&!dialog.open){e.stopPropagation();e.preventDefault()}},true);
play.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary||!canAct(now())||cam||e.target.closest('button,nav,select,header,#monitor'))return;
  down={x:e.clientX-play.getBoundingClientRect().left,y:e.clientY,at:e.timeStamp,id:e.pointerId};
  play.setPointerCapture(e.pointerId);trail=[down];
};
play.onpointermove=e=>{
  if(!down||down.id!==e.pointerId)return;
  const p={x:e.clientX-play.getBoundingClientRect().left,y:e.clientY,at:now()};
  const v=view.view,dx=(p.x-down.x)/Math.min(v.w,v.h);
  const near=Math.max(0,1-Math.hypot(p.x-v.x,p.y-v.mid)/(Math.min(v.w,v.h)*.29));
  if(Math.abs(dx)>.02)fire.preview=Math.sign(dx)*Math.min(.52,Math.abs(dx)*2.8)*near;
  trail.push(p);if(trail.length>42)trail.shift();
};
play.onpointerup=e=>{
  if(!down||down.id!==e.pointerId)return;
  const p={x:e.clientX-play.getBoundingClientRect().left,y:e.clientY,at:e.timeStamp},a=down;down=null;
  trail.push(p);
  const v=view.view;
  act(drag({...a,x:a.x-v.x+v.w/2},{...p,x:p.x-v.x+v.w/2},v),'touch');
};
play.onpointercancel=play.onlostpointercapture=()=>{down=null};
window.addEventListener('keydown',e=>{
  if(e.repeat||dialog.open||!playing||round.done||e.target.closest('select,input'))return;
  if(e.key==='Escape'||e.code==='KeyP'){e.preventDefault();settings();return}
  if(cam||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();synthetic(e.key==='ArrowLeft'?-1:1,e.shiftKey,'key');
});
for(const b of $('pad').children)b.onclick=()=>synthetic(+b.dataset.sign,b.dataset.soft==='1','pad');
$('settings').onclick=$('brand').onclick=settings;
$('coach').onclick=coach;$('camera').onclick=()=>airPanel();
$('monitor').onclick=()=>{
  if(!cam||probe)return;
  round.pause(now());cam.reset();tracking='hold';hand=null;$('hand').hidden=true;message();
};
$('free').onclick=freePlay;$('route').onclick=route;$('duel').onclick=duel;
$('daily').onclick=()=>showChapter('daily');$('stats').onclick=profile;
$('audio').onclick=async()=>{
  if(speaking){sfx.stop();speaking=false}
  else{speaking=await sfx.wake();if(speaking)sfx.play(false,true)}
  $('audio').setAttribute('aria-pressed',String(speaking));
};
$('lang').onchange=e=>{prefs.lang=e.target.value;t=words(prefs.lang);put('prefs',prefs);refresh();play.focus()};
dialog.oncancel=e=>{e.preventDefault();closeAction?.()};
function suspend(){
  down=null;trail=[];round?.pause(now());if(cam)stopCamera();
  if(!dialog.open&&playing&&!round.done){
    open(t('pauseTitle'));btn(t('resume'),resume,true);btn(t('route'),route);
  }
  if(speaking){sfx.stop();speaking=false;$('audio').setAttribute('aria-pressed','false')}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()});
window.addEventListener('pagehide',suspend);
window.addEventListener('resize',()=>{down=null;view.resize(!!cam)});
$('master').src=mentor;
const ready=new Image();ready.src='pass.webp';
try{
  await ready.decode();$('loading').hidden=true;start(current);
  requestAnimationFrame(tick);
}catch(err){
  $('loading').hidden=false;$('retry').hidden=false;$('retry').firstElementChild.onclick=()=>location.reload();
  console.error(err);
}
