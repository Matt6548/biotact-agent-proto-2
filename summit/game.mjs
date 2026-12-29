import {moves,decode,firstPattern,validPattern,patternFrom,echoLink} from './echo.mjs';
import {ResponseCheck} from './check.mjs';
import {Stroke} from './path.mjs';
import {comparison,still,breeze,impact,duration} from './mirror.mjs';
import {words,languages} from './strings.mjs';
import {Round,course,soft,direction,waitAt,today,score,restore,nextChapter,duelWinner,total} from './engine.mjs';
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
let backend=null,hover=null,lockStart=0,calm=prefs.reduce,waveOpen=false;
let current=nextChapter(stats),probe=null,useGPU=false;
let echoCode=firstPattern,memory=false;
const isEcho=()=>round.n==='echo'&&!round.exercise;
const checking=()=>probe instanceof ResponseCheck;
const mobile=matchMedia('(pointer:coarse)');
const chapter=n=>typeof n==='number', isFree=()=>round.n==='free';
const theme=()=>round.n==='echo'?'aurora':round.n==='watch'?'rain':isFree()?prefs.weather:round.n==='daily'?climates[round.day%5]:['clear','snow','rain','clear','night','snow','dawn'][round.n]||'clear';
const wind=()=>round.wind;
const cue=code=>t(code+'Cue');
const secs=ms=>(ms/1000).toFixed(2)+' '+t('sec');
const ep=n=>String(n+1).padStart(2,'0');
const label=n=>chapter(n)?ep(n)+'  /  '+t('ch'+n):n==='duel'?t('player')+' '+player:n==='free'?t('free'):n==='watch'?t('watch'):n==='echo'?t('echo'):t('daily');
const keys=()=>cam?t('ready'):prefs.pad?t('padTip'):mobile.matches?t('swipe'):isFree()?t('float'):t('keys');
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
function open(title,kicker='SVECHA  /  7.2',dismiss=resume){
  if(play.dataset.focus==='true')focusOnly(false);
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
  if(cam&&play.dataset.focus==='true')focusOnly(false);
  cam?.stop();cam=null;probe=null;low=false;tracking='loading';hand=null;
  $('monitor').hidden=true;$('hand').hidden=true;$('meter').value=0;$('hz').textContent='';
  view.resize(false);
}
function start(n,who=1,exercise=null){
  stopCamera();
  dismiss();round=new Round(n,today(),exercise,echoCode);settled=false;playing=true;player=who;hover=null;round.relaxed=calm;waveOpen=false;
  focusOnly(false);
  if(chapter(n))current=n;
  feedback=null;trail=[];waitMark=false;showTime=0;round.memory=isEcho()&&memory;
  hiddenMove=(n===5||round.memory)&&!exercise;fire.init();pausedUntil=0;
  refresh();sync();
}
function arrow(el,code){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const path=document.createElementNS(svg.namespaceURI,'path');
  svg.setAttribute('viewBox','0 0 32 20');svg.setAttribute('aria-hidden','true');
  path.setAttribute('d',(soft(code)?'M2 10 Q6 1 10 10 T18 10 H28':'M2 10 H28')+' M22 4 L28 10 22 16');
  if(direction(code)<0)path.setAttribute('transform','translate(32 0) scale(-1 1)');
  svg.append(path);el.append(svg);el.dataset.kind=soft(code)?'soft':'fast';
}
function track(parent,seq,selected=-1,hide=false,onPick=null){
  const box=node('div',null,parent,'echo-track');
  return seq.map((code,i)=>{
    const label=t(onPick?'echoRemove':'echoSteps')+' '+(i+1);
    const b=onPick?btn('',()=>onPick(i),false,box):node('span',null,box);
    if(i===selected)b.className='current';
    if(i<selected)b.className='past';
    if(hide&&i>=selected){b.textContent=String(i+1);tag(b,label)}
    else{arrow(b,code);tag(b,label+' · '+t(code))}
    return b;
  });
}
function echoShare(pattern,back=()=>echoIntro(pattern)){
  open(t('echoSend'),t('echo'),back);
  track(body,decode(pattern));
  node('p',t('echoCode')+'   ·   '+pattern);
  const field=node('textarea',null);field.id='echoLink';field.readOnly=true;field.rows=3;
  field.value=echoLink(pattern,prefs.lang);tag(field,t('echoSend'));
  note(t('echoSendNote'));
  const status=note('');status.setAttribute('role','status');
  btn(t('echoCopy'),async()=>{
    try{await navigator.clipboard.writeText(field.value);set(status,t('copied'))}
    catch{field.focus();field.select();set(status,t('copyHelp'))}
  },true).id='sendEcho';
  btn(t('return'),back);
}
function echoEditor(pattern='',invalid=false,back=()=>echoIntro(echoCode)){
  open(t('echoCustom'),t('echo'),back);
  note(t('echoRuleEdit'));
  const slots=node('div',null,body,'editor-slots');
  const codes=node('div',null,body,'echo-tools');
  const options=moves.map((move,i)=>{
    const b=btn('',()=>render(pattern+String(i+1)),false,codes);
    arrow(b,move);node('span',t(move),b);return b;
  });
  const caption=node('div',null,body,'echo-caption');caption.setAttribute('role','status');
  const row=node('div',null,body,'actions');
  const clear=btn(t('echoClear'),()=>render(''),false,row);
  const preview=btn(t('echoTry'),()=>echoIntro(pattern),true,row);preview.id='previewEcho';
  const recent=isFree()&&patternFrom(round.history);
  if(recent)btn(t('echoFrom'),()=>render(recent)).id='useMine';
  else note(t('echoByHand'));
  const label=node('label',t('echoCode'));
  const field=node('input',null,label);field.inputMode='numeric';field.id='enterPattern';
  field.autocomplete='off';field.maxLength=7;field.placeholder=firstPattern;
  const error=note(invalid?t('echoBad'):'');error.setAttribute('role','status');
  function enter(){
    const value=field.value.trim();
    if(validPattern(value))echoIntro(value);
    else{set(error,t('echoBad'));field.focus()}
  }
  field.onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing){e.preventDefault();enter()}
  };
  btn(t('echoUse'),enter).id='openCode';
  function render(next){
    pattern=next;slots.replaceChildren();
    if(pattern)track(slots,[...pattern].map(x=>moves[+x-1]),-1,false,i=>render(pattern.slice(0,i)+pattern.slice(i+1)));
    else node('span',t('echoEmpty'),slots,'note');
    set(caption,pattern.length+' / 6'+(pattern?'    ·    '+t('echoCode')+'   '+pattern:''));
    preview.disabled=!validPattern(pattern);clear.disabled=!pattern;
    for(const o of options)o.disabled=pattern.length>=6;
  }
  render(pattern);
}
function echoIntro(pattern=echoCode){
  const seq=decode(pattern);
  if(!seq){echoEditor('',true);return}
  const close=round.done?()=>start(current):resume;
  open(t('echo'),'SVECHA    /    7.2',close);
  const demo=node('div',null,body,'echo-scene mini-scene');
  const canvas=node('canvas',null,demo);canvas.setAttribute('aria-hidden','true');
  const view=painter(canvas),f=new Plume();
  const caption=node('b',null,demo),codeBadge=node('span',pattern,demo);
  tag(codeBadge,t('echoCode')+' '+pattern);
  const steps=track(body,seq,0);
  const row=node('div',null,body,'actions echo-play');
  let index=0,elapsed=0,last=0,running=false,rate=1;
  const playButton=btn('',()=>{
    if(running)pause();else{if(index>=seq.length)restart();else run()}
  },false,row);
  playButton.id='echoPlay';
  const tempo=btn('× 1',()=>{rate=rate===1?.6:1;set(tempo,'× '+rate)},false,row);
  tag(tempo,t('calm'));
  btn(t('rewind'),restart,false,row);
  node('p',t('echoRule'),body,'echo-rule');
  const l=node('label',t('echoHidden')),option=node('input',null,l);
  option.type='checkbox';option.checked=memory;option.id='echoMemory';
  option.onchange=()=>{memory=option.checked};
  btn(t('echoReady'),()=>{
    pause();echoCode=pattern;start('echo');
  },true).id='startEcho';
  const actions=node('div',null,body,'actions echo-actions');
  btn(t('echoCustom'),()=>echoEditor('',false,()=>echoIntro(pattern)),false,actions).id='editEcho';
  btn(t('echoSend'),()=>echoShare(pattern),false,actions).id='shareEcho';
  const recent=isFree()&&patternFrom(round.history);
  if(recent&&recent!==pattern)btn(t('echoFrom'),()=>echoIntro(recent)).id='useMine';
  function pause(){running=false;cancelAnimationFrame(studioFrame);set(playButton,t('filmPlay'))}
  function run(){
    pause();running=true;last=now();set(playButton,t('filmPause'));studioFrame=requestAnimationFrame(frame);
  }
  function restart(){index=0;elapsed=0;draw();run()}
  function draw(){
    if(canvas.clientWidth!==view.view?.w||canvas.clientHeight!==view.view?.h)view.resize(false);
    const i=Math.min(index,seq.length-1),code=seq[i],sign=direction(code),slow=soft(code);
    steps.forEach((s,k)=>s.className=k===index?'current':k<index?'past':'');
    set(caption,(i+1)+' / '+seq.length+'   ·   '+t(code));
    const motion=slow?860:260;
    const instant=motion+170;
    const local=Math.round(elapsed/10)*10;
    const arm=sweep(sign*.30,0,slow?850:138,.425);
    if(f.previewIndex!==i||local<f.t){f.init();f.previewIndex=i}
    for(let j=f.t+10;j<=local;j+=10){
      if(j===instant)f.push(arm,j);
      if(j===instant+690&&arm.out)f.relight(j);
      f.step(j,0,prefs.reduce);
    }
    const v=view.view,trail=[];
    if(v&&!prefs.reduce){
      for(let j=Math.max(170,local-225);j<=Math.min(local,instant);j+=10){
        const u=(j-170)/motion;
        trail.push({x:v.x+sign*(u-.5)*v.w*.57,y:v.mid,at:j});
      }
    }
    view.draw(f,local,{wind:0,low:true,quiet:prefs.reduce,weather:'aurora',trail});
  }
  function frame(ts){
    if(!running||!demo.isConnected||!dialog.open||document.hidden){pause();return}
    elapsed+=Math.min(90,Math.max(0,ts-last))*rate;last=ts;
    const length=soft(seq[index])?1830:1600;
    if(elapsed>=length){
      elapsed=0;index++;
      if(index>=seq.length){draw();pause();set(playButton,t('replay'));return}
    }
    draw();studioFrame=requestAnimationFrame(frame);
  }
  const observer=new ResizeObserver(()=>{if(canvas.isConnected)draw()});
  observer.observe(demo);
  const cleanup=new MutationObserver(()=>{if(!demo.isConnected){observer.disconnect();cleanup.disconnect()}});
  cleanup.observe(body,{childList:true});
  draw();pause();if(!prefs.reduce)run();
}

