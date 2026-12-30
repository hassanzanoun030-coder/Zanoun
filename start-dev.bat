@echo off
setlocal enabledelayedexpansion

REM If an embedded Node runtime exists (packaged), prefer it so dev mode works without a global Node install
if exist "%~dp0embedded_node\node.exe" (
    set "EMBED_NODE=%~dp0embedded_node"
    set "PATH=%EMBED_NODE%;%PATH%"
)

REM Get the local IP address using a simpler method
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /R /C:"IPv4 Address"') do (
    for /f "tokens=*" %%b in ("%%a") do (
        set "LOCAL_IP=%%b"
        goto :found_ip
    )
)

:found_ip
if not defined LOCAL_IP (
    set "LOCAL_IP=127.0.0.1"
)

REM Trim spaces
set "LOCAL_IP=%LOCAL_IP: =%"

echo.
echo =========================================
echo  FactoryCore - Development Mode
echo =========================================
echo.
echo Local Machine Access:
echo   • Application: http://localhost:3000
echo   • API Server: http://localhost:3000
echo.
echo Network Access (from other devices):
echo   • Application: http://%LOCAL_IP%:3000
echo   • API Server: http://%LOCAL_IP%:3000
echo.
echo To access from another computer:
echo   1. Make sure both are on the SAME network
echo   2. Replace %LOCAL_IP% with the IP above
echo   3. Open: http://%LOCAL_IP%:3000 in browser
echo.
echo =========================================
echo.

REM Change to the application directory
cd /d "%~dp0"

REM Start the development server in background
start "DevServer" cmd /c "npm run dev"

REM Wait a moment for server to start
timeout /t 5 /nobreak > nul

REM Show server info
echo.
echo [INFO] Server started on %LOCAL_IP%:3000 (Development)
echo [INFO] Electron app connecting to: http://localhost:3000
echo.

REM Start Electron in development mode
npm run electron:dev

pause