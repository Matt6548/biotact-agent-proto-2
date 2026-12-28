import {freshMs} from "./flow.js";
import {family,slots} from "./family.js";
const copy={
  "adult-label":["Мне есть 18 лет. Я согласен передать адрес в Neon Auth для входа.","Men 18 yoshga to‘lganman. Kirish uchun email manzilimni Neon Auth xizmatiga yuborishga roziman.","I am 18 or older and agree to send my email to Neon Auth for sign-in."],
  "remove-account":["Удалить аккаунт","Hisobni o‘chirish","Delete account"],
  removeTitle:["Удаление аккаунта","Hisobni o‘chirish","Delete account"],
  removeAsk:["Получить новый код для удаления аккаунта? Подтверждение удалит профиль на сервере и завершит все сеансы. Восстановить профиль нельзя.","Hisobni o‘chirish uchun yangi kod olasizmi? Tasdiqlasangiz, serverdagi profil o‘chadi va barcha seanslar tugaydi. Buni bekor qilib bo‘lmaydi.","Send a fresh code to delete your account? Confirmation permanently removes your server profile and ends all sessions."],
  removeNote:["Введи новый код из письма в течение 5 минут. Аккаунт и время в этом браузере будут удалены. Время на других устройствах нужно стереть отдельно.","Yangi kodni 5 daqiqa ichida kiriting. Hisob va ushbu brauzerdagi vaqt o‘chadi. Boshqa qurilmalardagi vaqtni alohida tozalang.","Enter the new code within 5 minutes. Your account and time in this browser will be deleted. Clear time on other devices separately."],
  cancel:["Отмена","Bekor qilish","Cancel"],
  removed:["Аккаунт удалён. Можно играть без входа.","Hisob o‘chirildi. Hisobsiz o‘ynash mumkin.","Account deleted. You can play as a guest."],
  localFailed:["Аккаунт удалён. Очисти данные сайта в настройках браузера.","Hisob o‘chirildi. Brauzer sozlamalarida sayt ma’lumotlarini tozalang.","Account deleted. Clear site data in browser settings."],
  retryRemove:["Удаление не подтверждено. Открой профиль заново.","O‘chirish tasdiqlanmadi. Profilni qayta oching.","Deletion not confirmed. Reopen your profile."],
  "family-title":["Профили на устройстве","Qurilmadagi profillar","Profiles on this device"],
  "device-warning":["Выбери знак, чтобы сохранять время и число занятий с камерой. Их увидят и другие пользователи браузера. Детям — вместе со взрослым.","Kamera bilan mashq vaqti va sonini saqlash uchun belgini tanlang. Brauzerdagi boshqalar ham buni ko‘ra oladi. Bolalar kattalar bilan o‘ynasin.","Choose a symbol to save tracked time and camera sessions. Anyone using this browser can see these totals. Children should play with an adult."],
  "to-guest":["Продолжить как гость","Mehmon sifatida davom etish","Continue as a guest"],
  removeSlot:["Удалить этот профиль","Profilni o‘chirish","Delete this profile"],
  eraseSlot:["Удалить профиль, время и число занятий из этого браузера?","Profil va mashqlar natijalarini shu brauzerdan o‘chirasizmi?","Delete this profile and its totals from this browser?"],
  saved:["Занятий","Mashqlar","Sessions"],
  sun:["Солнце","Quyosh","Sun"],moon:["Луна","Oy","Moon"],star:["Звезда","Yulduz","Star"],
  choose:["Выбрать","Tanlash","Select"],create:["Создать","Yaratish","Create"],
  guest:["Моя практика","Mashg‘ulotim","My practice"],
  resetTime:["Сбросить время","Vaqtni tiklash","Reset time"],
  guestNote:["Таймер идёт, когда камера видит оба плеча и хотя бы одну кисть. Обновишь страницу — отсчёт начнётся заново. Видео не записывается.","Kamera ikkala yelka va kamida bitta qo‘lni ko‘rganda vaqt hisoblanadi. Sahifa yangilansa, vaqt noldan boshlanadi. Video yozilmaydi.","Time counts when both shoulders and at least one wrist are visible. Reloading resets the timer. No video is recorded."],
  signIn:["Войти","Kirish","Sign in"],account:["Вход и регистрация","Kirish / ro‘yxatdan o‘tish","Sign in / Register"],profile:["Профиль","Profil","Profile"],
  dismiss:["Закрыть","Yopish","Close"],
  entry:["Вход или регистрация","Kirish yoki ro‘yxatdan o‘tish","Sign in or register"],
  notice:["Тестовый вход для взрослых. Neon Auth пришлёт код на почту. При первом подтверждении будет создан профиль. Время практики хранится только в этом браузере.","Sinovga kirish faqat kattalar uchun. Neon Auth elektron pochtangizga kod yuboradi. Birinchi tasdiqdan so‘ng profil yaratiladi. Mashq vaqti faqat shu brauzerda saqlanadi.","Adult preview only. Neon Auth will email you a code. Confirming for the first time creates a profile. Practice time stays in this browser."],
  "email-label":["Электронная почта","Elektron pochta","Email"],
  "code-label":["Код из письма","Xatdagi kod","Code from email"],
  send:["Получить код","Kod olish","Send code"],check:["Подтвердить","Tasdiqlash","Confirm"],
  sent:["Введи шесть цифр из письма в течение 5 минут. Никому не сообщай код.","Xatdagi olti raqamni 5 daqiqa ichida kiriting. Kodni hech kimga bermang.","Enter the six digits from the email within 5 minutes. Keep your code private."],
  change:["Другой адрес или новый код","Boshqa manzil yoki yangi kod","Change email or get another code"],
  logout:["Выйти","Chiqish","Sign out"],erase:["Стереть время на устройстве","Qurilmadagi vaqtni o‘chirish","Clear time on this device"],
  local:["Учитывается время, когда камера видит кисть и плечи. После остановки таймер сохраняется в этом браузере. Запись видео не ведётся.","Kamera qo‘l va yelkalarni ko‘rgan vaqt hisoblanadi. Mashq to‘xtaganda natija shu brauzerda saqlanadi. Video yozilmaydi.","Time counts while the wrist and shoulders are tracked. When you stop, the total is saved in this browser. Video is never recorded."],
  elapsed:["Время в кадре","Kadrdagi vaqt","Time in view"],
  expired:["Код не подошёл или истёк. Проверь письмо.","Kod noto‘g‘ri yoki eskirgan. Xatni tekshiring.","Invalid or expired code. Check the email."],
  limited:["Слишком много попыток. Попробуй позже.","Urinishlar ko‘p. Keyinroq urinib ko‘ring.","Too many attempts. Try again later."],
  unavailable:["Вход временно недоступен. Можно продолжить тренировку.","Kirish hozircha mavjud emas. Mashqni davom ettirishingiz mumkin.","Sign-in is unavailable. You can keep practising."],
  noStore:["Браузер не разрешил сохранить время.","Brauzer vaqtni saqlashga ruxsat bermadi.","The browser blocked local storage."],
  waiting:["Подожди…","Kuting…","Please wait…"],
  cleared:["Время удалено. Аккаунт сохранён.","Vaqt o‘chirildi. Profil saqlandi.","Time cleared. Your account is unchanged."],
  retryLogout:["Выход на сервере не подтверждён. Открой профиль заново.","Chiqish tasdiqlanmadi. Profilni qayta oching.","Server sign-out not confirmed. Reopen your profile."],
  confirmErase:["Стереть время практики в этом браузере?","Mashq vaqti shu brauzerdan o‘chirilsinmi?","Clear practice time in this browser?"]
};
export function accountPanel(lang,before,after){
  const $=id=>document.getElementById(id);
  const t=k=>copy[k][lang];
  const dialog=$("login"),form=$("access"),mail=$("identity"),code=$("code");
  for(const id in copy)if($(id)&&id!=="dismiss")$(id).textContent=t(id);
  $("dismiss").setAttribute("aria-label",t("dismiss"));
  const guest=import.meta.env.OPEN_PRACTICE;
  const adult=$("adult");
  let tabTime=0,slot=null,removal=false;
  const channel=!guest&&typeof BroadcastChannel==="function"?new BroadcastChannel("svecha-session"):null;
  if(channel)channel.onmessage=()=>{
    version++;
    clear();
    if(dialog.open)dialog.close();
  };
  const device=()=>family(window.localStorage);
  if(guest){
    $("family").hidden=false;
    for(const [i,name] of slots.entries()){
      const b=document.createElement("button");
      b.type="button";
      b.id="slot-"+name;
      b.textContent=["☀ ","☾ ","✦ "][i]+t(name);
      b.onclick=()=>{
        try{
          device().create(name);
          slot=name;failed=false;
          render("profile");
        }catch{msg("noStore");}
      };
      $("device-choices").append(b);
    }
    $("to-guest").onclick=()=>{slot=null;failed=false;render("profile");};
    window.addEventListener("storage",event=>{
      if(slot && (event.key===null||event.key==="svecha.device.v1."+slot)&&event.newValue===null){
        slot=null;previous=null;elapsed=0;
        if(dialog.open)render("profile");
      }
    });
  }
  let profile=guest?"guest":null,previous=null,elapsed=0,failed=false,version=0;
  const msg=k=>$("auth-msg").textContent=k?t(k):"";
  const storageKey=()=>"svecha.practice.v1."+profile;
  function total(){
    if(guest)return tabTime;
    try{
      const value=Number(localStorage.getItem(storageKey()));
      return Number.isSafeInteger(value)&&value>=0?value:0;
    }catch{failed=true;return 0;}
  }
  function label(){
    $("account").textContent=guest?t("guest"):t(profile?"profile":$("welcome").hidden?"signIn":"account");
  }
  function render(step){
    removal=step==="remove";
    const signed=step==="profile",pending=step==="code"||removal;
    const entering=!guest&&!signed&&!pending;
    $("consent").hidden=!entering;
    adult.disabled=!entering;
    adult.required=entering;
    if(!entering)adult.checked=false;
    $("remove-account").hidden=guest||!signed;
    form.toggleAttribute("data-removal",removal);
    $("email-label").hidden=mail.hidden=mail.disabled=removal;
    $("change").textContent=t(removal?"cancel":"change");
    label();
    $("auth-title").textContent=guest?t("guest"):t(signed?"profile":"entry");
    $("auth-note").textContent=guest?t("guestNote"):t(signed?"local":pending?"sent":"notice");
    $("details").hidden=!signed;
    form.hidden=signed;
    mail.readOnly=pending;
    $("code-label").hidden=code.hidden=code.disabled=$("change").hidden=!pending;
    code.value="";
    $("confirm").textContent=t(pending?"check":"send");
    if(removal){
      $("auth-title").textContent=t("removeTitle");
      $("auth-note").textContent=t("removeNote");
      $("confirm").textContent=t("remove-account");
    }
    if(signed){
      const seconds=Math.floor(total()/1000);
      $("elapsed").textContent=t("elapsed")+" · "+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
    }else $("elapsed").textContent="";
    if(guest){
      $("to-guest").hidden=!slot;
      $("erase").textContent=t(slot?"removeSlot":"resetTime");
      try{
        const store=device();
        for(const name of slots){
          const b=$("slot-"+name);
          b.setAttribute("aria-pressed",String(name===slot));
          b.setAttribute("aria-label",t(store.read(name)?"choose":"create")+" · "+t(name));
        }
        if(slot){
          const row=store.read(slot);
          if(!row)throw Error();
          const seconds=Math.floor(row.ms/1000);
          $("auth-note").textContent=t("local");
          $("elapsed").textContent=t(slot)+" · "+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0")+" · "+t("saved")+" "+row.sessions;
        }
      }catch{failed=true;}
    }
    msg(failed&&signed?"noStore":null);
  }
  function clear(){failed=false;adult.checked=false;profile=previous=null;elapsed=0;mail.value=code.value="";render("email");}
  async function send(action,payload={}){
    if(guest)return;
    const id=++version;
    msg("waiting");
    dialog.setAttribute("aria-busy","true");
    for(const el of dialog.querySelectorAll("button:not(#dismiss)"))el.disabled=true;
    try{
      const response=await fetch("/api/account",{method:"POST",credentials:"same-origin",cache:"no-store",
        redirect:"error",headers:{"Content-Type":"application/json","X-Svecha":"1"},
        body:JSON.stringify({action,...payload}),signal:AbortSignal.timeout(45000)});
      const data=await response.json();
      if(id!==version)return;
      if(!response.ok||!data.ok){
        if(action==="logout"){clear();channel?.postMessage("end");msg("retryLogout");return;}
        if(action==="remove"&&response.status!==401&&response.status!==429){clear();msg("retryRemove");return;}
        if(action==="verify"||action==="remove"){code.value="";code.focus();}
        if(action==="session")clear();
        msg(action==="logout"?"retryLogout":response.status===429?"limited":response.status===401?"expired":"unavailable");
        return;
      }
      if(action==="request"||action==="requestRemoval"){
        render(action==="request"?"code":"remove");code.focus();return;
      }
      if(action==="remove"){
        if(data.removed!==true){clear();msg("retryRemove");return;}
        let result="removed";
        try{localStorage.removeItem(storageKey());}catch{result="localFailed";}
        clear();channel?.postMessage("end");msg(result);return;
      }
      if(action==="logout"||action==="verify")channel?.postMessage("end");
      clear();
      if(typeof data.profile==="string"&&/^[a-f\d]{32}$/.test(data.profile)){
        profile=data.profile;render("profile");
      }else if(action==="logout")dialog.close();
      else if(action==="session")mail.focus();
    }catch{
      if(id!==version)return;
      if(["session","logout","remove"].includes(action))clear();
      if(action==="logout")channel?.postMessage("end");
      msg(action==="logout"?"retryLogout":action==="remove"?"retryRemove":"unavailable");
    }finally{
      if(id===version){dialog.removeAttribute("aria-busy");for(const el of dialog.querySelectorAll("button"))el.disabled=false;}
    }
  }
  label();
  $("account").hidden=false;
  $("account").onclick=()=>{
    before();
    if(guest){
      render("profile");
      $("logout").hidden=true;

      dialog.showModal();
      return;
    }
    clear();dialog.showModal();send("session");
  };
  dialog.oncancel=e=>{if(dialog.getAttribute("aria-busy")==="true"&&removal)e.preventDefault();};
  $("dismiss").onclick=()=>{if(!removal||!dialog.hasAttribute("aria-busy"))dialog.close();};
  dialog.onclose=()=>{
    dialog.removeAttribute("aria-busy");
    version++;
    mail.value=code.value="";adult.checked=false;
    if(!profile)render("email");
    else if(removal)render("profile");
    after();
  };
  form.onsubmit=e=>{
    e.preventDefault();
    if(guest)return;
    if($("confirm").disabled)return;
    if(removal){send("remove",{otp:code.value});return;}
    const email=mail.value.trim().toLowerCase();
    if(code.disabled)send("request",{email,adult:adult.checked});
    else send("verify",{email,otp:code.value});
  };
  $("change").onclick=()=>{
    if(removal){render("profile");$("logout").focus();return;}
    render("email");mail.focus();
  };
  $("remove-account").onclick=()=>{
    if(!guest&&profile&&window.confirm(t("removeAsk")))send("requestRemoval");
  };
  $("logout").onclick=()=>send("logout");
  $("erase").onclick=()=>{
    if(!profile||!window.confirm(t(slot?"eraseSlot":"confirmErase")))return;
    if(guest&&slot){
      try{
        if(!device().erase(slot))throw Error();
        slot=null;failed=false;render("profile");
      }catch{msg("noStore");}
      return;
    }
    if(guest){tabTime=0;render("profile");return;}
    try{localStorage.removeItem(storageKey());render("profile");msg("cleared");}
    catch{msg("noStore");}
  };
  window.addEventListener("pagehide",()=>{version++;if(dialog.open)dialog.close();if(!guest)clear();});
  return {
    label,
    observe(now,seen){
      if(!profile)return;
      if(seen && previous!==null && now>previous && now-previous<=freshMs)elapsed+=now-previous;
      previous=seen?now:null;
    },
    finish(){
      if(profile&&elapsed>0){
        if(guest&&slot){
          try{if(elapsed>=1&&!device().save(slot,elapsed))failed=true;}catch{failed=true;}
        }else if(guest)tabTime+=Math.floor(elapsed);
        else try{localStorage.setItem(storageKey(),String(total()+Math.floor(elapsed)));}
        catch{failed=true;}
      }
      previous=null;elapsed=0;
    }
  };
}