function watchIntro(){
  open(t('watch'),t('watchGoal'),round.done?()=>start(current):resume);
  node('p',t('watchRule'));note(t('watchNote'));
  const label=node('label',t('calm')),c=node('input',null,label);
  c.type='checkbox';c.checked=calm;
  btn(t('start'),()=>{calm=c.checked;start('watch')},true);
}
function showChapter(n){
  if(n==='echo'){echoIntro();return}
  if(n==='watch'){watchIntro();return}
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
  btn(t('echo')+'   ·   '+t('echoSend'),()=>echoIntro()).id='duelEcho';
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
  select.value=isFree()?round.wind:0;
  btn(t('start'),()=>{prefs.weather=s.value;put('prefs',prefs);start('free');round.setWind(Number(select.value));refresh()},true);
  btn(t('watch')+'   →',watchIntro).id='watch';
  btn(t('echo')+'   →',()=>echoIntro()).id='echo';
  if(isFree()&&patternFrom(round.history))btn(t('echoSaved'),()=>echoIntro(patternFrom(round.history))).id='myEcho';
  if(isFree()&&round.tries){
    btn(t('mirror'),mirror).id='mirror';
    btn(t('moves'),()=>{open(t('moves'),t('free'));review(round);btn(t('resume'),resume,true)});
  }
}
function subview(title,eyebrow,action){
  const nodes=[...body.childNodes],dismissBefore=closeAction,y=dialog.scrollTop;
  const anchor=document.activeElement;
  function back(){
    cancelAnimationFrame(studioFrame);
    body.replaceChildren(...nodes);closeAction=dismissBefore;
    dialog.scrollTop=y;anchor?.focus({preventScroll:true});
  }
  open(title,eyebrow,back);
  action(back);
}
function card(s){
  subview(t('scorecard'),'SVECHA   /   7.2',back=>{
    const field=node('textarea',null);
    field.readOnly=true;field.rows=isEcho()||round.wave?7:6;tag(field,t('scorecard'));
    field.value=['SVECHA 7.2   ·   '+label(round.n),
      t('accuracy')+'   '+s.accuracy+'%',t('attempts')+'   '+s.tries,
      t('chain')+'   '+s.chain,t('label')+'   '+t(s.source==='pad'?'tap':s.source),
      t('active')+'   '+secs(s.time)].join('\n');
    if(isEcho())field.value+='\n'+echoCode+'   ·   '+t(round.memory?'echoHidden':'echoShown');
    if(round.wave)field.value+='\n'+t(round.relaxed?'calm':'normalPace');
    note(t('yourChoice'));
    const status=note('');status.setAttribute('role','status');
    btn(t('copyText'),async()=>{
      try{await navigator.clipboard.writeText(field.value);set(status,t('copied'))}
      catch{field.focus();field.select();set(status,t('copyHelp'))}
    },true).id='copyText';
    btn(t('return'),back);
  });
}
function mirror(){
  const list=round.history;
  if(!list.length)return;
  const wrong=list.findIndex(m=>m.result!=='ok');
  let i=isFree()?list.length-1:Math.max(0,wrong);
  subview(t('mirror'),t('mistakes'),back=>{
    const line=node('div',null,body,'mirror-head');
    const before=btn('←',()=>choose(i-1),false,line);tag(before,t('older'));
    const info=node('div',null,line),counter=node('small',null,info),goal=node('strong',null,info);
    const next=btn('→',()=>choose(i+1),false,line);tag(next,t('newer'));
    const pair=node('div',null,body,'dual');
    const views=['mine',isFree()?'contrast':'example'].map(id=>{
      const frame=node('div',null,pair,'mini-scene');
      const canvas=node('canvas',null,frame);canvas.setAttribute('aria-hidden','true');
      node('span',t(id),frame);
      return {canvas,view:painter(canvas),label:node('b',null,frame)};
    });
    const slider=node('input',null);slider.type='range';slider.id='scrub';
    slider.min='0';slider.max=String(duration);slider.step='10';tag(slider,t('seek'));
    const buttons=node('div',null,body,'actions transport');
    let playing=false,at=0,previous=0,model,scale=.5;
    const toggle=btn('',()=>{
      if(playing)pause();
      else{if(at>=duration||at===impact+240)at=0;run()}
    },false,buttons);
    const speed=btn('× 0.5',()=>{scale=scale===.5?1:.5;set(speed,'× '+scale)},false,buttons);
    btn(t('rewind'),()=>{at=0;run()},false,buttons);
    const text=node('p',null,body,'hint');text.setAttribute('aria-live','polite');
    const callout=note('');
    if(!isFree())btn(t('tryMove'),()=>start(round.n,1,model.exercise),true).id='repeatMove';
    btn(t(isFree()?'resume':'return'),isFree()?resume:back,isFree());
    note(t('simulation'));
    function draw(){
      slider.value=String(Math.round(at/10)*10);
      for(const [j,{canvas,view,label}] of views.entries()){
        if(view.view?.w!==canvas.clientWidth||view.view?.h!==canvas.clientHeight)view.resize(false);
        const g=j?model.guide:model.input;
        const f=still(g,model.wind,Math.floor(at/10)*10,prefs.reduce);
        view.draw(f,f.t,{wind:model.wind,quiet:prefs.reduce,weather:theme(),low:true,trail:[]});
        set(label,g?(g.sign<0?'←  ':'→  ')+t(g.out?'outcome':'stillBurns'):t('none'));
      }
    }
    function pause(){playing=false;set(toggle,t('filmPlay'));cancelAnimationFrame(studioFrame)}
    function step(ts){
      if(!slider.isConnected||!playing)return;
      at=Math.min(duration,at+Math.max(0,ts-previous)*scale);
      previous=ts;draw();
      if(at>=duration)pause();else studioFrame=requestAnimationFrame(step);
    }
    function run(){
      pause();playing=true;set(toggle,t('filmPause'));previous=now();
      studioFrame=requestAnimationFrame(step);
    }
    slider.oninput=()=>{pause();at=+slider.value;draw()};
    function choose(index){
      if(index<0||index>=list.length)return;
      i=index;pause();const mv=list[i];model=comparison(mv);
      before.disabled=i===0;next.disabled=i===list.length-1;
      set(counter,(round.tries-list.length+i+1)+' / '+round.tries+(mv.wind?'   ·   '+t('wind')+(mv.wind<0?' ←':' →'):''));
      set(goal,t(mv.code==='free'?'freeTitle':mv.code));
      set(text,mv.result==='early'?t('retryGate')+'  '+secs(Math.max(0,mv.wait-mv.ms)):
        t(mv.result!=='ok'?mv.result:isFree()?'outside':'ok'));
      set(callout,cue(model.code)+(round.wave?' · '+t('watchDrill'):''));
      at=impact+240;draw();
    }
    const resize=new ResizeObserver(()=>{
      if(slider.isConnected)draw();
    });
    resize.observe(pair);
    const cleanup=new MutationObserver(()=>{if(!pair.isConnected){resize.disconnect();cleanup.disconnect()}});
    cleanup.observe(body,{childList:true});
    choose(i);
  });
}
function focusOnly(value){
  play.dataset.focus=String(value);$('returnUI').hidden=!value;
  if(value)$('returnUI').focus({preventScroll:true});else play.focus({preventScroll:true});
}

