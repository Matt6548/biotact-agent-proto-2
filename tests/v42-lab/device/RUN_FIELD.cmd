@echo off
setlocal
cd /d "%~dp0"
echo SVECHA - local device QA only. Owner approval required before testing.
echo Open http://127.0.0.1:4182/?lang=ru after launch. Close this window to stop.
where py >nul 2>&1
if not errorlevel 1 (
  py -3 -B field.py ".." --open
) else (
  python -B field.py ".." --open
)
pause
