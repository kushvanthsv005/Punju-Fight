@echo off
setlocal
cd /d "%~dp0"
if not exist ".pf-venv\Scripts\python.exe" (
  where py >nul 2>&1
  if errorlevel 1 (
    python -m venv .pf-venv
  ) else (
    py -3 -m venv .pf-venv
  )
)
if not exist ".pf-venv\Scripts\python.exe" goto fail
call ".pf-venv\Scripts\activate.bat"
python configure.py || goto fail
if not exist ".pf-venv\installed-festival.txt" (
  python -m pip install -r requirements.txt || goto fail
  echo Installed> ".pf-venv\installed-festival.txt"
)
echo Open http://127.0.0.1:8000 in your browser. Press Ctrl+C to stop.
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --workers 1 --ws-max-size 2048 --no-access-log
if errorlevel 1 goto fail
exit /b
:fail
echo Setup did not finish. Check the error above and install Python 3.12 with PATH enabled.
pause
exit /b 1
