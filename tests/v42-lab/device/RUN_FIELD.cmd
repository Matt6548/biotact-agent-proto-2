@echo off
setlocal
cd /d "%~dp0"
rem Support both the repository layout and the portable DEVICE_QA layout.
set "SVECHA_ROOT=%~dp0.."
if exist "%~dp0..\..\..\PORTABLE_SERVER.py" if exist "%~dp0..\..\..\package.json" set "SVECHA_ROOT=%~dp0..\..\.."
if not exist "%SVECHA_ROOT%\dist\index.html" (
  echo Build the checked-out candidate first with npm run build.
  pause
  exit /b 1
)
echo SVECHA - local device QA only. Owner approval required before testing.
echo Open http://127.0.0.1:4182/?lang=ru after launch. Close this window to stop.
where py >nul 2>&1
if not errorlevel 1 (
  py -3 -B field.py "%SVECHA_ROOT%" --open
) else (
  python -B field.py "%SVECHA_ROOT%" --open
)
pause
