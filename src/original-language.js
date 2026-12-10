// Copy for the visible original practice. Legacy engineering diagnostics retain their source labels.
const strings = {
  "Свеча": ["Candle", "Sham"],
  "Игра со свечой": ["Candle practice", "Sham bilan mashq"],
  "Студия движения": ["Movement studio", "Harakat studiyasi"],
  "Режим тренировки": ["Practice mode", "Mashq turi"],
  "Язык": ["Language", "Til"],
  "Двигай рукой перед камерой и наблюдай, как отклоняется и гаснет виртуальное пламя.": ["Move your hand in front of the camera and watch the virtual flame bend or go out.", "Qo‘lingizni kamera oldida harakatlantiring. Virtual alanga egilishi yoki so‘nishini kuzating."],
  "Освободи место · без настоящего огня · камера обрабатывается локально": ["Clear some space · virtual flame · on-device camera processing", "Atrofni bo‘shating · virtual alanga · kamera qurilmada ishlaydi"],
  "Упражнение": ["Practice", "Mashq"],
  "Готово к началу": ["Ready to start", "Boshlashga tayyor"],
  "Начать упражнение": ["Start practice", "Mashqni boshlash"],
  "Включаем камеру…": ["Starting camera…", "Kamera yoqilmoqda…"],
  "Продолжить": ["Resume", "Davom etish"],
  "Пауза": ["Pause", "Tanaffus"],
  "Пауза · камера выключена": ["Paused · camera off", "Tanaffus · kamera o‘chiq"],
  "Подключаем отслеживание движения": ["Starting motion tracking", "Harakatni kuzatish yoqilmoqda"],
  "Поправь положение": ["Adjust your position", "Holatingizni o‘zgartiring"],
  "Свободная тренировка": ["Free practice", "Erkin mashq"],
  "Лёгкая сцена": ["Lightweight scene", "Yengil sahna"],
  "Настроить камеру": ["Camera setup", "Kamerani sozlash"],
  "Зажечь снова": ["Relight", "Qayta yoqish"],
  "Пламя спокойно": ["Flame steady", "Alanga sokin"],
  "Повернуть · приблизить": ["Rotate · zoom", "Burish · yaqinlashtirish"],
  "Подробнее о движении": ["Movement details", "Harakat tafsilotlari"],
  "Условный отклик": ["Simulated response", "Virtual javob"],
  "Последнее движение": ["Last movement", "Oxirgi harakat"],
  "Ожидание": ["Waiting", "Kutilmoqda"],
  "Начни упражнение, когда будешь готов.": ["Start when you are ready.", "Tayyor bo‘lgach mashqni boshlang."],
  "Настройка движения": ["Motion setup", "Harakatni sozlash"],
  "Камера выключена": ["Camera off", "Kamera o‘chiq"],
  "К свече ↑": ["Back to candle ↑", "Shamga qaytish ↑"],
  "Держи плечи и корпус в кадре": ["Keep shoulders and torso in view", "Yelkangiz va gavdangiz kadrda bo‘lsin"],
  "Камера пока выключена": ["Camera is off", "Kamera hozir o‘chiq"],
  "Включится только после нажатия «Начать упражнение».": ["Select Start practice to enable the camera.", "Kamerani yoqish uchun «Mashqni boshlash»ni bosing."],
  "Положение": ["Position", "Holat"],
  "Камера не запущена": ["Camera has not started", "Kamera ishga tushmagan"],
  "Завершить": ["Finish", "Tugatish"],
  "Технические данные": ["Technical details", "Texnik ma’lumotlar"],
  "Освободи место вокруг себя. Не используй настоящую свечу. Оценка движения не измеряет силу удара.": ["Clear the area around you. Use only the virtual candle. The camera estimates movement, not force.", "Atrofingizni bo‘shating. Faqat virtual shamdan foydalaning. Kamera harakatni kuzatadi, kuchni o‘lchamaydi."],
  "История и технические настройки": ["History and technical settings", "Tarix va texnik sozlamalar"],
  "Последние движения": ["Recent movements", "Oxirgi harakatlar"],
  "Данные остаются в браузере": ["Data stays in this browser", "Ma’lumot shu brauzerda qoladi"],
  "Очистить": ["Clear", "Tozalash"],
  "Демо без камеры": ["Camera-free demo", "Kamerasiz namoyish"],
  "Колебание": ["Sway", "Tebranish"],
  "Угасание": ["Extinguish", "So‘ndirish"],
  "Пламя погасло": ["Flame out", "Alanga so‘ndi"],
  "Пламя колеблется": ["Flame swaying", "Alanga tebranmoqda"],
  "Пламя отклонилось": ["Flame deflected", "Alanga egildi"],
  "Пламя движется": ["Flame moving", "Alanga harakatda"],
  "Движение зафиксировано": ["Movement detected", "Harakat aniqlandi"],
  "Камера на паузе": ["Camera paused", "Kamera to‘xtatilgan"],
  "Нажми «Продолжить», чтобы снова включить камеру.": ["Select Resume to turn the camera back on.", "Kamerani qayta yoqish uchun «Davom etish»ni bosing."],
  "Движения не отслеживаются · камера выключена": ["Tracking paused · camera off", "Kuzatish to‘xtatilgan · kamera o‘chiq"],
  "Запрашиваем доступ к камере…": ["Requesting camera access…", "Kameraga ruxsat so‘ralmoqda…"],
  "Камера включена · загружаем распознавание…": ["Camera on · loading tracking…", "Kamera yoqildi · kuzatish yuklanmoqda…"],
  "Встань перед камерой, чтобы были видны плечи и руки": ["Stand where the camera can see your shoulders and hands", "Kamera yelkangiz va qo‘llaringizni ko‘radigan joyda turing"],
  "Человек не найден": ["No person detected", "Odam aniqlanmadi"],
  "В кадре": ["In frame", "Kadrda"],
  "Всё готово · двигайся свободно": ["Ready · move freely", "Tayyor · erkin harakatlaning"],
  "Держи плечи, руки и корпус в кадре": ["Keep shoulders, arms and torso in view", "Yelka, qo‘llar va gavdangiz kadrda bo‘lsin"],
  "Отслеживание готово · держи руки в кадре": ["Tracking ready · keep hands in view", "Kuzatish tayyor · qo‘llar kadrda bo‘lsin"],
  "Камера готова · двигайся свободно": ["Camera ready · move freely", "Kamera tayyor · erkin harakatlaning"],
  "Нет доступа к камере. Проверь разрешение и попробуй снова.": ["Camera unavailable. Check permission and try again.", "Kamera ishlamayapti. Ruxsatni tekshirib qayta urining."],
  "Двигайся в своём темпе. Нет уровней и ограничения ударов.": ["Move at your own pace. The session is open-ended.", "O‘z sur’atingizda harakatlaning. Mashq cheklanmagan."],
  "Свободная тренировка продолжается.": ["Free practice continues.", "Erkin mashq davom etmoqda."],
  "Упражнение завершено. Можно начать снова.": ["Practice finished. Start again whenever you like.", "Mashq yakunlandi. Yana boshlashingiz mumkin."],
  "Демонстрация свободного упражнения": ["Free practice demo", "Erkin mashq namoyishi"],
  "Готово": ["Ready", "Tayyor"],
  "Собираем данные…": ["Collecting data…", "Ma’lumot yig‘ilmoqda…"],
  "Нагрузка повышена": ["Elevated load", "Yuklama yuqori"],
  "Устройство ограничено": ["Device under load", "Qurilma imkoniyati cheklangan"],
  "Левая рука · относительное движение": ["Left hand · relative motion", "Chap qo‘l · nisbiy harakat"],
  "Правая рука · относительное движение": ["Right hand · relative motion", "O‘ng qo‘l · nisbiy harakat"],
};

export function originalLanguage(search = location.search) {
  let value = new URLSearchParams(search).get("lang");
  if (!value) {
    try { value = localStorage.getItem("svecha.studio.language"); } catch {}
  }
  return ["ru", "uz", "en"].includes(value) ? value : "ru";
}
export function localize(language, key) {
  return language === "ru" ? key : strings[key]?.[language === "en" ? 0 : 1] ?? key;
}
export function translateMarkup(root, translate) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const key = node.data.trim();
    if (key && translate(key) !== key) node.data = node.data.replace(key, translate(key));
  }
  for (const el of root.querySelectorAll("[aria-label]"))
    el.setAttribute("aria-label", translate(el.getAttribute("aria-label")));
}
