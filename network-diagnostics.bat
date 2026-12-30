@echo off
REM Diagnostic tool for network connectivity and firewall issues

echo.
echo ╔════════════════════════════════════════════════════════════╗
echo ║         FactoryCore Network Diagnostics Tool             ║
echo ╚════════════════════════════════════════════════════════════╝
echo.

echo [1/5] Getting Network Information...
echo.

REM Get IP Address
for /f "delims=" %%a in ('powershell -Command "Get-NetIPAddress -AddressFamily IPv4 | Where-Object {$_.InterfaceAlias -notmatch \"Virtual|Loopback|vEthernet\"} | Select-Object -First 1 -ExpandProperty IPAddress"') do (
    set "LOCAL_IP=%%a"
)

if not defined LOCAL_IP (
    set "LOCAL_IP=127.0.0.1"
)

REM Get Hostname
for /f "delims=" %%a in ('hostname') do (
    set "HOSTNAME=%%a"
)

REM Get Default Gateway
for /f "tokens=2" %%a in ('ipconfig ^| find /i "gateway"') do (
    set "GATEWAY=%%a"
)

echo ✓ Network Information Retrieved:
echo   • Computer Name: %HOSTNAME%
echo   • Local IP: %LOCAL_IP%
echo   • Gateway: %GATEWAY%
echo.

echo [2/5] Checking Open Ports...
echo.

netstat -ano | find ":3000" > nul
if %errorlevel% == 0 (
    echo ✓ Port 3000 is LISTENING
) else (
    echo ✗ Port 3000 is NOT listening (app not running?)
)

netstat -ano | find ":5173" > nul
if %errorlevel% == 0 (
    echo ✓ Port 5173 is LISTENING
) else (
    echo ✗ Port 5173 is NOT listening (dev server not running?)
)

echo.
echo [3/5] Checking Firewall Rules...
echo.

netsh advfirewall firewall show rule name="FactoryCore App (Port 3000)" > nul 2>&1
if %errorlevel% == 0 (
    echo ✓ Firewall rule for Port 3000 exists
) else (
    echo ✗ Firewall rule for Port 3000 NOT found
    echo   Run: allow-network-access.bat (as Administrator)
)

netsh advfirewall firewall show rule name="FactoryCore Dev Server (Port 5173)" > nul 2>&1
if %errorlevel% == 0 (
    echo ✓ Firewall rule for Port 5173 exists
) else (
    echo ✗ Firewall rule for Port 5173 NOT found
    echo   Run: allow-network-access.bat (as Administrator)
)

echo.
echo [4/5] Connectivity Test...
echo.

echo Test 1: Localhost Connection
curl -s http://localhost:3000 > nul 2>&1
if %errorlevel% == 0 (
    echo ✓ http://localhost:3000 is accessible
) else (
    echo ✗ http://localhost:3000 is not accessible (app not running?)
)

echo.
echo Test 2: Network IP Connection
curl -s http://%LOCAL_IP%:3000 > nul 2>&1
if %errorlevel% == 0 (
    echo ✓ http://%LOCAL_IP%:3000 is accessible
) else (
    echo ✗ http://%LOCAL_IP%:3000 is not accessible
    echo   Check if all devices are on same network
)

echo.
echo [5/5] Summary and Recommendations...
echo.
echo ═══════════════════════════════════════════════════════════
echo.
echo 📍 Your Network Details:
echo    Computer: %HOSTNAME%
echo    Local IP: %LOCAL_IP%
echo    Share this URL with others: http://%LOCAL_IP%:3000
echo.
echo 🔍 Quick Checklist:
echo    ☐ Run allow-network-access.bat (as Admin)
echo    ☐ Run start-dev.bat to start the app
echo    ☐ Verify ports 3000 and 5173 are listening
echo    ☐ Verify firewall rules exist
echo    ☐ Check other computers can access http://%LOCAL_IP%:3000
echo.
echo 🔧 If something is wrong:
echo    1. Run allow-network-access.bat again
echo    2. Restart start-dev.bat
echo    3. Restart your computer
echo    4. Check Windows Firewall settings manually
echo.
echo 📚 For more help:
echo    Read: NETWORK_ACCESS_GUIDE.md
echo    Read: QUICK_START_NETWORK.md
echo.
echo ═══════════════════════════════════════════════════════════
echo.

pause
