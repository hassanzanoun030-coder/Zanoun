@echo off
setlocal enabledelayedexpansion

REM First, try to check admin
net session >nul 2>&1
if %errorlevel% neq 0 (
    REM Not admin, restart as admin
    powershell -Command "Start-Process -FilePath cmd.exe -ArgumentList '/c %~s0' -Verb RunAs -Wait"
    exit /b 0
)

REM Now we have admin privileges
title FactoryCore Firewall Setup (Admin)
color 0A

echo.
echo ==========================================
echo FactoryCore Firewall Configuration
echo ==========================================
echo.

REM Delete old rules
echo Cleaning up existing rules...
netsh advfirewall firewall delete rule name="FactoryCore Port 3000" >nul 2>&1
netsh advfirewall firewall delete rule name="FactoryCore Port 5173" >nul 2>&1

echo.
echo Adding firewall rules...
echo.

REM Add port 3000
echo [1/2] Opening Port 3000 (Electron App)...
netsh advfirewall firewall add rule name="FactoryCore Port 3000" dir=in action=allow protocol=tcp localport=3000 profile=any description="FactoryCore Electron Application"
if !errorlevel! equ 0 (
    echo     OK - Port 3000 is now open
) else (
    echo     ERROR - Could not open port 3000
)

echo.

REM Add port 5173
echo [2/2] Opening Port 5173 (Development Server)...
netsh advfirewall firewall add rule name="FactoryCore Port 5173" dir=in action=allow protocol=tcp localport=5173 profile=any description="FactoryCore Development Server"
if !errorlevel! equ 0 (
    echo     OK - Port 5173 is now open
) else (
    echo     ERROR - Could not open port 5173
)

echo.
echo ==========================================
echo Configuration Complete!
echo ==========================================
echo.

REM Verify
echo Verifying firewall rules:
netsh advfirewall firewall show rule name="FactoryCore*" | find "Rule Name"

echo.
pause
