@echo off
REM Advanced Development Script with Network Info
REM Shows local and network IP for easy access from other devices

setlocal enabledelayedexpansion

REM Get the local IP address
for /f "delims=" %%a in ('powershell -Command "Get-NetIPAddress -AddressFamily IPv4 | Where-Object {$_.InterfaceAlias -notmatch \"Virtual|Loopback|vEthernet\"} | Select-Object -First 1 -ExpandProperty IPAddress"') do (
    set "LOCAL_IP=%%a"
)

if not defined LOCAL_IP (
    set "LOCAL_IP=127.0.0.1"
)

REM Get hostname
for /f "delims=" %%a in ('hostname') do (
    set "HOSTNAME=%%a"
)

echo.
echo ╔════════════════════════════════════════════════════════════╗
echo ║            FactoryCore - Development Mode                 ║
echo ╚════════════════════════════════════════════════════════════╝
echo.

echo Computer Name: %HOSTNAME%
echo.

echo 📍 Local Access (on this computer):
echo    • Application Browser:   http://localhost:3000
echo    • Dev Server:            http://localhost:5173
echo    • API Endpoint:          http://localhost:5173/api
echo.

echo 🌐 Network Access (from other computers):
echo    • Application Browser:   http://%LOCAL_IP%:3000
echo    • Dev Server:            http://%LOCAL_IP%:5173
echo    • API Endpoint:          http://%LOCAL_IP%:5173/api
echo.

echo 📌 Quick Setup:
echo    1. On this computer, the app runs on port 3000
echo    2. Other computers can access: http://%LOCAL_IP%:3000
echo    3. Make sure allow-network-access.bat was run (as Admin)
echo.

echo ⚡ Starting Services...
echo.

REM Change to the application directory
cd /d "%~dp0"

REM Start the development server in background
start "FactoryCore DevServer" cmd /c "npm run dev"

REM Wait for server to initialize
echo Waiting for server to start...
timeout /t 6 /nobreak > nul

echo.
echo ═══════════════════════════════════════════════════════════
echo ✓ Services Started Successfully!
echo ═══════════════════════════════════════════════════════════
echo.
echo Your computer's local IP address: %LOCAL_IP%
echo.
echo 💡 To give this URL to others on your network:
echo    http://%LOCAL_IP%:3000
echo.
echo IMPORTANT:
echo  • Keep this window open while using the app
echo  • Press Ctrl+C to stop the server
echo  • Make sure Windows Firewall allows port 3000
echo.
echo ═══════════════════════════════════════════════════════════
echo.

REM Display network info using npm command
echo Running Electron App...
npm run electron:dev

pause
