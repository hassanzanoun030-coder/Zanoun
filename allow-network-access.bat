@echo off
REM Script to allow network access through Windows Firewall
REM This allows other computers on the network to access FactoryCore

setlocal enabledelayedexpansion

echo =========================================
echo  FactoryCore - Network Access Setup
echo =========================================
echo.
echo This script will allow network access to FactoryCore
echo Ports needed: 3000 (Electron App), 5173 (Dev Server)
echo.

REM Check if running as Administrator
net session >nul 2>&1
if %errorlevel% == 0 (
    echo [OK] Running as Administrator
    echo.
) else (
    echo [ERROR] This script requires Administrator privileges!
    echo.
    if /I "%1"=="NO_PAUSE" (
        echo Please run this script as Administrator.
        exit /b 1
    )
    echo Please right-click this file and select "Run as Administrator"
    echo.
    pause
    exit /b 1
)

echo Adding Firewall rules...
echo.

REM Allow port 3000 (Electron App)
echo [1/4] Opening port 3000 (Electron Application)...
netsh advfirewall firewall add rule name="FactoryCore App (Port 3000)" ^
    dir=in action=allow protocol=tcp localport=3000 ^
    profile=domain,private,public description="Allow access to FactoryCore Electron App from network"
if %errorlevel% == 0 (
    echo [OK] Port 3000 opened
) else (
    echo [WARN] Could not configure port 3000
)

echo.

REM Allow port 5173 (Vite Dev Server)
echo [2/4] Opening port 5173 (Vite Development Server)...
netsh advfirewall firewall add rule name="FactoryCore Dev Server (Port 5173)" ^
    dir=in action=allow protocol=tcp localport=5173 ^
    profile=domain,private,public description="Allow access to FactoryCore Dev Server from network"
if %errorlevel% == 0 (
    echo [OK] Port 5173 opened
) else (
    echo [WARN] Could not configure port 5173
)

echo.

REM Allow Node.js processes
echo [3/4] Allowing Node.js processes...
netsh advfirewall firewall add rule name="Node.js (npm)" ^
    dir=in action=allow program="C:\Program Files\nodejs\node.exe" ^
    profile=domain,private,public description="Allow Node.js for FactoryCore"
if %errorlevel% == 0 (
    echo [OK] Node.js allowed
) else (
    echo [WARN] Could not configure Node.js (may already be allowed)
)

echo.

REM Get local IP using ipconfig
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| find /i "IPv4 Address"') do (
    set "LOCAL_IP=%%a"
    goto :found_ip
)

:found_ip
if defined LOCAL_IP (
    for /f "tokens=1" %%b in ("!LOCAL_IP!") do (
        set "LOCAL_IP=%%b"
    )
) else (
    set "LOCAL_IP=127.0.0.1"
)

echo [4/4] Getting Network Information...
echo.

echo =========================================
echo  Network Access Ready!
echo =========================================
echo.
echo Your computer's local IP: %LOCAL_IP%
echo.
echo Other computers can now access:
echo   • http://%LOCAL_IP%:3000 (Application)
echo   • http://%LOCAL_IP%:5173 (Dev Server)
echo.
echo Important:
echo   1. Both computers must be on the same WiFi/Network
echo   2. Windows Firewall is now configured
echo   3. If behind a corporate firewall, ask IT for access
echo.
echo Next Steps:
echo   1. Start the app: run start-dev.bat
echo   2. Note the IP address shown
echo   3. On another computer, open browser
echo   4. Type: http://%LOCAL_IP%:3000
echo.
echo =========================================
echo.
if /I "%1"=="NO_PAUSE" (
    exit /b 0
)
pause
