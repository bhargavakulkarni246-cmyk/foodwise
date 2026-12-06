@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ==================================================
echo   FoodWise - Multi-User Smart Kitchen OS
echo ==================================================
echo.

set "PY_BIN=python"
where python >nul 2>nul
if errorlevel 1 (
    if exist "%LOCALAPPDATA%\Programs\Python\Python315\python.exe" (
        set "PY_BIN=%LOCALAPPDATA%\Programs\Python\Python315\python.exe"
    )
)

%PY_BIN% -c "import flask" >nul 2>nul
if errorlevel 1 (
    echo Installing required packages...
    %PY_BIN% -m pip install -r requirements.txt
)

if "%PORT%"=="" set "PORT=5000"

for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /R "IPv4"') do (
    set "LAN_IP=%%a"
    set "LAN_IP=!LAN_IP: =!"
)

echo.
echo Local URL (this PC):     http://127.0.0.1:%PORT%
if not "%LAN_IP%"=="" (
    echo Network URL (other users on same Wi-Fi): http://%LAN_IP%:%PORT%
)
echo.
echo Each user can sign in or register their own kitchen at /register
echo Press Ctrl+C to stop the server.
echo.

%PY_BIN% app.py
pause
