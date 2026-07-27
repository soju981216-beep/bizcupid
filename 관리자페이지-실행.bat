@echo off
cd /d "%~dp0"
set "CODEX_PYTHON=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
if exist "%CODEX_PYTHON%" goto run_codex
where py >nul 2>nul
if not errorlevel 1 goto run_py
where python >nul 2>nul
if not errorlevel 1 goto run_python
echo Unable to start the local admin. Please ask Codex for help.
pause
goto end

:run_codex
"%CODEX_PYTHON%" server.py
goto end

:run_py
py -3 server.py
goto end

:run_python
python server.py

:end
