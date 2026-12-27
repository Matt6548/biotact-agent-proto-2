import {cohort} from "./cohort.mjs";
const by=id=>document.getElementById(id);
const state=new Map();
const number=i=>"P"+String(i).padStart(2,"0");
let slot=1;
for(let i=1;i<=20;i++){
  const b=document.createElement("button");
  b.type="button";b.id=number(i);b.textContent=b.id;
  b.onclick=()=>{slot=i;by("note").textContent="";display();};
  by("grid").append(b);
}
function display(){
  const rows=Array.from(state.values()),r=cohort(rows);
  const print=(k,v)=>by(k).textContent=v;
  print("enrolled",r.enrolled+" / 20");
  print("response",r.enrolled?r.firstResponse60+" / 20":"—");
  print("status",r.thresholdReached===null?"Набор открыт":r.thresholdReached?"Цель достигнута":"Цель не достигнута");
  print("complete",r.enrolled?r.firstRoundComplete+" / 20":"—");
  print("retention",r.d7Observed?r.d7Returned+" / "+r.d7Observed:"—");
  print("unknown","Не измерено у "+r.d7Unknown);
  print("summary","С подсказкой — "+r.assisted+" · Клавиши или смешанный ввод — "+r.control+" · Нет ввода — "+r.noInput+" · Без отчёта — "+r.missing+" · Повтор с касанием или мышью — "+r.repeatWithInput);
  for(const device of ["phone","pc"]){
    const group=cohort(rows.filter(x=>x.device===device));
    print(device,group.enrolled?group.firstResponse60+" / "+group.enrolled:"—");
  }
  for(let i=1;i<=20;i++){
    const el=by(number(i)),entry=state.get(i);
    el.setAttribute("aria-pressed",String(i===slot));
    el.textContent=number(i)+(entry?entry.kind==="missing"?" ○":entry.kind==="help"?" +":" ✓":"");
  }
  const e=state.get(slot);
  print("current",number(slot)+(e?" · есть запись":" · свободно"));
  by("device").value=e?.device||(slot<=10?"phone":"pc");
  by("kind").value=e?.kind||"solo";
  by("remove").disabled=!e;
  by("save").textContent=e?"Заменить запись":"Учесть участника";
  by("file").value="";
  by("file").disabled=e?.kind==="missing";
  by("file").required=!by("file").disabled;
}
by("kind").onchange=()=>{
  by("file").disabled=by("kind").value==="missing";
  by("file").required=!by("file").disabled;
  by("file").value="";
};
by("entry").onsubmit=async evt=>{
  evt.preventDefault();
  const kind=by("kind").value,device=by("device").value,file=by("file").files[0];
  const id=slot;
  if(state.has(id)&&!confirm("Заменить запись "+number(id)+"?"))return;
  if(by("save").disabled)return;
  by("entry").inert=by("grid").inert=true;
  by("note").textContent="Проверяю…";
  try{
    by("save").disabled=true;
    if(kind!=="missing"&&(!file||file.size>65536))throw Error();
    const raw=kind==="missing"?null:await file.text();
    if(id!==slot)throw Error();
    const next=new Map(state);
    next.set(id,{slot:id,kind,device,raw});
    cohort([...next.values()]);
    state.set(id,next.get(id));
    by("note").textContent=number(id)+" учтён. Данные хранятся до закрытия окна.";
    slot=Array.from({length:20},(_,i)=>i+1).find(i=>!state.has(i))||id;
    display();
  }catch{
    by("note").textContent="Запись отклонена. Проверь формат, даты и повторы первой попытки. Прежние данные сохранены.";
    by("file").value="";
  }finally{by("save").disabled=false;by("entry").inert=by("grid").inert=false;}
};
by("remove").onclick=()=>{
  if(confirm("Освободить "+number(slot)+" в этом отчёте?")){
    state.delete(slot);by("note").textContent="";display();
  }
};
by("print").onclick=()=>window.print();
window.addEventListener("beforeunload",e=>{if(state.size){e.preventDefault();e.returnValue=true;}});
display();
