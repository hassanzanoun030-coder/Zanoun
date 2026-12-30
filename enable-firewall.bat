@echo off
REM Enable firewall rules for FactoryCore
REM This script requires Administrator privileges

echo ============================================
echo FactoryCore Firewall Configuration
echo ============================================

REM Check if running as admin
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo This script requires Administrator privileges.
    echo Please run as Administrator.
    pause
    exit /b 1
)

echo.
echo [1/2] Opening Port 3000 (Electron App)...
netsh advfirewall firewall add rule name="FactoryCore Port 3000" dir=in action=allow protocol=tcp localport=3000 profile=any description="FactoryCore Electron App"

echo.
echo [2/2] Opening Port 5173 (Dev Server)...
netsh advfirewall firewall add rule name="FactoryCore Port 5173" dir=in action=allow protocol=tcp localport=5173 profile=any description="FactoryCore Development Server"

echo.
echo ============================================
echo Firewall configuration completed!
echo ============================================
echo.
pause
