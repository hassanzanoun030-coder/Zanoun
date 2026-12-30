@echo off
REM Script to remove network access from Windows Firewall for FactoryCore
REM Run this if you want to revoke network access

setlocal enabledelayedexpansion

echo =========================================
echo  FactoryCore - Remove Network Access
echo =========================================
echo.
echo This script will close ports 3000 and 5173
echo.

REM Check if running as Administrator
net session >nul 2>&1
if %errorlevel% == 0 (
    echo [OK] Running as Administrator
    echo.
) else (
    echo [ERROR] This script requires Administrator privileges!
    echo.
    echo Please right-click this file and select "Run as Administrator"
    echo.
    pause
    exit /b 1
)

echo Removing Firewall rules...
echo.

REM Remove port 3000
echo [1/3] Closing port 3000...
netsh advfirewall firewall delete rule name="FactoryCore App (Port 3000)" >nul 2>&1
if %errorlevel% == 0 (
    echo [OK] Port 3000 closed
) else (
    echo [INFO] Port 3000 rule not found
)

echo.

REM Remove port 5173
echo [2/3] Closing port 5173...
netsh advfirewall firewall delete rule name="FactoryCore Dev Server (Port 5173)" >nul 2>&1
if %errorlevel% == 0 (
    echo [OK] Port 5173 closed
) else (
    echo [INFO] Port 5173 rule not found
)

echo.

REM Remove Node.js rule
echo [3/3] Removing Node.js rule...
netsh advfirewall firewall delete rule name="Node.js (npm)" >nul 2>&1
if %errorlevel% == 0 (
    echo [OK] Node.js rule removed
) else (
    echo [INFO] Node.js rule not found
)

echo.
echo =========================================
echo  Network Access Revoked!
echo =========================================
echo.
echo FactoryCore ports are now closed.
echo Other computers cannot access the application.
echo.
pause
