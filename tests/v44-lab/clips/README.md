# Повтор динамического контроля

Используются [лицензии, хеши WebM и исходная разметка №47 и №50](../../v43-lab/clips/README.md). [Разбор результатов](../../../docs/v44/CLIPS.md) отделяет наблюдения от условий подтверждения. Это стенд для открытых роликов с известными хешами. Пользовательскую камеру он не включает.

1. Нужен полный checkout с объектом `55c14fc52f27afa39e032a8a720d857ffb78d3de`. Для неизменяемой базы `run.sh` читает архив только `src` и стенда SourceGate из этого коммита. Обе версии собираются во временный каталог `test-results`. Приложение из `dist` не затрагивается.
2. Установите версии из lock-файла, подготовьте локальные ресурсы и Chromium. Для основного прогона нужны FFmpeg и FFprobe 8.0.1. Возьмите оригиналы по [прямым ссылкам в workflow](../../../.github/workflows/v44-clips.yml). До запуска Pose проверяются хеши оригинала, последовательности JPEG, исходных временных меток и модели. До получения оценок проверяется версия Chromium.
3. Запускайте прогоны последовательно. Отдельный ненулевой код Boxer сохраняется, если не подтверждены все окна. Не игнорируйте его в CI.

```sh
npm ci --no-audit --no-fund
npm run prepare:vision
npx playwright install --with-deps chromium
export CV_MOVEMENT=/tmp/Jumping_jacks_and_burpees.webm
export CV_BOXER=/tmp/Boxer.webm
bash tests/v44-lab/clips/run.sh motion /tmp/clip-results
bash tests/v44-lab/clips/run.sh boxing /tmp/clip-results
```

Отдельный диагностический вызов `PROBE_ONLY=1 bash tests/v44-lab/clips/run.sh motion /tmp/one` ограничивается source с исходными метками. Допускает FFmpeg 7.1.6 и другой браузер по `CANDLE_E2E_CHROMIUM_PATH`. Этот режим не выдаёт решения о прохождении. Для каждой пары версий используйте свой каталог. В Work применялись Node 24.24.0, Playwright 1.64.1 и Chromium 143.0.7499.0 или 156.0.8078.4. CI использует закреплённый Chromium из lock-файла.

## Сравнения

- `product` — планировщик исходной игры №50. `source` — исходный эксперимент №50. `candidate` — текущий PoseTracker со включённым `sourcePacing`. В каждом случае проверяются размеры всех ImageBitmap и единственный незавершённый запрос.
- `v43` и `v44` — исходный и новый FreePracticeEngine. В каждую пару подаётся одна и та же последовательность ответов Pose. Для отрицательного ролика с source дополнительно меняется только время детектора на фиксированной последовательности ответов. Сравнение этого эффекта требует совпадения отправленных индексов. У Boxer из-за меток и ограничения 30 отправок/с наборы кадров PTS и 29,97 различаются. Для него сравнения часов на общем потоке нет.
- Прежний `passesClipCheck` с числовым `errors` применяется к новому движку с source и candidate против исходного product того же режима часов. Дополнительно требуется отсутствие регрессии против исходного source. Реакция №50 на 6042 мс обязательна для отрицательного контроля. Лишнее событие V4.4 в любом варианте отрицательного ролика проваливает проверку. Старые провалы product и source остаются в данных.
- Временные JPEG удаляются после чтения. Координаты живут только в памяти страницы. В результатах присутствуют сводки, временные шкалы, причины, числовые признаки завершения и идентификаторы среды. Для принятия точной версии проверяйте `env.sha` и `dirty: false` в CI.

## FFmpeg в Work

Локальная сборка [исходного выпуска 8.0.1](https://ffmpeg.org/releases/ffmpeg-8.0.1.tar.xz), SHA-256 `05ee0b03119b45c0bdb4df654b96802e909e0a752f72e4fe3794f487229e5a41`. Проверена подпись архива ключом `FCF986EA15E6E293A5644F10B4322F04D67658D8`. Конфигурация LGPL 2.1 или новее. Linux x86-64, GCC и NASM 2.16.03. Для повторения в распакованном каталоге выполните

```sh
./configure --disable-autodetect --disable-doc --disable-network --disable-debug \
  --disable-everything --enable-ffmpeg --disable-ffplay --enable-ffprobe \
  --enable-demuxer=matroska --enable-decoder=vp8,vp9 --enable-parser=vp8,vp9 \
  --enable-muxer=image2 --enable-encoder=mjpeg --enable-protocol=file \
  --enable-filter=scale,format --enable-swscale
make -j6 ffmpeg ffprobe
export PATH="$PWD:$PATH"
```

Сборка нужна для получения того же отпечатка JPEG, что у пакета Ubuntu 8.0.1-3ubuntu2. Код FFmpeg и ролики в проект не перенесены. Зависимости приложения не изменены. Стенд можно убрать вместе с `.github/workflows/v44-clips.yml` без изменения приложения.
