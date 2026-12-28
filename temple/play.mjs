import {mentorView} from './mentor.mjs';
import {daily,journey,credit,challenge,decodeDuel,climate,skies} from './journey.mjs';
import {invitation,transfer} from './transfer.mjs';
import {rainScene,rain,mentor} from './scene.mjs';
import {camera} from './camera.mjs';
import {Flame,sweep,training,duelWinner} from './motion.mjs';
import {validId,startRecord,parse,encode,day,dateLabel} from './record.mjs';
import {translator} from './words.mjs';

const $=id=>document.getElementById(id), stage=$('stage'), sheet=$('sheet'), box=$('content');
const flame=new Flame(), quiet=matchMedia('(prefers-reduced-motion: reduce)');
const perf=()=>performance.now(), qs=new URLSearchParams(location.search);
let lang=['ru','uz','en'].includes(qs.get('lang'))?qs.get('lang'):'ru',t=translator(lang);
const profileKey='svecha.dojo63.game', studyKey='svecha.dojo63.slot';
let saved=true;
function get(k){try{return localStorage.getItem(k)}catch{saved=false;return null}}
function save(k,data){try{localStorage.setItem(k,data)}catch{saved=false}}
function blank(){return {dailyCount:0,lastDaily:0,rounds:0,best:0,first:0,total:0,hits:0,last:0,days:0,clean:0,school:0,air:0}}
function restore(){
  const base=blank();
  try{const data=JSON.parse(get(profileKey));for(const k of Object.keys(base))
    if(Number.isSafeInteger(data?.[k])&&data[k]>=0)base[k]=data[k]}catch{}
  return base;
}
let stats=restore(), record=parse(get(studyKey)), wanted=location.hash.slice(1);
let mode='classic',begin=0,first=null,tries=0,hits=0,paused=0,phase=0,vsA=null;
let slow=false,down=null,lock=0,air=null,tracking='loading',notice=0,noticeText='',renderer,previous=0;
const vs=()=>mode==='vs',pilot=()=>mode==='test',school=()=>mode==='school';
const ticket=invitation(wanted),friend=decodeDuel(wanted);
if(ticket)wanted=ticket.ref;
let sky=skies.includes(get('s63.sky'))?get('s63.sky'):'rain',trial=daily(),opponent=null,screenTimer=0,reportState='off';
const master=mentorView($('figure')),weather=climate($('weather'));
const course=()=>mode==='daily'||school(),remote=()=>mode==='remote';
const task=()=>mode==='daily'?trial.steps[Math.min(hits,2)]:Math.min(hits,2);
const selectedSky=()=>pilot()||vs()||remote()?'rain':mode==='daily'?trial.sky:sky;
const pathLevel=()=>journey(stats).level;
const inbox=transfer({get:k=>location.origin==='https://svecha-dojo-63.vercel.app'?get(k):null,save,clear:key=>{try{localStorage.removeItem(key)}catch{saved=false}},
 change:state=>{
  reportState=state;
  if($('delivery'))reportUpdate();
 }});
