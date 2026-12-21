import { originalLanguage } from "../original-language.js";
const lang=originalLanguage();
const column={ru:0,uz:1,en:2}[lang];
const words={
  film:["После дождя · 9 с","Yomg‘irdan so‘ng · 9 s","After the rain · 9 s"],
  return:["К свече →","Shamga →","To the candle →"],
  full:["Смотреть со звуком","Ovoz bilan ko‘rish","Play with sound"],
  half:["Удар · ½×","Zarba · ½×","Strike · ½×"],
  synopsis:["Короткий фильм. Мастер переносит вес, останавливает кулак перед огоньком и возвращается в стойку. Тренируйся только с виртуальной свечой.","Qisqa film. Usta vaznini oldinga o‘tkazib, mushtini alanga oldida to‘xtatadi va holatiga qaytadi. Faqat virtual sham bilan mashq qiling.","Short film. The master shifts his weight, stops short of the flame and returns to guard. Practise only with the virtual candle."],
  unavailable:["Не удалось открыть видео. Тренировка доступна.","Video ochilmadi. Mashqni boshlashingiz mumkin.","Video unavailable. You can still practise."],
  rain:["Дождь","Yomg‘ir","Rain"],
  noRain:["Сцена недоступна","Sahna ochilmadi","Scene unavailable"],
  analysis:["Разбор взмаха","Harakat tahlili","Sweep details"],
  duration:["Время до пика","Cho‘qqigacha vaqt","Time to peak"],
  travel:["Путь до пика, усл. ед.","Cho‘qqigacha yo‘l, shartli birlik","Path to peak, units"],
  speed:["Средняя скорость, ед/с","O‘rtacha tezlik, birlik/s","Mean speed, units/s"],
  delay:["Задержка в игре","O‘yindagi kechikish","Simulated delay"],
  screen:["Движение по экрану","Ekrandagi harakat","Screen gesture"],
  pending:["Сделай взмах или включи демо.","Qo‘lingizni silkiting yoki namoyishni yoqing.","Try a sweep or play a demo."],
  ms:["мс","ms","ms"],
  scaleInfo:["Показан участок движения до пика потока. Масштаб пути зависит от ширины плеч или игровой области. Задержка — время пути потока до фитиля в модели.","Oqim cho‘qqisigacha bo‘lgan harakat ko‘rsatiladi. Yo‘l yelka yoki ekran maydoni kengligiga bog‘liq. Kechikish — oqimning pilikkacha yetish vaqti.","The segment runs up to peak flow. Distance is scaled to shoulder span or the play area. Delay is the simulated travel time to the wick."],
  poise:["Мера · 11 с","Me’yor · 11 s","Poise · 11 s"],
  ink:["Один день · 24 с","Bir kun · 24 s","One day · 24 s"],
  legend:["Притча 3D · 15 с","3D rivoyat · 15 s","3D story · 15 s"],
  focus:["Только огонь","Faqat alanga","Just the flame"],
  back:["Вернуться","Orqaga","Back"],
  swipe:["Проведи пальцем или мышью поперёк пламени.","Barmoq yoki sichqoncha bilan alanga ustidan suring.","Swipe or drag across the flame."],
  gap:["Кадр пропущен. Повтори чуть плавнее.","Kadr o‘tkazib yuborildi. Biroz tekisroq takrorlang.","A frame was missed. Try a smoother sweep."],
  brand:["Свеча","Sham","Candle"],
  page:["Воздух","Havo","Air"],
  practice:["К тренировке","Mashqqa qaytish","Back to practice"],
  kicker:["Игра без зачёта","Hisobsiz o‘yin","Free play · unscored"],
  title:["Погаси свечу взмахом руки","Qo‘l harakati bilan shamni o‘chiring","Put out the flame with a wave"],
  instruction:["С камерой держи плечи и кисть в кадре. Проведи рукой перед грудью.","Kameraga ikkala yelka va qo‘lingizni ko‘rsating. Qo‘lingizni ko‘krak oldida yon tomonga yoki oldinga harakatlantiring.","Show both shoulders and one hand. Sweep your hand across your chest or reach gently forward."],
  enable:["Включить камеру","Kamerani yoqish","Enable camera"],
  disable:["Выключить камеру","Kamerani o‘chirish","Stop camera"],
  privacy:["Видео остаётся на устройстве","Video qurilmada qoladi","Video stays on this device"],
  distance:["Виртуальная дистанция","Virtual masofa","Virtual distance"],
  near:["Близко","Yaqin","Near"],
  middle:["Средняя","O‘rta","Medium"],
  far:["Далеко","Uzoq","Far"],
  compare:["Сравни взмахи без камеры","Kamerasiz sinab ko‘ring","Compare waves without a camera"],
  slow:["Плавный","Sekin","Gentle"],
  fast:["Быстрый","Tez","Quick"],
  note:["Поток условный. Камера не измеряет силу удара. Используй только виртуальную свечу.","Havo oqimi o‘yin uchun hisoblanadi. Kamera zarba kuchini o‘lchamaydi. Faqat virtual shamdan foydalaning.","Airflow is simulated. The camera does not measure impact force. Use only a virtual candle."],
  relight:["Зажечь снова","Qayta yoqish","Relight"],
  meter:["Поток у фитиля","Pilikdagi oqim","Flow at the wick"],
  peak:["Пик","Eng yuqori","Peak"],
  still:["Пламя спокойно","Alanga tinch","Steady flame"],
  sway:["Пламя отклонилось","Alanga egildi","Flame bending"],
  out:["Свеча погасла","Sham o‘chdi","Flame out"],
  idle:["Без камеры","Kamerasiz","Camera off"],
  demo:["Демо","Namoyish","Demo"],
  live:["Камера","Kamera","Camera"],
  signal:["Кисть видна","Qo‘l ko‘rindi","Wrist in view"],
  left:["Левая кисть","Chap qo‘l","Left wrist"],
  right:["Правая кисть","O‘ng qo‘l","Right wrist"],
  latency:["Задержка Pose · p95","Pose kechikishi · p95","Pose delay · p95"],
  window:["За последнюю секунду показаны кадры с видимой кистью и надёжной опорой по плечам среди всех ответов Pose. Две руки в кадре считаются один раз. В 95% ответов задержка от захвата кадра в браузере до ответа модели не превышала значения p95.","Oxirgi soniyadagi Pose javoblaridan qo‘l va yelkalar aniq ko‘ringan kadrlar hisoblanadi. Ikkala qo‘l ko‘ringan kadr bir marta sanaladi. Kadr brauzerda olinganidan model javobigacha kechikish 95% hollarda p95 qiymatidan oshmagan.","Frames with a usable wrist and shoulder reference out of all Pose replies in the last second. Both wrists together count once. In 95% of timed replies the delay from browser capture to model response was at most the p95 value."],
  cooling:["Огонь скоро вернётся. Приготовься к следующему взмаху.","Sham tez orada yana yonadi. Keyingi harakatga tayyorlaning.","The flame will return shortly. Get ready for your next sweep."],
  weak:["Кисть часто пропадает. Повернись к камере и держи руки перед собой.","Qo‘l tez-tez yo‘qolyapti. Kameraga yuzlanib, qo‘llaringizni oldinda tuting.","Your wrist keeps dropping out. Face the camera and keep your hands in front."],
  video:["Видео, к/с","Video, k/s","Video, fps"],
  hz:["Гц","Hz","Hz"],
  starting:["Запрашиваем доступ к камере…","Kameraga ruxsat so‘ralmoqda…","Requesting camera access…"],
  loading:["Загружаем модель на устройстве…","Model qurilmaga yuklanmoqda…","Loading the local model…"],
  closer:["Вижу оба плеча. Повернись лицом к камере и подойди чуть ближе.","Yelkalar kadrda juda kichik. Yaqinroq turing va kameraga yuzlaning.","Shoulders look too small. Move closer and face the camera."],
  shoulders:["Повернись к камере, покажи оба плеча.","Kameraga qarang, ikkala yelka ko‘rinsin.","Face the camera with both shoulders visible."],
  wrist:["Покажи кисть на уровне груди.","Qo‘lingizni ko‘krak balandligida ko‘rsating.","Show one hand at chest height."],
  ready:["Вижу руку. Проведи ею поперёк груди.","Qo‘l ko‘rinyapti. Uni ko‘krak oldida yon tomonga harakatlantiring.","Hand in view. Sweep it across your chest."],
  sparse:["Кадры редкие. Проведи кистью поперёк груди за полсекунды.","Kadrlar kam. Yarim soniyada qo‘lingizni ko‘krak oldida yon tomonga siljiting.","Low frame rate. Sweep across your chest in half a second."],
  elbow:["Вижу кисть. Покажи и локоть, затем сделай широкий взмах.","Qo‘l ko‘rinyapti. Tirsagingizni ham ko‘rsating va qo‘lingizni keng silkiting.","Wrist in view. Include your elbow, then try a wide sweep."],
  late:["Кадр запоздал. Дождись отклика.","Kadr kechikdi. Javobni kuting.","Late frame. Wait for tracking."],
  stalled:["Нет новых кадров. Перезапусти камеру.","Yangi kadr yo‘q. Kamerani qayta yoqing.","No new frames. Restart the camera."],
  denied:["Нет доступа к камере. Разреши доступ или попробуй демо.","Kameraga ruxsat yo‘q. Ruxsat bering yoki namoyishni sinang.","Camera permission denied. Allow access or try the demo."],
  failed:["Камера недоступна. Попробуй ещё раз или выбери демо.","Kamera ishlamayapti. Qayta urining yoki namoyishni tanlang.","Camera unavailable. Retry or try the demo."],
  light:["Лёгкая сцена","Yengil sahna","Light scene"],
  no3d:["3D недоступно","3D mavjud emas","3D unavailable"]
};
export const t=key=>words[key][column];
document.documentElement.lang=lang;
document.title=t("brand")+" · "+t("page");
for (const el of document.querySelectorAll("[data-t]")) el.textContent=t(el.dataset.t);
for (const el of document.querySelectorAll("a")) el.href=el.pathname+"?lang="+lang;
const language=document.querySelector("#language");
language.value=lang;
language.onchange=()=>{
  const next=new URL(location.href);
  next.searchParams.set("lang",language.value);
  location.replace(next);
};
