@echo off
REM Run this batch file as Administrator
REM Right-click and select "Run as Administrator"

setlocal enabledelayedexpansion

REM Check for admin privileges
net session >nul 2>&1
if %errorLevel% neq 0 (
    cls
    color 0C
    echo.
    echo ERROR: This script requires Administrator privileges!
    echo.
    echo Please:
    echo 1. Right-click on this file (enable-firewall-admin.bat)
    echo 2. Select "Run as Administrator"
    echo 3. Click "Yes" on the UAC prompt
    echo.
    pause
    exit /b 1
)

cls
color 0A
echo.
echo =============================================
echo FactoryCore Firewall Configuration
echo =============================================
echo.
echo Running as Administrator...
echo.

REM Delete existing rules if they exist
echo Removing old rules...
netsh advfirewall firewall delete rule name="FactoryCore Port 3000" >nul 2>&1
netsh advfirewall firewall delete rule name="FactoryCore Port 5173" >nul 2>&1

REM Add new rules
echo.
echo Adding firewall rules...
echo [1/2] Opening Port 3000 (Electron App)...
netsh advfirewall firewall add rule name="FactoryCore Port 3000" dir=in action=allow protocol=tcp localport=3000 profile=any description="FactoryCore Desktop Application"

echo [2/2] Opening Port 5173 (Dev Server)...
netsh advfirewall firewall add rule name="FactoryCore Port 5173" dir=in action=allow protocol=tcp localport=5173 profile=any description="FactoryCore Development Server"

echo.
echo =============================================
echo SUCCESS: Firewall configured!
echo =============================================
echo.
echo You can now:
echo - Access the app from other computers
echo - Use it for network collaboration
echo - Test with multiple clients
echo.
echo Firewall rules added:
echo   - Port 3000 (FactoryCore App)
echo   - Port 5173 (Dev Server)
echo.
pause
