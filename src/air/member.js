import {freshMs} from "./flow.js";
const copy={
  signIn:["Войти","Kirish","Sign in"],account:["Вход и регистрация","Kirish / ro‘yxatdan o‘tish","Sign in / Register"],profile:["Профиль","Profil","Profile"],
  dismiss:["Закрыть","Yopish","Close"],
  entry:["Вход или регистрация","Kirish yoki ro‘yxatdan o‘tish","Sign in or register"],
  notice:["Neon Auth пришлёт код на почту. При первом подтверждении будет создан профиль. Время практики хранится только в этом браузере.","Neon Auth elektron pochtangizga kod yuboradi. Birinchi tasdiqdan so‘ng profil yaratiladi. Mashq vaqti faqat shu brauzerda saqlanadi.","Neon Auth will email you a code. Confirming for the first time creates a profile. Practice time stays in this browser."],
  "email-label":["Электронная почта","Elektron pochta","Email"],
  "code-label":["Код из письма","Xatdagi kod","Code from email"],
  send:["Получить код","Kod olish","Send code"],check:["Подтвердить","Tasdiqlash","Confirm"],
  sent:["Введи шесть цифр из письма. Никому не сообщай код.","Xatdagi olti raqamni kiriting. Kodni hech kimga bermang.","Enter the six digits from the email. Keep your code private."],
  change:["Другой адрес или новый код","Boshqa manzil yoki yangi kod","Change email or get another code"],
  logout:["Выйти","Chiqish","Sign out"],erase:["Стереть время на устройстве","Qurilmadagi vaqtni o‘chirish","Clear time on this device"],
  local:["Учитывается время, когда камера видит кисть и плечи. После остановки таймер сохраняется в этом браузере. Запись видео не ведётся.","Kamera qo‘l va yelkalarni ko‘rgan vaqt hisoblanadi. Mashq to‘xtaganda natija shu brauzerda saqlanadi. Video yozilmaydi.","Time counts while the wrist and shoulders are tracked. When you stop, the total is saved in this browser. Video is never recorded."],
  elapsed:["Время в кадре","Kadrdagi vaqt","Time in view"],
  expired:["Код не подошёл или истёк. Проверь письмо.","Kod noto‘g‘ri yoki eskirgan. Xatni tekshiring.","Invalid or expired code. Check the email."],
  limited:["Слишком много попыток. Подожди минуту.","Urinishlar ko‘p. Bir daqiqa kuting.","Too many attempts. Wait a minute."],
  unavailable:["Вход временно недоступен. Можно продолжить тренировку.","Kirish hozircha mavjud emas. Mashqni davom ettirishingiz mumkin.","Sign-in is unavailable. You can keep practising."],
  noStore:["Браузер не разрешил сохранить время.","Brauzer vaqtni saqlashga ruxsat bermadi.","The browser blocked local storage."],
  waiting:["Подожди…","Kuting…","Please wait…"],
  cleared:["Время удалено. Аккаунт сохранён.","Vaqt o‘chirildi. Profil saqlandi.","Time cleared. Your account is unchanged."],
  retryLogout:["Завершение сеанса не подтверждено. Повтори выход.","Chiqish tasdiqlanmadi. Qayta urinib ko‘ring.","Could not confirm sign-out. Try again."],
  confirmErase:["Стереть время практики в этом браузере?","Mashq vaqti shu brauzerdan o‘chirilsinmi?","Clear practice time in this browser?"]
};
export function accountPanel(lang,before,after){
  const $=id=>document.getElementById(id);
  const t=k=>copy[k][lang];
  const dialog=$("login"),form=$("access"),mail=$("identity"),code=$("code");
  for(const id in copy)if($(id)&&id!=="dismiss")$(id).textContent=t(id);
  $("dismiss").setAttribute("aria-label",t("dismiss"));
  let profile=null,previous=null,elapsed=0,failed=false,version=0;
  const msg=k=>$("auth-msg").textContent=k?t(k):"";
  const storageKey=()=>"svecha.practice.v1."+profile;
  function total(){
    try{
      const value=Number(localStorage.getItem(storageKey()));
      return Number.isSafeInteger(value)&&value>=0?value:0;
    }catch{failed=true;return 0;}
  }
  function label(){
    $("account").textContent=t(profile?"profile":$("welcome").hidden?"signIn":"account");
  }
  function render(step){
    const signed=step==="profile",pending=step==="code";
    label();
    $("auth-title").textContent=t(signed?"profile":"entry");
    $("auth-note").textContent=t(signed?"local":pending?"sent":"notice");
    $("details").hidden=!signed;
    form.hidden=signed;
    mail.readOnly=pending;
    $("code-label").hidden=code.hidden=code.disabled=$("change").hidden=!pending;
    code.value="";
    $("confirm").textContent=t(pending?"check":"send");
    if(signed){
      const seconds=Math.floor(total()/1000);
      $("elapsed").textContent=t("elapsed")+" · "+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
    }else $("elapsed").textContent="";
    msg(failed&&signed?"noStore":null);
  }
  function clear(){profile=previous=null;elapsed=0;mail.value=code.value="";render("email");}
  async function send(action,payload={}){
    const id=++version;
    msg("waiting");
    for(const el of dialog.querySelectorAll("button:not(#dismiss)"))el.disabled=true;
    try{
      const response=await fetch("/api/account",{method:"POST",credentials:"same-origin",cache:"no-store",
        redirect:"error",headers:{"Content-Type":"application/json","X-Svecha":"1"},
        body:JSON.stringify({action,...payload}),signal:AbortSignal.timeout(18000)});
      const data=await response.json();
      if(id!==version)return;
      if(!response.ok||!data.ok){
        if(action==="session")clear();
        msg(action==="logout"?"retryLogout":response.status===429?"limited":response.status===401?"expired":"unavailable");
        return;
      }
      if(action==="request"){render("code");code.focus();return;}
      clear();
      if(typeof data.profile==="string"&&/^[a-f\d]{32}$/.test(data.profile)){
        profile=data.profile;render("profile");
      }else if(action==="logout")dialog.close();
      else if(action==="session")mail.focus();
    }catch{
      if(id!==version)return;
      if(action==="session")clear();
      msg(action==="logout"?"retryLogout":"unavailable");
    }finally{
      if(id===version)for(const el of dialog.querySelectorAll("button"))el.disabled=false;
    }
  }
  label();
  $("account").hidden=false;
  $("account").onclick=()=>{
    before();
    clear();dialog.showModal();send("session");
  };
  $("dismiss").onclick=()=>dialog.close();
  dialog.onclose=()=>{
    version++;
    mail.value=code.value="";
    if(!profile)render("email");
    after();
  };
  form.onsubmit=e=>{
    e.preventDefault();
    if($("confirm").disabled)return;
    const email=mail.value.trim().toLowerCase();
    if(code.disabled)send("request",{email});
    else send("verify",{email,otp:code.value});
  };
  $("change").onclick=()=>{render("email");mail.focus();};
  $("logout").onclick=()=>send("logout");
  $("erase").onclick=()=>{
    if(!profile||!window.confirm(t("confirmErase")))return;
    try{localStorage.removeItem(storageKey());render("profile");msg("cleared");}
    catch{msg("noStore");}
  };
  window.addEventListener("pagehide",()=>{version++;if(dialog.open)dialog.close();clear();});
  return {
    label,
    observe(now,seen){
      if(!profile)return;
      if(seen && previous!==null && now>previous && now-previous<=freshMs)elapsed+=now-previous;
      previous=seen?now:null;
    },
    finish(){
      if(profile&&elapsed>0){
        try{localStorage.setItem(storageKey(),String(total()+Math.floor(elapsed)));}
        catch{failed=true;}
      }
      previous=null;elapsed=0;
    }
  };
}
