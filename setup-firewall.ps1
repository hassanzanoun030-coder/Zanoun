# FactoryCore Firewall Configuration Script

function Test-IsAdmin {
    $currentUser = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($currentUser)
    return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

if (-not (Test-IsAdmin)) {
    Write-Host "Attempting to run as Administrator..." -ForegroundColor Yellow
    Start-Process -FilePath powershell.exe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`"" -Verb RunAs -Wait
    exit 0
}

Write-Host "Running as Administrator" -ForegroundColor Green
Write-Host ""

# Port 3000
Write-Host "[1/2] Configuring Port 3000..." -ForegroundColor Cyan
try {
    $rule3000Exists = netsh advfirewall firewall show rule name="FactoryCore Port 3000" 2>$null
    if ($rule3000Exists) {
        netsh advfirewall firewall delete rule name="FactoryCore Port 3000" >$null 2>&1
    }
    netsh advfirewall firewall add rule name="FactoryCore Port 3000" dir=in action=allow protocol=tcp localport=3000 profile=any description="FactoryCore App" >$null 2>&1
    Write-Host "✓ Port 3000 configured" -ForegroundColor Green
} catch {
    Write-Host "✗ Failed to configure Port 3000: $_" -ForegroundColor Red
}

Write-Host ""

# Port 5173
Write-Host "[2/2] Configuring Port 5173..." -ForegroundColor Cyan
try {
    $rule5173Exists = netsh advfirewall firewall show rule name="FactoryCore Port 5173" 2>$null
    if ($rule5173Exists) {
        netsh advfirewall firewall delete rule name="FactoryCore Port 5173" >$null 2>&1
    }
    netsh advfirewall firewall add rule name="FactoryCore Port 5173" dir=in action=allow protocol=tcp localport=5173 profile=any description="FactoryCore Dev Server" >$null 2>&1
    Write-Host "✓ Port 5173 configured" -ForegroundColor Green
} catch {
    Write-Host "✗ Failed to configure Port 5173: $_" -ForegroundColor Red
}

Write-Host ""
Write-Host "="*50 -ForegroundColor Cyan
Write-Host "Firewall configuration complete!" -ForegroundColor Green
Write-Host "="*50 -ForegroundColor Cyan
Write-Host ""
Write-Host "You can now:"
Write-Host "1. Access the app from other devices using your IP address" -ForegroundColor White
Write-Host "2. Use it for network collaboration" -ForegroundColor White
Write-Host "3. Enable remote connections" -ForegroundColor White
Write-Host ""