reportState=inbox.state();
const sec=ms=>(ms/1000).toFixed(2)+' '+t('sec');
function node(tag,text,parent=box,cls=''){
  const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el;
}
function open(title,label='SVECHA   /   6.3'){
  cancelAnimationFrame(screenTimer);down=null;box.replaceChildren();node('div',label,box,'kicker');
  node('h2',title).id='heading';if(!sheet.open)sheet.showModal();
  sheet.scrollTop=0;
}
function btn(label,action,primary=false){
  const b=node('button',label,box,primary?'solid':'');b.onclick=action;return b;
}
const note=s=>node('p',s,box,'note');
function close(){cancelAnimationFrame(screenTimer);sheet.close();stage.focus({preventScroll:true})}
function metrics(pairs){
  const row=node('div','',box,'row');
  for(const [key,value] of pairs){
    const m=node('div',t(key),row,'metric');node('b',value,m);
  }
}
function pick(label,values,value,onChange){
  const l=node('label',t(label)),s=node('select','',l);
  for(const [k,v] of Object.entries(values)){const opt=node('option',t(v),s);opt.value=k}
  s.value=value;s.onchange=()=>onChange(s.value);return s;
}
function say(text,ms=1200){noticeText=text;notice=perf()+ms;$('status').textContent=text}
function remember(){save(profileKey,JSON.stringify(stats))}
function log(){if(record)save(studyKey,encode(record))}
function refresh(){
  document.documentElement.lang=lang;$('lang').value=lang;
  const rated=pilot()||vs()||remote();
  for(const id of ['classic','school','cam','vs','daily']){
    $(id).querySelector('span').textContent=t(id==='cam'&&air?'stopCam':id==='daily'?'today':id);
    $(id).setAttribute('aria-pressed',String(id==='cam'?!!air:mode===id));
  }
  $('profile').setAttribute('aria-label',t('profile'));$('profile').title=t('profile');
  $('journey').textContent='◇  '+t('rank'+pathLevel())+'   ·   '+pathLevel()+'/5';
  $('journey').hidden=$('profile').hidden=$('lang').hidden=rated;
  $('sky').hidden=rated||mode==='daily';$('sky').textContent='✧ '+t(selectedSky());$('sky').title=t('world');
  stage.dataset.sky=selectedSky();
  $('log').setAttribute('aria-label',t('report'));$('log').title=t('report');
  $('log').hidden=!record||rated;$('log').textContent=record?.id||'';
  $('nav').hidden=rated;$('exit').hidden=!rated;$('exit').textContent=t('leave');
  $('guide').hidden=!air;$('tutor').hidden=$('sensei').hidden=!course();$('arrow').hidden=!!air||course()||pilot();
  $('lesson').textContent=(school()?t('lesson'):t('today'))+' 0'+Math.min(3,hits+1)+' / 03';
  $('goal').textContent=course()?t(['calm','rightTitle','leftTitle'][task()]):t('game');
  $('count').textContent=pilot()?record.id:vs()?t('player')+' '+phase:remote()?t('remote'):school()?t('school'):mode==='daily'?t(trial.sky)+' · '+dateLabel(trial.day):hits+' / 3';
  [...$('dots').children].forEach((el,i)=>el.classList.toggle('on',i<hits));
  $('prompt').textContent=air&&tracking!=='ready'?t(tracking):course()?t(['soft','right','left'][task()]):pilot()?'':air?t('ready'):t('quick');
  $('foot').textContent=air?t('reset'):rated?'':course()&&task()===0?'Shift + ← / →':t('keys');
  $('foot').style.pointerEvents=air?'auto':'none';$('foot').style.cursor=air?'pointer':'default';
  $('foot').setAttribute('role',air?'button':'note');$('foot').tabIndex=air?0:-1;
}
function world(){
 stopCamera();open(t('world'));
 for(const id of skies){
   const b=btn(t(id),()=>{sky=id;save('s63.sky',id);start(mode)});
   b.className='world';b.setAttribute('aria-pressed',String(sky===id));node('small',t(id+'Note'),b);
 }
 btn(t('cancel'),()=>start(mode));
}
function path(){
 stopCamera();open(t('path'),t('rank'+pathLevel())+'    /    '+pathLevel()+' · 5');
 const j=journey(stats);
 j.tasks.forEach((ok,i)=>node('p',(ok?'✓ ':'◇ ')+t('rank'+(i+1))+' · '+t('task'+i),box,'step '+(ok?'done':j.level===i?'now':'')));
 note(t('dailyCount')+' · '+stats.dailyCount+' / 3');
 btn(t(j.level===1?'school':j.level<3?'classic':'daily'),()=>j.level>=3?dayPanel():start(j.level===1?'school':'classic'),true);
 btn(t('profile'),profile);btn(t('back'),()=>start());
}
function dayPanel(){
 stopCamera();trial=daily();open(t('daily'),t(trial.sky)+' · '+dateLabel(trial.day));
 node('p',t('dailyNote'));
 for(const [i,id] of trial.steps.entries())node('div',(i+1)+'  ·  '+t(['soft','right','left'][id]),box,'step done');
 if(stats.lastDaily===trial.day)note(t('dailyDone'));
 btn(t('toPlay'),()=>start('daily'),true);btn(t('back'),()=>start());
}
function study(){
 stopCamera();const step=task();open(t(['calm','rightTitle','leftTitle'][step]),t('school')+'    /    3D');
 const panel=node('div','');panel.id='studio';const canvas=node('canvas','',panel);
 canvas.width=canvas.height=280;
 const view=mentorView(canvas);let paused=false;
 function draw(now){if(!sheet.open||!canvas.isConnected)return;view.draw(now,step,false,quiet.matches&&!canvas.dataset.motion);screenTimer=requestAnimationFrame(draw)}
 screenTimer=requestAnimationFrame(draw);
 note(t('rotate'));node('p',t(['soft','right','left'][step]));
 const controls=node('div','',box,'row');
 const replay=btn(t('replay'),()=>{view.reset();view.pause(false);paused=false;canvas.dataset.motion='1';pause.textContent=t('pause')});
 const pause=btn(t('pause'),()=>{paused=!paused;view.pause(paused);pause.textContent=t(paused?'resume':'pause')});
 controls.append(replay,pause);
 btn(t('toPlay'),()=>{close();refresh();stage.focus()},true);
}
function challengePanel(other=null){
 stopCamera();opponent=other;open(t(other?'duelInvite':'remote'));
 if(other)metrics([['attempts',other.tries],['time',sec(other.ms)]]);
 node('p',t(other?'duelRule':'soloInvite'));note(t('duelInfo'));
 btn(t(other?'accept':'make'),()=>start('remote'),true);btn(t('back'),()=>start());
}
function sharePanel(points){
 const token=challenge(points.tries,points.ms);
 if(!token){note(t('linkLong'));return}
 const url='https://svecha-dojo-63.vercel.app/temple/?lang='+lang+'#'+token;
 const link=node('input','');link.id='link';link.readOnly=true;link.value=url;link.setAttribute('aria-label',t('share'));
 const copy=btn(t('linkCopy'),async()=>{
   try{await navigator.clipboard.writeText(url);copy.textContent=t('linkDone')}
   catch{link.focus();link.select();copy.textContent=t('manual')}
 },true);
 note(t('duelInfo'));
}
function stopCamera(){
  if(air)air.stop();air=null;tracking='loading';$('marker').hidden=true;$('meter').value=0;$('rate').textContent='';refresh();
}
function start(next='classic',player=0){
  stage.hidden=false;$('splash').hidden=true;close();down=null;mode=next;phase=player;lock=0;hits=tries=0;first=null;paused=0;
  master.reset();begin=perf();flame.reset(begin);say('',0);refresh();
}
function profile(){
  stopCamera();open(t('profile'));
  metrics([['wins',stats.rounds],['accuracy',stats.total?Math.round(100*stats.hits/stats.total)+'%':'—'],
    ['reaction',stats.first?sec(stats.first):'—'],['best',stats.best?sec(stats.best):'—'],['streak',stats.days&&day()-stats.last<=1?stats.days:0]]);
  btn(t('path')+' · '+t('rank'+pathLevel()),path);
  note(t('statsNote'));node('p',t('badges'));
  const row=node('div','',box,'row');
  for(const key of ['first','clean','school','air'])node('div',(stats[key]?'✓ ':'◇ ')+t(key),row,'badge'+(stats[key]?' won':''));
  note(t(saved?'local':'memory'));
  btn(t('back'),()=>start(),true);
  btn(t('erase'),()=>{
    if(inbox.state()!=='off'){open(t('report'));note(t('eraseFirst'));btn(t('report'),report,true);btn(t('back'),()=>start());return}
    open(t('sure'));btn(t('cancel'),profile,true);btn(t('erase'),()=>{
      try{localStorage.removeItem(profileKey);localStorage.removeItem(studyKey);localStorage.removeItem('s63.sky');sky='rain'}catch{saved=false}
      record=null;stats=blank();history.replaceState(null,'',location.pathname+location.search);start();
    });
  });
}
function enable(){
  if(air){stopCamera();start(mode);return}
  open(t('cam'));node('p',t('cameraNote'));note(t('cameraInfo'));
  btn(t('enable'),()=>{
    start(mode);tracking='loading';
    air=camera($('video'),r=>{
      slow=!!r.fps&&r.fps<15;
      if(tracking!==r.hint){tracking=r.hint;refresh()}
      $('meter').value=r.level;$('rate').textContent=r.fps?r.fps+' Hz':'';
      $('marker').hidden=!r.x;if(r.x)$('marker').style.left=(r.x*100)+'%';
      if(r.g)act(r.g,'air');
    },()=>{queueMicrotask(()=>{stopCamera();say(t('failed'),5000)})});refresh();
  },true);
  btn(t('cancel'),()=>start(mode));
}
function duel(){
  stopCamera();open(t('duel'));node('p',t('rules'));
  btn(t('remote'),()=>challengePanel());
  btn(t('player')+' 1',()=>{vsA=null;start('vs',1)},true);btn(t('back'),()=>start());
}
function finish(ms){
  const points={ms,tries};
  if(remote()){
    const win=opponent?duelWinner(points,opponent):0;
    open(t(!opponent?'share':win===0?'draw':win===1?'beat':'lost'),t('remote'));
    node('p',t('you')+' · '+tries+' · '+sec(ms));
    if(opponent)node('p',t('their')+' · '+opponent.tries+' · '+sec(opponent.ms));
    sharePanel(points);
    btn(t('againDuel'),()=>start('remote'));
  }else if(vs()){
    if(phase===1){
      vsA=points;open(t('pass'),t('duel'));metrics([['attempts',tries],['time',sec(ms)]]);
      btn(t('player')+' 2',()=>start('vs',2),true);
    }else{
      const winner=duelWinner(vsA,points);
      open(winner?t('win')+' · '+t('player')+' '+winner:t('draw'),t('duel'));
      [vsA,points].forEach((p,i)=>node('p',t('player')+' '+(i+1)+' · '+t('attempts')+' '+p.tries+' · '+sec(p.ms)));
      btn(t('next'),duel,true);
    }
  }else{
    stopCamera();const levelBefore=pathLevel();open(t(school()?'trained':mode==='daily'?'dailyWin':'finish'));
    if(school())stats.school=1;
    else if(mode==='daily')credit(stats,trial.day);
    else {
      stats.rounds++;stats.total+=tries;stats.hits+=3;
      if(tries===3)stats.clean=1;
      stats.best=Math.min(stats.best||Infinity,ms);stats.first=Math.min(stats.first||Infinity,first||1);
      if(stats.last!==day()){stats.days=stats.last===day()-1?stats.days+1:1;stats.last=day()}
    }
    remember();
    metrics([['time',sec(ms)],['attempts',tries],['reaction',sec(first)],['accuracy',Math.round(300/tries)+'%']]);
    if(levelBefore<pathLevel())node('p','✦ '+t('rank'+pathLevel()),box,'kicker');
    if(pathLevel()<5)note(t('nextStep')+' · '+t('task'+pathLevel()));
    btn(t('next'),()=>mode==='daily'?dayPanel():start(mode),true);
    if(mode==='classic')btn(t('share'),()=>{open(t('share'));sharePanel(points);btn(t('back'),()=>start())});
    if(!school())btn(t('school'),()=>start('school'));
    btn(t('profile'),profile);
  }
  btn(t('back'),()=>start());
}
function settlePilot(reason){
  if(!pilot())return;
  record.why=reason;record.elapsed=reason==='T'?60000:Math.min(60000,Math.round(perf()-begin));
  log();inbox.queue(record);mode='classic';lock=0;down=null;refresh();report();
}
// Keep both gameplay and the answer out of view until the player chooses.
function enterPilot(id){
  open(t('testTitle'),t('pilot')+'   /   '+id);
  node('p',t('consent'));note(t('privacy'));note(t('voluntary'));
  let device=Number(id.slice(1))<=10?'T':'C';
  pick('device',{T:'phone',C:'pc'},device,v=>device=v);
  const label=node('label','');const ok=node('input','',label);ok.type='checkbox';label.append(t('adult'));
  const allow=ticket&&saved&&location.origin==='https://svecha-dojo-63.vercel.app';
  const extra=node('div','',box,'extra'),agreement=node('label','',extra),auto=node('input','',agreement);
  auto.type='checkbox';auto.id='auto';auto.checked=false;auto.disabled=!allow;
  agreement.append(t('opt'));node('p',t(allow?'shareNotice':'restricted'),extra,'note');
  const go=btn(t('start'),()=>{
    if(!ok.checked)return;
    if(get(studyKey)){open(t('used'));btn(t('free'),()=>start(),true);return}
    record=startRecord(id,device);log();if(saved&&allow&&auto.checked)inbox.start(ticket,true);start('test');
  },true);go.disabled=true;ok.onchange=()=>go.disabled=!ok.checked;
  btn(t('free'),()=>{history.replaceState(null,'',location.pathname+location.search);start()});
}
function reportUpdate(){
 const el=$('delivery');if(!el)return;
 el.textContent=t(reportState);el.dataset.fail=String(['failedSend','pendingErase'].includes(reportState));
 $('retry').hidden=!['failedSend','pendingErase','waiting'].includes(reportState);
 $('withdraw').hidden=!inbox.enabled();
}
function report(){
  stopCamera();open(t('report'),record.id+'   /   '+t('pilot'));
  metrics([['solo',record.hits+' / 3'],['reaction',record.first<0?'—':sec(record.first)]]);
  node('p','',box).id='delivery';
  btn(t('retry'),()=>inbox.flush()).id='retry';
  btn(t('withdraw'),()=>inbox.withdraw()).id='withdraw';reportUpdate();
  if(!inbox.enabled())note(t('manualNote'));
  const choice={'?':'skip',N:'no',Y:'yes'};
  const update=(key,v)=>{record[key]=v;log();inbox.queue(record,600);$('code').value=encode(record);copy.textContent=t('copy')};
  pick('help',choice,record.help,v=>update('help',v));
  pick('issue',{'?':'skip',G:'none',A:'gesture',B:'response',D:'screen',O:'other'},record.issue,v=>update('issue',v));
  pick('again',choice,record.again,v=>update('again',v));
  const code=node('input','');code.readOnly=true;code.id='code';code.value=encode(record);code.setAttribute('aria-label',t('report'));
  const copy=btn(t('copy'),async()=>{
    try{await navigator.clipboard.writeText(code.value);copy.textContent=t('copied')}
    catch{code.focus();code.select();copy.textContent=t('manual')}
  },true);
  if(!saved)note(t('memory'));
  if(record.back)note(t('recorded'));else if(day()<=record.start+7)note(t('return')+' · '+dateLabel(record.start+7)+' (UTC+5)');
  btn(t('free'),()=>start());btn(t('school'),()=>start('school'));
}
function act(g,source){
  const now=perf();
  if(document.hidden||sheet.open||now<lock||!renderer||down&&source!=='pointer')return;
  const ms=Math.round(now-begin);
  if(pilot()&&ms>=60000){settlePilot('T');return}
  tries++;
  if(pilot()){record.tries=Math.min(999,tries);record.elapsed=ms;log()}
  if(!g){if(!pilot())say(t('wider'));return}
  if(first===null)first=ms;
  if(pilot()&&record.first<0){record.first=ms;log()}
  if(mode==='classic'&&record&&source==='pointer'&&!record.back&&day()===record.start+7){
    record.back=1;log();inbox.queue(record);say(t('recorded'),4600);$('log').textContent=record.id+' ✓';
  }
  if(source==='air'){stats.air=1;remember()}
  const response=course()?training(task(),g):g.out?'ok':'faster';
  const accepted=response==='ok';
  if(course()&&!accepted)g={...g,out:false};
  flame.push(g,now);
  if(!accepted){lock=now+210;if(!pilot()&&now>notice)say(t(response));return}
  hits++;lock=now+850;
  if(course())say(t('ok'),800);
  if(pilot()){record.hits=hits;if(hits===3){flame.update(now+g.delay);settlePilot('F');return}log()}
  refresh();
  if(hits===3){
    paused=ms;
    if(air)stopCamera();
  }
}
function tick(now){
  if(!sheet.open&&!document.hidden){
    if(pilot()){
      const left=Math.max(0,60000-(now-begin));
      $('count').textContent=record.id+'  ·  '+Math.ceil(left/1000)+' '+t('sec');
      if(!left)settlePilot('T');
    }
    if(lock&&now>=lock&&!sheet.open){
      lock=0;
      if(hits===3){finish(paused)}
      else if(flame.out!==null)flame.reset(now);
    }
    if(notice&&now>notice){notice=0;$('status').textContent=''}
    if(now-previous>=(air?(slow?62:38):quiet.matches?33:16)){
      const state=flame.update(now);
      weather(selectedSky(),state,now,quiet.matches,!!air);
      renderer.draw(state,now/1000,state.age,!!air&&slow,quiet.matches||selectedSky()!=='rain');
      if(course())master.draw(now,task(),!!air,quiet.matches);
      previous=now;
    }
  }
  requestAnimationFrame(tick);
}
stage.onpointerdown=e=>{
  if(sheet.open||!renderer||air||!e.isPrimary||e.button!==0||e.target.closest('button,select,header,nav,#guide,#sensei')||perf()<lock)return;
  down={x:e.clientX,y:e.clientY,at:perf(),id:e.pointerId};stage.setPointerCapture(e.pointerId);
};
// Light preview while dragging. Credit only a released gesture, never a hover.
stage.onpointermove=e=>{
  if(!down||down.id!==e.pointerId||pilot()||vs()||air||perf()<lock||flame.out!==null)return;
  const unit=Math.min(stage.clientWidth,stage.clientHeight);
  const dx=(e.clientX-down.x)/unit;
  const distance=Math.hypot((e.clientX-stage.clientWidth/2)/unit,e.clientY/stage.clientHeight-.425);
  if(Math.abs(dx)>.045&&distance<.26)flame.v=Math.sign(dx)*Math.min(6,Math.abs(dx)*24)*(1-distance/.32);
};
stage.onpointerup=e=>{
  if(!down||down.id!==e.pointerId)return;
  const p=down;down=null;const unit=Math.min(stage.clientWidth,stage.clientHeight);
  const center=stage.clientWidth/2;
  const miss=Math.max(0,Math.min(p.x,e.clientX)-center,center-Math.max(p.x,e.clientX))/unit;
  act(sweep((e.clientX-p.x)/unit,(e.clientY-p.y)/unit,perf()-p.at,(p.y+e.clientY)/2/stage.clientHeight,false,miss),'pointer');
};
stage.onpointercancel=()=>down=null;
window.addEventListener('keydown',e=>{
  if(sheet.open||e.repeat||pilot()||vs()||remote()||air||e.target.closest('select,input'))return;
  if(!['ArrowRight','ArrowLeft'].includes(e.key))return;
  e.preventDefault();act(sweep(e.key==='ArrowLeft'?-.28:.28,0,e.shiftKey?700:120,.425),'key');
});
$('foot').onclick=()=>{if(air){air.reset();tracking='hold';refresh()}};
$('foot').onkeydown=e=>{if(e.key==='Enter')$('foot').click()};
$('enlarge').onclick=study;$('sky').onclick=world;$('journey').onclick=path;$('daily').onclick=dayPanel;
$('profile').onclick=profile;$('classic').onclick=()=>start();$('school').onclick=()=>start('school');
$('vs').onclick=duel;$('cam').onclick=enable;$('log').onclick=report;
$('lang').onchange=e=>{lang=e.target.value;t=translator(lang);refresh()};
$('exit').onclick=()=>pilot()?settlePilot(perf()-begin>=60000?'T':'S'):start();
sheet.oncancel=e=>{e.preventDefault();start()};
function inactive(){
  down=null;stopCamera();
  if(pilot())settlePilot(perf()-begin>=60000?'T':'L');
  else if(vs()&&!sheet.open)duel();
  else if(remote()&&!sheet.open)challengePanel(opponent);
  inbox.flush();
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)inactive()});
window.addEventListener('pagehide',inactive);
window.addEventListener('online',()=>inbox.flush());
$('mask').src=mentor;refresh();
try{
  renderer=await rainScene($('scene'),rain);
  requestAnimationFrame(tick);
  if(inbox.enabled()&&record&&record.id===inbox.ref())inbox.queue(record);
  inbox.flush();
  if(validId(wanted)&&!record){
    enterPilot(wanted);
  }else{
    start();
  }
  if(friend)challengePanel(friend);
  if(validId(wanted)&&record){
    if(record&&record.id!==wanted){open(t('used'));btn(t('free'),()=>start(),true)}
    else if(day()===record.start+7&&!record.back)say(t('done'),1800);
    else report();
  }
}catch{open('SVECHA · 6.3');btn('↻',()=>location.reload(),true)}

