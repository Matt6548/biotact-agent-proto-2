const $=id=>document.getElementById(id),day=()=>Math.floor((Date.now()+18000000)/86400000);
const yes=v=>({Y:'Да',N:'Нет'})[v]||'—';
const independent=r=>r.helped==='N'&&r.response_ms>=0&&r.response_ms<=60000;
let loading=false;
function draw(rows){
 const count=f=>rows.filter(f).length,mature=r=>day()>r.start_day+7;
 $('n').textContent=rows.length;
 $('first').textContent=count(independent)+' / 20';
 $('full').textContent=count(r=>independent(r)&&r.flames===3)+' / 20';
 $('week').textContent=count(mature)?count(r=>r.day7&&mature(r))+' / '+count(mature):'—';
 $('breakdown').textContent='Телефон '+count(r=>r.device==='T'&&independent(r))+' из '+count(r=>r.device==='T')+' · Компьютер '+count(r=>r.device==='C'&&independent(r))+' из '+count(r=>r.device==='C')+' · Помощь не указана у '+count(r=>r.helped==='?')+' · Хотят ещё раз '+count(r=>r.again==='Y')+' из '+count(r=>r.again!=='?');
 $('list').replaceChildren();
 $('blank').textContent=rows.length?'':'Пока нет переданных результатов';
 for(const r of rows){
   const el=document.createElement('tr');
   for(const item of [r.slot,r.device==='T'?'Телефон':'Компьютер',r.response_ms<0?'—':r.response_ms/1000+' с',r.flames+'/3',r.attempts,yes(r.helped),({G:'Нет',A:'Жест',B:'Отклик',D:'Экран',O:'Другое'})[r.friction]||'—',yes(r.again),r.day7?'Есть':mature(r)?'Нет данных':'Ожидается',new Date(r.expires).toLocaleString('ru-RU',{timeZone:'Asia/Tashkent',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})]){
      const cell=document.createElement('td');cell.textContent=item;el.append(cell);
   }
   $('list').append(el);
 }
}
async function refresh(){
 if(loading||document.hidden)return;
 loading=true;
 try{
  const response=await fetch('/api/results',{cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error();
  const {rows}=await response.json();draw(rows);
  $('updated').setAttribute('role','status');$('updated').textContent='Обновлено в '+new Date().toLocaleTimeString('ru-RU',{timeZone:'Asia/Tashkent'});
 }catch{
   $('updated').setAttribute('role','alert');$('updated').textContent='Нет связи или истёк вход. Обнови страницу.';
   $('list').replaceChildren();for(const k of ['n','first','full','week','breakdown','blank'])$(k).textContent='—';
 }finally{loading=false}
}
$('refresh').onclick=refresh;$('print').onclick=()=>window.print();
document.addEventListener('visibilitychange',refresh);
setInterval(refresh,60000);refresh();
