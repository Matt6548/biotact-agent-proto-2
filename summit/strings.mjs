import {translator} from '../temple/words.mjs';
const copy=`echo|Эхо огня|Olov aks-sadosi|Flame echo
echoRule|Посмотри на свечу и повтори серию. Прямая стрелка гасит огонь, волнистая наклоняет пламя.|Shamni kuzat va ketma-ketlikni takrorla. To‘g‘ri o‘q olovni o‘chiradi, to‘lqinli o‘q alangani egadi.|Watch the candle and repeat the sequence. A straight arrow puts the flame out. A wavy one bends it.
echoReady|Повторить серию|Ketma-ketlikni takrorlash|Repeat the sequence
echoHidden|По памяти|Yoddan|From memory
echoShown|С подсказками|Ko‘rsatma bilan|Guided
echoCustom|Собрать свою серию|O‘z ketma-ketligingni tuz|Build your own
echoFrom|Из моих взмахов|Harakatlarimdan|Use my sweeps
echoRuleEdit|Выбери от трёх до шести движений. Нажми на шаг в серии, чтобы убрать его.|Uchtadan oltitagacha harakat tanla. Olib tashlash uchun tanlangan qadamni bos.|Pick three to six moves. Tap a step in your sequence to remove it.
echoEmpty|Добавь первое движение|Birinchi harakatni qo‘sh|Add your first move
echoClear|Очистить|Tozalash|Clear
echoTry|Посмотреть серию|Ketma-ketlikni ko‘rish|Preview sequence
echoUse|По коду|Kod bilan|Enter code
echoCode|Код серии|Ketma-ketlik kodi|Sequence code
echoSend|Ссылка для друга|Do‘st uchun havola|Link for a friend
echoSendNote|В ссылке только язык и порядок заданий. Счёт, время и данные камеры в неё не входят. Друг откроет серию у себя.|Havolada faqat til va topshiriqlar tartibi bor. Hisob, vaqt va kamera ma’lumotlari kiritilmaydi. Do‘sting o‘z qurilmasida o‘ynaydi.|The link includes only the language and the order of moves. It contains no score, timing or camera data. Your friend plays on their own device.
echoBad|Нужны 3–6 цифр от 1 до 4. Проверь код или собери свою серию.|1 dan 4 gacha bo‘lgan 3–6 ta raqam kerak. Kodni tekshir yoki o‘z ketma-ketligingni tuz.|Use 3–6 digits from 1 to 4. Check your code or make a new sequence.
echoDone|Серия повторена|Ketma-ketlik bajarildi|Sequence complete
echoCopy|Скопировать ссылку|Havolani nusxalash|Copy link
echoSteps|Шаг|Qadam|Step
echoRemove|Убрать шаг|Qadamni olib tashlash|Remove step
echoSaved|Последние удачные взмахи из практики|Mashqdagi so‘nggi to‘g‘ri harakatlar|Last successful practice sweeps
echoByHand|Сделай три взмаха в свободной практике, чтобы собрать серию из них.|O‘z ketma-ketligingni yaratish uchun erkin mashqda uch marta to‘g‘ri harakat qil.|Make three successful sweeps in free practice to build a sequence from them.
normalPace|Обычный ритм|Oddiy marom|Standard pace
response|Проверка взмахов|Harakatlar sinovi|Sweep check
responseBtn|Проверить взмахи · 30 с|Harakatlarni tekshirish · 30 s|Check sweeps · 30 s
responseInfo|После настройки держи руку неподвижно 5 секунд. Затем делай по одному движению по стрелке. Всего 10 сигналов. Результат остаётся на экране до закрытия.|Moslangach, qo‘lingni 5 soniya qimirlatma. Keyin har bir o‘q bo‘yicha bir marta harakat qil. Jami 10 ta ishora. Natija oyna yopilguncha ko‘rinadi.|After setup, hold still for 5 seconds. Then make one sweep per arrow. There are ten cues. Results disappear when you close the panel.
responseStill|Замри на месте|Qimirlamay tur|Hold still
responseOnce|Один взмах по стрелке|O‘q bo‘yicha bir marta sur|One sweep in the arrow’s direction
responseRight|Вправо|O‘ngga|Right
responseLeft|Влево|Chapga|Left
responseWrong|В другую сторону|Teskari tomonga|Opposite
responseBlank|Без отклика|Javobsiz|No response
responseRest|В покое|Tinch holatda|At rest
responseExtra|Лишние|Qo‘shimcha|Extra
responseBlind|Сигналы без отслеживания|Kuzatuvsiz ishoralar|Cues without tracking
responseNote|Считается первый отклик на каждый сигнал. Пустое окно может означать пропуск взмаха или потерю руки. Сравни с тем, что делал. Эти числа не измеряют точность камеры.|Har bir ishoradagi birinchi javob hisoblanadi. Bo‘sh oraliqda harakat bo‘lmagan yoki qo‘l ko‘rinmagan bo‘lishi mumkin. O‘z harakatlaring bilan solishtir. Bu kamera aniqligi o‘lchovi emas.|Only the first response to each cue counts. An empty window may mean no sweep or lost tracking. Compare with what you did. This does not measure camera accuracy.
responseLost|Не удалось настроить отслеживание за 15 секунд. Проверь свет и покажи плечи, локоть и кисть.|15 soniyada kuzatuv sozlanmadi. Yorug‘likni tekshir, yelka, tirsak va qo‘lingni ko‘rsat.|Tracking was not ready within 15 seconds. Check the light and show your shoulders, elbow and wrist.
responseAgain|Повторить проверку|Qayta tekshirish|Run again
watch|Хранитель огня|Olov posboni|Flame keeper
watchRule|Шесть порывов. Когда метка войдёт в золотую зону, мягко проведи против ветра. Заверши взмах до выхода метки. Можно пропустить порыв и дождаться следующего.|Olti marta shamol esadi. Belgi oltin rangli maydonga kirganda shamolga qarshi sekin sur. Belgi chiqishidan oldin tugat. Keyingi shamolni kutish ham mumkin.|Six gusts. When the marker enters the gold zone, sweep gently against the wind. Finish before it leaves. You can wait for the next gust.
calm|Медленный ритм|Sekin marom|Slower pace
timing|Заверши взмах, пока метка в золотой зоне|Belgi oltin rangli maydonda turganda harakatni tugat|Finish while the marker is in the gold zone
watchWait|Следи за меткой. Дождись затишья|Belgiga qara. Shamol pasayishini kut|Watch the marker. Wait for the lull
watchDone|Шесть порывов позади|Olti shamol ortda qoldi|Six gusts weathered
watchGoal|Сохрани огонь|Olovni saqla|Keep it lit
watchNote|Попробуй пройти все шесть порывов, ни разу не погасив свечу. Печати и рекорды пути не меняются.|Shamni o‘chirmay oltita shamoldan o‘tishga urin. Yo‘l natijalari o‘zgarmaydi.|Try all six gusts without putting out the flame. Your Journey records stay unchanged.
extinctions|Погасло раз|O‘chishlar|Flame outs
watchDrill|Три повтора при постоянном ветре без отсчёта|Vaqt cheklovisiz bir xil shamolda uch marta takrorla|Three untimed repeats with a steady wind
mirror|Зеркало огня|Olov ko‘zgusi|Flame mirror
mine|Твой взмах|Sening harakating|Your sweep
example|Пример мастера|Ustoz namunasi|Coach’s example
contrast|Другой взмах|Boshqa harakat|Another sweep
simulation|Повтор показывает, как могло отреагировать пламя при том же ветре. Видео и координат в нём нет.|Namuna bir xil shamolda alanga qanday o‘zgarishini ko‘rsatadi. Unda video yoki koordinatalar yo‘q.|A simulation of the flame under the same wind. No video or coordinates are used.
rewind|С начала|Boshidan|Replay
filmPlay|Смотреть|Ko‘rish|Play
filmPause|Пауза|Pauza|Pause
seek|Момент повтора|Takrorlash vaqti|Replay position
older|Предыдущий взмах|Oldingi harakat|Previous sweep
newer|Следующий взмах|Keyingi harakat|Next sweep
tryMove|Повторить три раза|Uch marta takrorlash|Practise three times
return|Назад|Orqaga|Back
scorecard|Карточка результата|Natija kartasi|Result card
copyText|Скопировать текст|Matnni nusxalash|Copy text
copied|Скопировано|Nusxa olindi|Copied
copyHelp|Текст выделен. Скопируй его вручную.|Matn tanlandi. Uni o‘zing nusxala.|Text selected. Copy it manually.
yourChoice|Здесь только итог этого раунда. Передавай его, если хочешь. Игра ничего не отправляет.|Bu yerda faqat shu raund natijasi bor. Istasang, uni ulash. O‘yin hech narsa yubormaydi.|Only this round’s summary is shown. Share it if you wish. The game sends nothing.
minimal|Только свеча|Faqat sham|Candle only
unhide|Вернуть меню|Menyuga qaytish|Show controls
float|Двигай мышью рядом с огнём. Зажми кнопку и проведи поперёк, чтобы погасить.|Sichqonchani olov yonida yurgiz. O‘chirish uchun tugmani bosib, yon tomonga sur.|Move the mouse near the flame. Press and sweep across to put it out.
none|Без движения|Harakatsiz|No sweep
stillBurns|Наклон|Egilish|Bend
expCamera|Камера в разработке. На этом устройстве движение может запаздывать.|Kamera rejimi sinovda. Bu qurilmada harakat kechikishi mumkin.|Experimental camera. Motion may lag on this device.
retryGate|До сигнала оставалось|Belgigacha qolgan vaqt|Time left before cue
outside|Попробуй противоположный эффект|Teskari ta’sirni sinab ko‘r|Try the opposite effect
drill|Повтор движения|Harakatni takrorlash|Focused practice
work|Отработать ошибку|Xatoni tuzatish|Practise the missed move
three|Повтори движение три раза. Ветер и сигнал останутся прежними. Упражнение не меняет рекорд.|Harakatni uch marta takrorla. Shamol va belgi o‘zgarmaydi. Mashq rekordga ta’sir qilmaydi.|Repeat the move three times with the same wind and cue. Your record stays unchanged.
drillDone|Движение отработано|Mashq tugadi|Practice complete
returnStage|Вернуться к этапу|Bosqichga qaytish|Return to stage
measure|Проверить камеру · 10 с|Kamerani tekshirish · 10 s|Test camera · 10 s
measuring|Проверка камеры|Kamera tekshiruvi|Camera check
explainCheck|После первого кадра измерим 10 секунд работы. Встань или сядь в кадре, держи кисть у груди. Этот тест не даёт очков.|Birinchi kadrdan boshlab 10 soniya o‘lchaymiz. O‘tirib yoki turib, qo‘lingni ko‘krak oldida tut. Sinov uchun ball berilmaydi.|After the first frame, we measure 10 seconds. Sit or stand with one hand at chest height. This check gives no points.
checkNote|Считаем результаты с задержкой до 180 мс. Цель — 20 Гц. Видимость — доля кадров с готовым отслеживанием. Данные проверки не сохраняются.|180 ms ichida olingan natijalar hisoblanadi. Maqsad 20 Hz. Ko‘rinish kuzatuv tayyor bo‘lgan kadrlar ulushi. Natijalar saqlanmaydi.|Counts results delivered within 180 ms. The target is 20 Hz. Visibility is the share of frames ready for tracking. No test results are stored.
slowDevice|Не хватает частоты. Закрой лишние вкладки, попробуй другой режим вычислений или продолжай без камеры.|Chastota past. Ortiqcha sahifalarni yop, boshqa hisoblash rejimini sinab ko‘r yoki kamerasiz davom et.|Below target. Close other tabs, try a different processing mode or continue without the camera.
frameAdvice|Частоты хватает. Покажи плечи, локоть и кисть, затем повтори проверку.|Chastota yetarli. Yelka, tirsak va qo‘lingni ko‘rsatib, yana tekshir.|Speed is sufficient. Show both shoulders, an elbow and a wrist and try again.
steady|Камера готова для этой тренировки.|Kamera mashqqa tayyor.|The camera is ready for this session.
throughput|Вовремя|O‘z vaqtida|On time
delay|Медиана|Mediana|Median
visibility|Видимость|Ko‘rinish|Visibility
compute|Вычисления|Hisoblash|Processing
auto|GPU / авто|GPU / avto|GPU / Auto
againCheck|Повторить проверку|Yana tekshirish|Check again
keep|Продолжить без камеры|Kamerasiz davom etish|Continue without camera
summit|Вершина|Cho‘qqi|Summit
ch0|Первая искра|Ilk uchqun|First spark
ch1|Тихое пламя|Sokin alanga|Quiet flame
ch2|Две стороны|Ikki tomon|Two directions
ch3|На перевале|Dovonda|At the pass
ch4|Момент тишины|Sukunat lahzasi|Stillness
ch5|Память огня|Olov xotirasi|Fire memory
ch6|Вершина|Cho‘qqi|Summit
route|Путь|Yo‘l|Journey
free|Практика|Mashq|Practice
duel|Вдвоём|Juftlik|Duel
stats|Итоги|Natija|Progress
coach|Мастер|Ustoz|Coach
show|Показать в 3D|3D namuna|View in 3D
settings|Настройки|Sozlamalar|Settings
audio|Звуки огня|Olov tovushlari|Fire sounds
pauseTitle|Пауза|Tanaffus|Paused
stopCam|Стоп|To‘xtatish|Stop
late|Кадры запаздывают|Kadrlar kechikmoqda|Delayed frames
out|Погаси огонь|Olovni o‘chir|Put out the flame
bend|Наклони пламя|Alangani eg|Bend the flame
right|Погаси вправо|O‘ngga o‘chir|Sweep right
left|Погаси влево|Chapga o‘chir|Sweep left
softR|Мягко вправо|Sekin o‘ngga|Gently right
softL|Мягко влево|Sekin chapga|Gently left
freeTitle|Свободный огонь|Erkin mashq|Free practice
outCue|Быстро проведи поперёк пламени|Alanga ustidan tez sur|Swipe quickly across the flame
bendCue|Проведи медленно, сохрани огонь|Sekin sur, olovni o‘chirma|Sweep slowly and keep it lit
rightCue|Быстрым взмахом погаси огонь вправо →|O‘ngga tez surib o‘chir →|Put it out with a quick sweep right →
leftCue|← Погаси огонь быстрым взмахом влево|← Chapga tez surib o‘chir|← Put it out with a quick sweep left
softRCue|Наклони огонь вправо, не гаси →|Alangani o‘ngga eg, o‘chirma →|Bend it right and keep it lit →
softLCue|← Наклони огонь влево, не гаси|← Alangani chapga eg, o‘chirma|← Bend it left and keep it lit
freeCue|Сравни лёгкий и быстрый взмах|Sekin va tez harakatni solishtir|Try both a gentle and a quick sweep
keys|Мышь или ← →   ·   Shift для мягкого взмаха|Sichqoncha yoki ← →   ·   Sekin harakat uchun Shift|Mouse or ← →   ·   Hold Shift for a gentle sweep
swipe|Проведи пальцем через середину огня|Barmog‘ingni alanga o‘rtasidan o‘tkaz|Swipe through the middle of the flame
padTip|← → быстро   ·   ↜ ↝ мягко|← → tez   ·   ↜ ↝ sekin|← → quick   ·   ↜ ↝ gentle
pad|Кнопки вместо взмахов|Harakat o‘rniga tugmalar|Tap controls
assist|Показывать направление|Yo‘nalishni ko‘rsatish|Direction guide
reduce|Меньше анимации|Kamroq animatsiya|Reduce motion
slowHz|Ниже 20 Гц · касание доступно без камеры|20 Hz dan past · kamerasiz o‘ynash mumkin|Below 20 Hz · turn the camera off to swipe
mistakes|Разбор движений|Harakatlar tahlili|Sweep review
ok|Точно|Aniq|On target
perfect|Все движения с первой попытки|Hammasi birinchi urinishda|Every move on the first try
wider|Сделай взмах чуть шире|Biroz kengroq sur|Make the sweep a little wider
flat|Двигайся вдоль линии огня|Yon tomonga tekis sur|Sweep horizontally across the flame
aim|Проведи ближе к центру пламени|Alanga markaziga yaqinroq sur|Move closer to the flame’s centre
reverse|Огонь откликнулся. Смени направление|Alanga siljidi. Yo‘nalishni o‘zgartir|The flame moved. Switch direction
early|Слишком рано. Дождись сигнала|Juda erta. Belgini kut|Too early. Wait for the cue
softer|Огонь погас. Попробуй медленнее|Olov o‘chdi. Sekinroq sur|It went out. Try a slower sweep
faster|Пламя качнулось. Чуть быстрее|Alanga egildi. Tezroq sur|It bent. Try a quicker sweep
next|Следующий этап|Keyingi bosqich|Next stage
retry|Ещё раз|Yana bir marta|Try again
continue|Продолжить путь|Yo‘lni davom ettir|Continue journey
tip|Совет мастера|Ustoz maslahati|Coach tip
chain|Серия|Ketma-ket|Streak
mark|Печати|Muhrlar|Seals
completed|Этап пройден|Bosqich yakunlandi|Stage complete
complete|Ты на вершине|Cho‘qqiga yetding|Summit reached
choose|Выбери этап|Bosqichni tanla|Choose a stage
any|Можно начать с любого этапа. Зажги три печати за прохождение без ошибок.|Istagan bosqichdan boshla. Xatosiz o‘tsang uchta muhr olasan.|Start anywhere. Earn three seals for a flawless stage.
wait|Дождись сигнала|Belgini kut|Wait for the signal
go|Сейчас|Hozir|Now
holdNote|Дождись слова «Сейчас». Время после сигнала не ограничено.|«Hozir» yozuvini kut. Keyin vaqt cheklanmagan.|Wait for “Now”. There is no deadline after the signal.
windTip|По ветру легче погасить. Против ветра веди шире.|Shamol bo‘ylab o‘chirish oson. Shamolga qarshi kengroq sur.|Sweep with the wind to put it out more easily. Widen your sweep against it.
memory|Запомни порядок. Если забудешь, нажми «Мастер».|Tartibni eslab qol. Unutsang, «Ustoz»ni bos.|Remember these moves. Tap Coach for a reminder.
recall|Повтори по памяти|Yoddan takrorla|Recall the sequence
recallCue|Вспомни следующее движение|Keyingi harakatni esla|Recall the next move
remind|Подсказка у мастера|Ustozdan so‘ra|Ask the coach for a hint
start|Начать|Boshlash|Start
guide|Как играть|Qanday o‘ynaladi|How to play
explain|Быстрый взмах гасит огонь. Плавный изгибает пламя. Можно играть одной рукой и сидя. Используй только виртуальную свечу.|Tez harakat olovni o‘chiradi. Sekin harakat alangani egadi. Bir qo‘l bilan o‘tirib o‘ynash mumkin. Faqat virtual shamdan foydalan.|A quick sweep puts the flame out. A gentle one bends it. Play seated or with one hand. Use the virtual candle only.
todayNote|Пять движений. Новая последовательность в полночь по Ташкенту.|Beshta harakat. Toshkent vaqti bilan yarim tunda yangi ketma-ketlik.|Five moves. The order changes at midnight in Tashkent.
duelNote|Один экран, одинаковые пять движений. Играйте по очереди без камеры. Побеждает тот, у кого меньше попыток. При равенстве решает лучшая серия.|Bir ekran va bir xil beshta harakat. Kamerasiz navbat bilan o‘ynang. Kamroq urinish qilgan yutadi. Hisob teng bo‘lsa, eng uzun ketma-ketlik hal qiladi.|Share one screen. Take turns without the camera. The same five moves each. Fewest attempts wins, then the longest streak.
ended|Завершить|Tugatish|Finish
replay|Повторить показ|Qayta ko‘rsatish|Replay demo
restart|Начать заново|Qayta boshlash|Restart
erase|Стереть прогресс|Natijalarni o‘chirish|Erase progress
sure|Стереть результаты «Вершины» на этом сайте?|Bu saytdagi «Cho‘qqi» natijalari o‘chirilsinmi?|Erase Summit results on this site?
days|Дней игры|Kunlar|Days played
wins|Этапы|Bosqichlar|Stages
empty|Пройди любой этап, чтобы увидеть первый результат.|Birinchi natija uchun biror bosqichni yakunla.|Finish a stage to see your first result.
info|Здесь учитываются путь и задание дня. Точность — доля верных движений. Серия — сколько получилось подряд.|Yo‘l va kun sinovi hisoblanadi. Aniqlik to‘g‘ri harakatlar ulushi. Ketma-ketlik uzluksiz muvaffaqiyatlar soni.|Journey and daily trials count here. Accuracy is the share of correct attempts. Streak counts consecutive hits.
local|Прогресс доступен в этом браузере. Видео и движения не сохраняются и не отправляются.|Natijalar shu brauzerda saqlanadi. Video va harakatlar saqlanmaydi va yuborilmaydi.|Progress stays in this browser. Video and motion data are never saved or uploaded.
memoryOnly|Сохранение недоступно. Прогресс останется до закрытия вкладки.|Saqlab bo‘lmadi. Natijalar sahifa yopilguncha qoladi.|Storage unavailable. Progress lasts until this tab closes.
active|Активное время|Faol vaqt|Active time
timeNote|Без пауз, настройки камеры и зажигания. Сравнение по числу взмахов для того же типа управления.|Tanaffus, kamera sozlamasi va yonish vaqti chiqarilgan. Faqat bir xil boshqaruvdagi urinishlar solishtiriladi.|Excludes breaks, camera setup and relighting. Only attempts with the same controls are compared.
prev|Предыдущий рекорд|Oldingi rekord|Previous best
more|Настройки и помощь|Sozlamalar va yordam|Settings and help
practice|Свободный режим без счёта|Erkin mashq, hisobsiz|Free practice, no scoring
mode|Режим|Rejim|Mode
lit|Огонь горит|Olov yonmoqda|Still lit
outcome|Огонь погас|Olov o‘chdi|Flame out
close|Закрыть|Yopish|Close
moves|Последние взмахи|So‘nggi harakatlar|Recent sweeps
lesson3d|Пример движения|Harakat namunasi|Movement demo
switch|Сменить руку|Qo‘lni almashtirish|Switch hands
dawn|Рассвет|Tong|Dawn
clear|Искры|Uchqunlar|Sparks
old|Классика 6.3|Klassika 6.3|Classic 6.3
save|Готово|Tayyor|Done
air|Камера|Kamera|Camera
key|Клавиши|Tugmalar|Keyboard
touch|Взмах по экрану|Ekranda harakat|Swipe
mixed|Разные способы|Turli usullar|Mixed controls
tap|Кнопки|Boshqaruv|Tap controls
retryCam|Попробовать снова|Qayta urinish|Try again
noCam|Без камеры|Kamerasiz|Without camera
label|Управление|Boshqaruv|Controls
`;
export const entries=Object.fromEntries(copy.trim().split('\n').map(line=>{const [id,...words]=line.split('|');return [id,words]}));
export const languages=['ru','uz','en'];
export function words(lang){
  const tr=translator(lang);
  return id=>entries[id]?.[languages.indexOf(lang)]??tr(id);
}