function profile(){
  open(t('profile'),t('summit'),round.done?()=>start(nextChapter(stats)):resume);
  metrics([['wins',stats.marks.filter(Boolean).length+'/7'],['accuracy',stats.tries?Math.round(stats.hits*100/stats.tries)+'%':'—'],['days',stats.days]]);
  if(!stats.runs)node('p',t('empty'));
  else node('p',t('mark')+'  ·  '+stats.marks.reduce((a,b)=>a+b,0)+' / 21');
  note(t('info'));note(t(persistent?'local':'memoryOnly'));
  btn(t('continue'),()=>showChapter(nextChapter(stats)),true);btn(t('route'),route);
  btn(t('erase'),()=>{
    open(t('sure'),'SVECHA  /  7.2',profile);
    btn(t('cancel'),profile,true);btn(t('erase'),()=>{
      try{localStorage.removeItem('svecha.summit.progress')}catch{persistent=false}
      stats=restore('');first=null;start(0);
    });
  });
}
function coach(){
  const code=round.target,step=soft(code)?0:direction(code)===-1?2:1;
  open(t(code==='free'?'lesson3d':code),t('coach')+'    /    3D');
  if((round.n===5||isEcho())&&!round.exercise)tokens(round.seq);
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
  $('hideUI').hidden=!isFree()||pad||air&&(tracking!=='ready'||!!probe);
  tag($('hideUI'),t('minimal'));set($('hideUI').querySelector('span'),t('minimal'));
  tag($('returnUI'),t('unhide'));
  $('pad').hidden=!pad;play.dataset.pad=String(pad);
  for(const [i,code] of ['left','softL','softR','right'].entries())tag($('pad').children[i],t(code));
  for(const id of ['route','free','daily','duel','stats']){
    set($(id).querySelector('span'),t(id==='daily'?'today':id));
    $(id).setAttribute('aria-pressed',String(round.n===id||id==='free'&&['watch','echo'].includes(round.n)||id==='route'&&chapter(round.n)));
  }
  play.dataset.weather=theme();play.dataset.check=String(checking());
  $('gauge').hidden=!round.wave||checking();play.dataset.wave=String(!!round.wave);
  set($('chapter'),checking()?t('response'):round.exercise?t('drill'):label(round.n));
  const code=feedback?.move.code||round.target;
  set($('goal'),isFree()?t('freeTitle'):hiddenMove&&!feedback?t('recall'):t(code));
  const seq=$('sequence');seq.replaceChildren();
  if(isEcho()&&!checking())track(seq,round.seq,round.hits,round.memory);
  else if(!isFree()&&!checking()){
    for(let i=0;i<round.seq.length;i++)node('i',null,seq,i<round.hits?'got':i===round.hits?'now':'').setAttribute('aria-hidden','true');
    node('small',round.hits+' / '+round.seq.length,seq);
  }
  $('series').hidden=!round.chain||isFree()||checking();
  set($('series').querySelector('span'),t('chain'));set($('series').querySelector('b'),'×'+round.chain);
  const field=feedback?.wind??wind();
  set($('breeze'),field?t('wind')+(field<0?'   ←':'   →'):'');
  message();
}
function message(){
  const prompt=$('prompt'),tip=$('tip');
  let title='',sub=keys(),tone='';
  if(checking()){responseMessage();return}
  if(probe){
    title=tracking==='loading'?t('loading'):t('measuring')+'  ·  '+Math.ceil(probe.left(now())/1000)+' '+t('sec');
    sub=tracking==='ready'?t('hold'):tracking==='loading'?t('frame'):t(tracking);
  }else if(feedback){
    tone=feedback.ok?'good':'hint';
    title=feedback.ok?(isFree()?t(feedback.g?.out?'outcome':'lit'):'✓  '+t('ok')):t(feedback.move.result);
    sub=feedback.ok?(isFree()?t('practice'):round.hits+' / '+round.seq.length):cue(feedback.move.code);
  }else if(cam&&tracking!=='ready'){
    title=t(tracking);sub=low?t('slowHz'):t('reset');
  }else if(round.wave){title=waveOpen?t('go')+'  ·  '+cue(round.target):t('watchWait')}
  else if(waiting()){title=t('wait');sub=t('holdNote')}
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
function echoFinish(s){
    open(t('echoDone'),t('echo')+'    /    '+echoCode,()=>start('free'));
    track(body,round.seq,round.seq.length);
    metrics([['accuracy',s.accuracy+'%'],['attempts',s.tries],['chain',s.chain]]);
    node('p',t(round.memory?'echoHidden':'echoShown')+'    ·    '+t(s.advice));
    btn(t('retry'),()=>start('echo'),true).id='againEcho';
    btn(t('mirror'),mirror).id='mirror';
    btn(t('echoSend'),()=>echoShare(echoCode,()=>echoFinish(s))).id='shareEcho';
    btn(t('echoCustom'),()=>echoEditor('',false,()=>echoFinish(s))).id='editEcho';
    btn(t('scorecard'),()=>card(s)).id='scorecard';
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
  if(round.wave){
    open(t('watchDone'),t('watch'),()=>start('free'));
    metrics([['accuracy',s.accuracy+'%'],['extinctions',round.extinctions],['chain',s.chain]]);
    node('p',t('tip')+'  ·  '+t(s.advice));
    btn(t('mirror'),mirror).id='mirror';btn(t('retry'),watchIntro,true);
    btn(t('free'),()=>start('free'));btn(t('scorecard'),()=>card(s)).id='scorecard';
    return;
  }
  if(isEcho()){echoFinish(s);return}
  const medal=score(stats,round);put('progress',stats);
  const n=round.n,last=n===6,day=n==='daily';
  open(t(day?'dailyWin':last&&stats.marks.every(Boolean)?'complete':'completed'),label(n),()=>start(n));
  if(!day)node('div','◆  '.repeat(medal.marks)+'◇  '.repeat(3-medal.marks),body,'eyebrow');
  metrics([['accuracy',s.accuracy+'%'],['attempts',s.tries],['chain',s.chain]]);
  node('p',t('tip')+'  ·  '+t(s.advice));
  if(!persistent)note(t('memoryOnly'));
  if(day&&!medal.fresh)note(t('dailyDone'));
  btn(t('mirror'),mirror).id='mirror';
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
  btn(t('scorecard'),()=>card(s)).id='scorecard';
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
  note(t('expCamera'));node('p',t('cameraNote'));note(t('cameraInfo'));
  const choice=node('label',t('compute')),sel=node('select',null,choice,'pill');
  node('option','CPU',sel).value='cpu';node('option',t('auto'),sel).value='auto';
  sel.value=useGPU?'auto':'cpu';sel.onchange=()=>{useGPU=sel.value==='auto'};
  function launch(measure){
    dismiss();backend=null;tracking='loading';round.pause(now());lastCamera=0;down=null;trail=[];
    probe=measure==='movement'?new ResponseCheck():measure?new Meter():null;
    cam=camera($('video'),sample,()=>{stopCamera();refresh();airPanel(true)},useGPU);
    view.resize(true);refresh();
  }
  btn(t(failed?'retryCam':'enable'),()=>launch(false),true);
  btn(t('measure'),()=>launch(true)).id='measure';
  note(t('explainCheck'));
  btn(t('responseBtn'),()=>launch('movement')).id='responseTest';
  note(t('responseInfo'));btn(t('noCam'),resume);
}
function responseMessage(){
  const phase=probe.phase(now());
  if(!phase){
    set($('goal'),t('response'));set($('prompt'),t(tracking));
    set($('tip'),t('frame'));return;
  }
  const seconds=Math.ceil(phase.left/1000)+' '+t('sec');
  const ready=tracking==='ready';
  set($('goal'),phase.sign?(phase.sign>0?'→  '+t('responseRight'):'←  '+t('responseLeft')):t('responseStill'));
  set($('prompt'),ready?t(phase.sign?'responseOnce':'responseStill'):t(tracking));
  set($('tip'),(phase.sign?(phase.index+1)+' / 10   ·   ':'')+seconds);
  $('prompt').dataset.tone=ready?'good':'hint';
}
function responseReport(result){
  stopCamera();refresh();open(t('response'),'SVECHA   /   30 '+t('sec'));
  if(result.unavailable)node('p',t('responseLost'));
  else{
    metrics([['responseRight',result.right+'/5'],['responseLeft',result.left+'/5'],['responseBlank',result.blank]]);
    metrics([['responseWrong',result.opposite],['responseExtra',result.extra],['responseRest',result.rest]]);
    note(t('visibility')+'   '+result.coverage+'%   ·   '+t('responseBlind')+'   '+result.blind+' / 10');
    note(t('responseNote'));
  }
  btn(t('keep'),resume,true);
  btn(t('responseAgain'),()=>airPanel());
}

function measured(result){
  stopCamera();refresh();open(t('measuring'),'SVECHA   /   10 '+t('sec'));
  metrics([['throughput',result.hz.toFixed(1)+' Hz'],['delay',result.median+' ms'],['visibility',result.coverage+'%']]);
  node('p',t(result.hint));
  note(t('checkNote'));note((backend||'CPU')+'    ·    Σ  '+result.rawHz.toFixed(1)+' Hz    ·    P95  '+result.p95+' ms');
  btn(t('keep'),resume,result.hint==='slowDevice');
  btn(t('cam'),()=>airPanel(),result.hint!=='slowDevice');
}
function sample(r){
  if(!cam||dialog.open||document.hidden)return;
  lastCamera=now();
  if(probe)probe.add(lastCamera,r);
  const changed=tracking!==r.hint,wasLow=low;
  tracking=r.hint;low=!!r.fps&&r.fps<TARGET_HZ;
  if(isFree()&&changed){
    $('hideUI').hidden=tracking!=='ready'||!!probe;
    if(tracking!=='ready'&&play.dataset.focus==='true')focusOnly(false);
  }
  $('meter').value=r.level;
  backend=r.delegate;
  set($('hz'),r.fps?Math.floor(r.fps)+' Hz · '+r.delegate:r.delegate);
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
  const field=round.field(at);
  const played=round.attempt(at,stroke,source);
  if(!played)return;
  lockStart=at;feedback={...played,wind:field};play.dataset.ready='false';
  if(played.g){
    fire.push(played.g,at);
    if(speaking)sfx.play(played.g.out);
  }
  if(!played.ok)hiddenMove=false;
  showTime=at+(played.ok?(played.g?.out?720:540):1000);
  if(isFree())showTime=at+(played.g?.out?780:played.ok?125:530);
  if(round.done&&cam)stopCamera();
  refresh();
}
function tick(at){
  if(!playing||document.hidden||dialog.open){requestAnimationFrame(tick);return}
  if(probe){
    const result=probe.report(at);
    if(result){if(checking())responseReport(result);else measured(result);requestAnimationFrame(tick);return}
    if(at-lastRender>120)message();
  }
  if(cam&&tracking==='ready'&&at-lastCamera>225){
    if(play.dataset.focus==='true')focusOnly(false);
    $('hideUI').hidden=true;tracking='late';hand=null;$('hand').hidden=true;
    round.pause(lastCamera);message();
  }
  if(feedback&&at>=showTime){
    if(round.done){finish();requestAnimationFrame(tick);return}
    if(feedback.g?.out){
      fire.relight(showTime);pausedUntil=showTime+170;
      if(speaking)sfx.play(false,true);
    }
    if((round.n===5||round.memory)&&!round.exercise&&feedback.ok)hiddenMove=true;
    feedback=null;refresh();
  }
  sync(at);
  const unlock=feedback?showTime+(feedback.g?.out?170:0):pausedUntil;
  const showLock=unlock>at&&!prefs.reduce&&!round.done&&!(isFree()&&!feedback?.g?.out&&feedback?.ok);
  $('wick').hidden=!showLock;
  if(showLock)$('wick').firstElementChild.style.transform='scaleX('+Math.max(0,(at-lockStart)/(unlock-lockStart))+')';
  if(round.wave&&!checking()){
    const phase=round.phase(at);
    $('gauge').lastElementChild.style.left=100*phase.fraction+'%';
    $('gauge').dataset.open=String(phase.open);
    if(phase.open!==waveOpen){waveOpen=phase.open;message()}
  }
  if(waitMark!==waiting()){waitMark=waiting();message()}
  if(at-lastRender>=(cam?(probe||tracking!=='ready'?130:low?64:32):prefs.reduce?48:16)){
    const v=view.view;
    const code=round.target;
    while(trail.length&&at-trail[0].at>255)trail.shift();
    if(v)view.draw(fire,at,{wind:feedback?.wind??round.field(at),low:!!cam||low,quiet:prefs.reduce,weather:theme(),
      guide:prefs.assist&&(!round.wave||waveOpen)&&!feedback&&!cam&&!hiddenMove&&!waiting()&&!isFree()&&!prefs.pad,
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
  down.path=new Stroke({x:down.x,y:down.y,at:down.at},view.view);
  play.setPointerCapture(e.pointerId);trail=[down];
};
play.onpointermove=e=>{
  if(!down&&e.pointerType==='mouse'&&!e.buttons&&!cam&&!prefs.reduce&&canAct(now())){
    const p={x:e.clientX-play.getBoundingClientRect().left,y:e.clientY,at:e.timeStamp};
    const kick=breeze(hover,p,view.view);hover=p;
    if(kick)fire.preview=kick;
    return;
  }
  if(!down||down.id!==e.pointerId)return;
  const left=play.getBoundingClientRect().left;
  const p={x:e.clientX-left,y:e.clientY,at:e.timeStamp};
  for(const s of e.getCoalescedEvents?.()||[])
    down.path.add({x:s.clientX-left,y:s.clientY,at:s.timeStamp});
  down.path.add(p);
  const v=view.view,dx=(p.x-down.x)/Math.min(v.w,v.h);
  const near=Math.max(0,1-Math.hypot(p.x-v.x,p.y-v.mid)/(Math.min(v.w,v.h)*.29));
  if(Math.abs(dx)>.02)fire.preview=Math.sign(dx)*Math.min(.52,Math.abs(dx)*2.8)*near;
  trail.push(p);if(trail.length>42)trail.shift();
};
play.onpointerup=e=>{
  if(!down||down.id!==e.pointerId)return;
  const p={x:e.clientX-play.getBoundingClientRect().left,y:e.clientY,at:e.timeStamp},a=down;down=null;
  trail.push(p);
  act(a.path.finish(p),'touch');
};
play.onpointercancel=play.onlostpointercapture=()=>{down=null};
window.addEventListener('keydown',e=>{
  // Handle one level per Escape even when the browser offers a
  // non-cancelable native dialog close on repeated back navigation.
  if(dialog.open){
    if(e.key==='Escape'&&!e.isComposing){
      e.preventDefault();if(!e.repeat)closeAction?.();
    }
    return;
  }
  if(e.repeat||!playing||round.done||e.target.closest('select,input'))return;
  if(e.key==='Escape'&&play.dataset.focus==='true'){focusOnly(false);return}
  if(e.key==='Escape'||e.code==='KeyP'){e.preventDefault();settings();return}
  if(cam||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();synthetic(e.key==='ArrowLeft'?-1:1,e.shiftKey,'key');
});
for(const b of $('pad').children)b.onclick=()=>synthetic(+b.dataset.sign,b.dataset.soft==='1','pad');
$('hideUI').onclick=()=>focusOnly(true);$('returnUI').onclick=()=>focusOnly(false);
$('settings').onclick=$('brand').onclick=settings;
$('coach').onclick=coach;$('camera').onclick=()=>airPanel();
$('monitor').onclick=()=>{
  if(!cam||probe)return;
  round.pause(now());cam.reset();$('hideUI').hidden=true;tracking='hold';hand=null;$('hand').hidden=true;message();
};
$('free').onclick=freePlay;$('route').onclick=route;$('duel').onclick=duel;
$('daily').onclick=()=>showChapter('daily');$('stats').onclick=profile;
$('audio').onclick=async()=>{
  if(speaking){sfx.stop();speaking=false}
  else{speaking=await sfx.wake();if(speaking)sfx.play(false,true)}
  $('audio').setAttribute('aria-pressed',String(speaking));
};
$('lang').onchange=e=>{prefs.lang=e.target.value;t=words(prefs.lang);put('prefs',prefs);refresh();play.focus()};
dialog.oncancel=e=>{
  e.preventDefault();
  if(e.cancelable)closeAction?.();
  else queueMicrotask(()=>{if(!dialog.open){dialog.showModal();closeAction?.()}});
};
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
  await ready.decode();$('loading').hidden=true;start(params.get('mode')==='free'?'free':current);
  if(params.get('mode')==='watch')watchIntro();
  if(params.get('mode')==='echo')echoIntro(location.hash?location.hash.slice(1):firstPattern);
  requestAnimationFrame(tick);
}catch(err){
  $('loading').hidden=false;$('retry').hidden=false;$('retry').firstElementChild.onclick=()=>location.reload();
  console.error(err);
}
