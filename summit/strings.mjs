import {translator} from '../temple/words.mjs';
const copy=`drill|Повтор движения|Harakatni takrorlash|Focused practice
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
erase|Стереть прогресс 7.0|7.0 natijalarini o‘chirish|Erase 7.0 progress
sure|Стереть результаты 7.0 в этом браузере?|Shu brauzerdan 7.0 natijalari o‘chirilsinmi?|Erase 7.0 results in this browser?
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
