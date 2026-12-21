@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  py -3 -m venv .venv || goto error
)
.venv\Scripts\python.exe -m pip install --disable-pip-version-check -r requirements.txt || goto error
echo.
echo Open http://127.0.0.1:8765 in your browser.
echo Demo manager: lead / demo-ticket-1
echo.
.venv\Scripts\python.exe app.py --demo
if errorlevel 1 goto error
exit /b 0
:error
echo Could not start ITOC. Check that Python 3.11 or newer and pip are installed.
pause
exit /b 1
