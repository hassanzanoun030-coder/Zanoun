#!/usr/bin/env pwsh
<#
.SYNOPSIS
    FactoryCore Network Diagnostics Tool
.DESCRIPTION
    أداة تشخيص الشبكة لـ FactoryCore
    Diagnose network connectivity and firewall issues
#>

param(
    [switch]$Detailed,
    [switch]$TestConnectivity
)

$Colors = @{
    Success = 'Green'
    Error = 'Red'
    Warning = 'Yellow'
    Info = 'Cyan'
    Header = 'Magenta'
}

function Write-Colored {
    param(
        [string]$Text,
        [ValidateSet('Success', 'Error', 'Warning', 'Info', 'Header')]
        [string]$Color = 'Info'
    )
    Write-Host $Text -ForegroundColor $Colors[$Color]
}

function Show-Header {
    Write-Colored @"
╔════════════════════════════════════════════════════════════╗
║        FactoryCore - Network Diagnostics Tool             ║
║            تشخيص مشاكل الشبكة                              ║
╚════════════════════════════════════════════════════════════╝
"@ -Color Header
}

function Test-AdminPrivileges {
    $currentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object System.Security.Principal.WindowsPrincipal($currentUser)
    return $principal.IsInRole([System.Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Get-LocalIPInfo {
    Write-Colored "`n🔍 1. فحص الشبكة المحلية | Local Network Check:" -Color Header
    
    $interfaces = [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()
    $found = $false
    
    foreach ($interface in $interfaces) {
        if ($interface.OperationalStatus -eq 'Up') {
            $ipProps = $interface.GetIPProperties()
            foreach ($addr in $ipProps.UnicastAddresses) {
                if ($addr.Address.AddressFamily -eq 'InterNetwork') {
                    $ip = $addr.Address.ToString()
                    $found = $true
                    
                    if ($ip.StartsWith('127.')) {
                        Write-Colored "  ⚠️  Localhost: $ip" -Color Warning
                    } else {
                        Write-Colored "  ✅ $($interface.Name): $ip" -Color Success
                    }
                }
            }
        }
    }
    
    if (-not $found) {
        Write-Colored "  ❌ لم يتم العثور على اتصال شبكة نشط" -Color Error
    }
}

function Test-Ports {
    Write-Colored "`n🔍 2. فحص المنافذ | Port Status:" -Color Header
    
    $ports = @(
        @{ Port = 3000; Service = "FactoryCore App"; Protocol = "tcp" }
        @{ Port = 5173; Service = "Vite Dev Server"; Protocol = "tcp" }
    )
    
    foreach ($portConfig in $ports) {
        try {
            $listening = netstat -ano | Select-String ":$($portConfig.Port)" | Select-String "LISTENING"
            if ($listening) {
                Write-Colored "  ✅ Port $($portConfig.Port) ($($portConfig.Service)): LISTENING" -Color Success
            } else {
                Write-Colored "  ⚠️  Port $($portConfig.Port) ($($portConfig.Service)): NOT LISTENING" -Color Warning
            }
        }
        catch {
            Write-Colored "  ❌ خطأ في فحص المنفذ $($portConfig.Port): $_" -Color Error
        }
    }
}

function Test-Firewall {
    Write-Colored "`n🔍 3. فحص جدار الحماية | Firewall Rules:" -Color Header
    
    if (-not (Test-AdminPrivileges)) {
        Write-Colored "  ⚠️  تحتاج صلاحيات المسؤول لرؤية قواعد جدار الحماية" -Color Warning
        Write-Colored "  ⚠️  Admin privileges required to check firewall rules" -Color Warning
        return
    }
    
    try {
        $rules = netsh advfirewall firewall show rule name="FactoryCore*"
        if ($rules -and $rules.Count -gt 0) {
            Write-Colored "  ✅ FactoryCore firewall rules found:" -Color Success
            $rules | ForEach-Object { Write-Colored "     $_" -Color Info }
        } else {
            Write-Colored "  ⚠️  No FactoryCore firewall rules found" -Color Warning
            Write-Colored "     Run: Enable-Network-Sharing.ps1" -Color Info
        }
    }
    catch {
        Write-Colored "  ❌ خطأ في فحص جدار الحماية: $_" -Color Error
    }
}

function Test-DNSResolution {
    Write-Colored "`n🔍 4. فحص الـ DNS | DNS Resolution:" -Color Header
    
    $hostname = [System.Net.Dns]::GetHostName()
    Write-Colored "  Computer Name: $hostname" -Color Info
    
    try {
        $ipHostEntry = [System.Net.Dns]::GetHostEntry($hostname)
        Write-Colored "  ✅ Hostname resolves to:" -Color Success
        $ipHostEntry.AddressList | ForEach-Object {
            if ($_.AddressFamily -eq 'InterNetwork') {
                Write-Colored "     $_" -Color Success
            }
        }
    }
    catch {
        Write-Colored "  ❌ DNS resolution error: $_" -Color Error
    }
}

function Test-Processes {
    Write-Colored "`n🔍 5. فحص العمليات | Running Processes:" -Color Header
    
    $processes = @(
        @{ Name = "node"; Display = "Node.js" }
        @{ Name = "electron"; Display = "Electron" }
        @{ Name = "npm"; Display = "npm" }
    )
    
    foreach ($proc in $processes) {
        $found = Get-Process -Name $proc.Name -ErrorAction SilentlyContinue
        if ($found) {
            Write-Colored "  ✅ $($proc.Display) is running (PID: $($found.Id))" -Color Success
        } else {
            Write-Colored "  ⚠️  $($proc.Display) is not running" -Color Warning
        }
    }
}

function Test-Connectivity {
    param(
        [string]$IP = "localhost",
        [int]$Port = 3000
    )
    
    Write-Colored "`n🔍 6. اختبار الاتصال | Connectivity Test:" -Color Header
    Write-Colored "  Testing: $IP`:$Port" -Color Info
    
    try {
        $tcpClient = New-Object System.Net.Sockets.TcpClient
        $asyncResult = $tcpClient.BeginConnect($IP, $Port, $null, $null)
        $wait = $asyncResult.AsyncWaitHandle.WaitOne(2000, $false)
        
        if ($wait -and $tcpClient.Connected) {
            Write-Colored "  ✅ Successfully connected to $IP`:$Port" -Color Success
        } else {
            Write-Colored "  ❌ Could not connect to $IP`:$Port" -Color Error
            Write-Colored "     • Make sure the application is running" -Color Warning
            Write-Colored "     • تأكد من تشغيل التطبيق" -Color Warning
        }
        
        $tcpClient.Close()
    }
    catch {
        Write-Colored "  ❌ Connection error: $_" -Color Error
    }
}

function Test-EnvironmentVariables {
    Write-Colored "`n🔍 7. فحص متغيرات البيئة | Environment Variables:" -Color Header
    
    $envVars = @(
        "PORT"
        "NODE_ENV"
        "FACTORYCORE_DATA_DIR"
    )
    
    foreach ($var in $envVars) {
        $value = [System.Environment]::GetEnvironmentVariable($var)
        if ($value) {
            Write-Colored "  ✅ $var = $value" -Color Success
        } else {
            Write-Colored "  ⚠️  $var is not set" -Color Warning
        }
    }
}

function Show-Recommendations {
    Write-Colored "`n💡 التوصيات | Recommendations:" -Color Header
    Write-Colored @"
1. تأكد من جدار الحماية:
   → Run: Enable-Network-Sharing.ps1 -as Administrator

2. تأكد من تشغيل التطبيق:
   → npm run start
   → or: npm run dev

3. تحقق من IP عنوانك:
   → npm run network-info

4. اختبر من جهاز آخر:
   → Open: http://YOUR_IP:3000

5. إذا استمرت المشاكل:
   → اقرأ: NETWORK_SHARING_GUIDE.md
   → Read: NETWORK_SHARING_GUIDE.md
"@ -Color Info
}

function Main {
    Show-Header
    
    Get-LocalIPInfo
    Test-Ports
    Test-Firewall
    Test-DNSResolution
    Test-Processes
    Test-Connectivity
    Test-EnvironmentVariables
    
    Show-Recommendations
    
    Write-Colored "`n✅ تشخيص مكتمل | Diagnostics Complete" -Color Success
    
    Write-Host "`nاضغط أي زر للإغلاق... | Press any key to close..." -ForegroundColor Cyan
    $null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
}

Main
