@echo off
REM This script starts Mailhog container for local email testing
REM Local Email Setup for FactoryCore

echo =========================================
echo  Starting Mailhog Local Email Server
echo =========================================
echo.

REM Check if Docker is running
docker ps > nul 2>&1
if errorlevel 1 (
    echo WARNING: Docker is not running. Attempting to start smtp4dev standalone via PowerShell...
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\start-smtp4dev.ps1"
    if errorlevel 1 (
        echo Failed to start smtp4dev via PowerShell.
        echo Please start Docker Desktop or run smtp4dev manually and try again.
        echo.
        pause
        exit /b 1
    )
    goto :smtp4dev_started
)

REM Stop existing Mailhog container if running
echo Checking for existing Mailhog containers...
for /f "tokens=*" %%i in ('docker ps -q --filter "ancestor=mailhog/mailhog"') do (
    echo Stopping existing Mailhog container...
    docker stop %%i > nul
)

echo.
echo Starting fresh Mailhog container...
docker run -d -p 1025:1025 -p 8025:8025 --name factorycore-mailhog mailhog/mailhog

REM Wait for container to start
timeout /t 2 /nobreak

REM Get container ID
for /f "tokens=*" %%i in ('docker ps -q --filter "ancestor=mailhog/mailhog"') do (
    if not "%%i"=="" (
        echo.
        echo =========================================
        echo  ✓ Mailhog Started Successfully!
        echo =========================================
        echo.
        echo Container ID: %%i
        echo.
        echo Email Services:
        echo  • SMTP: localhost:1025 (No authentication)
        echo  • Web UI: http://localhost:8025
        echo.
        echo IMPORTANT:
        echo 1. Open the app and go to Email Settings
        echo 2. Enable "Local Mode"
        echo 3. Enter SMTP Host: localhost
        echo 4. Enter SMTP Port: 1025
        echo 5. Click "Verify" to test
        echo.
        echo To view emails, open: http://localhost:8025
        echo.
        echo Leave this window open while using the app.
        echo Press Ctrl+C to stop Mailhog (then close this window)
        echo.
        docker logs -f %%i
        goto :end
    )
)

echo ERROR: Failed to start Mailhog container!
pause
exit /b 1

:end

:smtp4dev_started
echo.
echo =========================================
echo  ✓ smtp4dev started as a local SMTP server
echo =========================================
echo.
echo Email Services:
echo  • SMTP: localhost:1025 (No authentication)
echo  • Web UI: http://localhost:8025
echo.
echo To view emails, open: http://localhost:8025
echo.
pause
