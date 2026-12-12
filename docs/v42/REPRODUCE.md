# Воспроизведение · №46

Проверять в чистой рабочей копии из HEAD черновика. GitHub Actions использует Node 22. Стенд Work использует Node 24.22.3. Нужны Python 3 и Chromium от закреплённого Playwright. До отключения сети подготовить зависимости, WASM и образец для лаборатории. Сервер продукта слушает только loopback. Физическая камера этим проверкам не нужна.

```bash
git fetch origin refs/pull/40/head refs/pull/41/head refs/pull/46/head
git fetch origin refs/pull/46/head
git switch --detach FETCH_HEAD
git rev-parse HEAD
npm ci --no-fund --no-audit
npm test
npm run build
npm run launch:check
node scripts/check-deployment-security.mjs
npx playwright install --with-deps chromium
npm run test:e2e -- --workers=1
node tests/v42-lab/visual.mjs /tmp/visual-46
export POSE_FIXTURE_PATH=/tmp/pose-sample-46.jpg
curl -fsSL https://raw.githubusercontent.com/google-ai-edge/mediapipe-samples/b74eeb6d4952d97f244e03fefe4513637e59210f/examples/pose_landmarker/android/app/src/main/assets/sample_pose.jpg -o "$POSE_FIXTURE_PATH"
bash tests/v42-lab/run.sh /tmp/profiles-46
```

Последняя команда длится около 20 минут. Протокол создаёт временные сборки из двух точных SHA. При неудаче порога или проверки безопасности код завершения 1. Данные сохраняются в matched.json после каждой серии. Не перезаписывать неудачные серии. Следующий прогон вести в новом каталоге. Для трёх дополнительных проверок кандидата используются отдельные исполнители [v42.yml](../../.github/workflows/v42.yml), режим V42_CANDIDATE=1, V42_TIER=minimum. Отдельный [аудит Pose](../../.github/workflows/pose-local-runtime.yml) включает отрицательный контроль устаревшего SDK, который не попадает в продукт.

Проверка распакованного Windows-архива на стенде Linux. Использовать новый каталог для снимков, путь к папке с распакованным продуктом передать через ROOT. Нужна рабочая копия исходников с тестами.

```bash
(cd "$ROOT" && sha256sum -c SHA256SUMS.txt)
python3 "$ROOT/PORTABLE_SERVER.py" --root "$ROOT/dist" --host 127.0.0.1 --port 4306 &
server=$!
trap 'kill "$server"' EXIT
node tests/v42-lab/portable.mjs /tmp/portable-46
```

Для владельца Windows достаточно распаковать ZIP в отдельную папку и открыть OPEN_DEMO.cmd при установленном Python 3. Сценарий проверяет метку V4.2 на порту 4173. При запущенной старой версии закрыть прежнее окно сервера. Кнопки демонстрации не запрашивают камеру. Устройства проверяются только после отдельного разрешения.
