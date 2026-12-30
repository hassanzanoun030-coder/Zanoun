#!/usr/bin/env pwsh
<#
.SYNOPSIS
    FactoryCore Network Sharing Enabler
.DESCRIPTION
    سكريبت تفعيل مشاركة التطبيق عبر الشبكة المحلية
    Script to enable network access to FactoryCore application
.NOTES
    تشغيل: ./Enable-Network-Sharing.ps1
    Run: ./Enable-Network-Sharing.ps1
#>

param(
    [switch]$SkipFirewall,
    [switch]$Silent
)

# ألوان للطباعة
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

function Get-LocalIP {
    $interfaces = [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()
    
    foreach ($interface in $interfaces) {
        if ($interface.NetworkInterfaceType -eq 'Ethernet' -or $interface.NetworkInterfaceType -eq 'Wireless80211') {
            $ipProps = $interface.GetIPProperties()
            foreach ($addr in $ipProps.UnicastAddresses) {
                if ($addr.Address.AddressFamily -eq 'InterNetwork' -and -not $addr.Address.ToString().StartsWith('127.')) {
                    return @{
                        IP = $addr.Address.ToString()
                        InterfaceName = $interface.Name
                        Type = $interface.NetworkInterfaceType
                    }
                }
            }
        }
    }
    
    return $null
}

function Test-AdminPrivileges {
    $currentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object System.Security.Principal.WindowsPrincipal($currentUser)
    return $principal.IsInRole([System.Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Enable-FirewallRules {
    Write-Colored "`n🔥 تكوين جدار الحماية..." -Color Header
    Write-Colored "🔥 Configuring Firewall Rules..." -Color Header
    
    if (-not (Test-AdminPrivileges)) {
        Write-Colored "❌ خطأ: يجب تشغيل البرنامج كمسؤول" -Color Error
        Write-Colored "❌ Error: Admin privileges required" -Color Error
        Write-Colored "   اضغط على الملف بزر الفأرة الأيمن → Run as Administrator" -Color Warning
        return $false
    }
    
    try {
        # فتح المنفذ 3000
        Write-Colored "`n  ⏳ فتح المنفذ 3000 (Electron App)..." -Color Info
        Write-Colored "  ⏳ Opening Port 3000 (Electron App)..." -Color Info
        
        netsh advfirewall firewall add rule `
            name="FactoryCore App (Port 3000)" `
            dir=in `
            action=allow `
            protocol=tcp `
            localport=3000 `
            profile=domain,private,public `
            description="Allow access to FactoryCore Electron App from network" | Out-Null
        
        Write-Colored "  ✅ تم فتح المنفذ 3000" -Color Success
        
        # فتح المنفذ 5173
        Write-Colored "`n  ⏳ فتح المنفذ 5173 (Vite Dev Server)..." -Color Info
        Write-Colored "  ⏳ Opening Port 5173 (Vite Dev Server)..." -Color Info
        
        netsh advfirewall firewall add rule `
            name="FactoryCore Dev Server (Port 5173)" `
            dir=in `
            action=allow `
            protocol=tcp `
            localport=5173 `
            profile=domain,private,public `
            description="Allow access to FactoryCore Dev Server from network" | Out-Null
        
        Write-Colored "  ✅ تم فتح المنفذ 5173" -Color Success
        
        # السماح لـ Node.js
        Write-Colored "`n  ⏳ السماح لـ Node.js..." -Color Info
        Write-Colored "  ⏳ Allowing Node.js..." -Color Info
        
        $nodePath = "C:\Program Files\nodejs\node.exe"
        if (Test-Path $nodePath) {
            netsh advfirewall firewall add rule `
                name="Node.js (npm)" `
                dir=in `
                action=allow `
                program=$nodePath `
                profile=domain,private,public `
                description="Allow Node.js for FactoryCore" | Out-Null
            
            Write-Colored "  ✅ تم السماح لـ Node.js" -Color Success
        } else {
            Write-Colored "  ⚠️  لم يتم العثور على Node.js" -Color Warning
        }
        
        return $true
    }
    catch {
        Write-Colored "  ❌ خطأ في تكوين جدار الحماية: $_" -Color Error
        return $false
    }
}

function Show-NetworkInfo {
    Write-Colored "`n🌐 معلومات الشبكة" -Color Header
    Write-Colored "🌐 Network Information" -Color Header
    
    $ipInfo = Get-LocalIP
    
    if ($ipInfo) {
        Write-Colored "`n  واجهة الشبكة | Network Interface:" -Color Info
        Write-Colored "    • Name: $($ipInfo.InterfaceName)" -Color Info
        Write-Colored "    • Type: $($ipInfo.Type)" -Color Info
        Write-Colored "    • IP Address: $($ipInfo.IP)" -Color Success
        
        Write-Colored "`n  🔗 عناوين الوصول | Access URLs:" -Color Info
        Write-Colored "    • Local:   http://localhost:3000" -Color Info
        Write-Colored "    • Network: http://$($ipInfo.IP):3000" -Color Success
        
        Write-Colored "`n  💡 الأجهزة الأخرى يمكنها الوصول عبر:" -Color Info
        Write-Colored "  💡 Other devices can access via:" -Color Info
        Write-Colored "    → http://$($ipInfo.IP):3000" -Color Success
        
        return $ipInfo.IP
    } else {
        Write-Colored "  ⚠️  لم يتم العثور على اتصال شبكة نشط" -Color Warning
        Write-Colored "  ⚠️  No active network connection found" -Color Warning
        return $null
    }
}

function Test-Connectivity {
    param(
        [string]$IP
    )
    
    if (-not $IP) { return }
    
    Write-Colored "`n🧪 اختبار الاتصال" -Color Header
    Write-Colored "🧪 Testing Connectivity" -Color Header
    
    try {
        $port = 3000
        $tcpClient = New-Object System.Net.Sockets.TcpClient
        $asyncResult = $tcpClient.BeginConnect($IP, $port, $null, $null)
        $wait = $asyncResult.AsyncWaitHandle.WaitOne(1000, $false)
        
        if ($wait) {
            if ($tcpClient.Connected) {
                Write-Colored "  ✅ الخادم يستمع على $($IP):$port" -Color Success
                Write-Colored "  ✅ Server is listening on $($IP):$port" -Color Success
            } else {
                Write-Colored "  ⚠️  لم يتمكن من الاتصال بالخادم" -Color Warning
                Write-Colored "  ⚠️  Could not connect to server" -Color Warning
                Write-Colored "  💡 تأكد من تشغيل التطبيق!" -Color Info
            }
        } else {
            Write-Colored "  ⏱️  انتهت مهلة الاتصال" -Color Warning
            Write-Colored "  💡 تشغيل التطبيق قد يساعد" -Color Info
        }
        
        $tcpClient.Close()
    }
    catch {
        Write-Colored "  ⚠️  خطأ في الاتصال: $_" -Color Warning
    }
}

function Show-Header {
    Write-Colored @"
╔════════════════════════════════════════════════════════════╗
║     FactoryCore - تفعيل المشاركة عبر الشبكة المحلية       ║
║        Enable Network Sharing for FactoryCore             ║
╚════════════════════════════════════════════════════════════╝
"@ -Color Header
}

function Show-Summary {
    Write-Colored @"

✅ تم إكمال الإعداد بنجاح!
✅ Setup completed successfully!

📋 الخطوات التالية | Next Steps:

1️⃣  تشغيل التطبيق | Start the Application:
    PowerShell: npm run dev
    أو / or: npm run start

2️⃣  الوصول من جهاز آخر | Access from Another Device:
    Open Browser: http://YOUR_IP:3000

3️⃣  تبادل المعلومات | Share Information:
    أرسل IP العنوان للجهاز الآخر
    Send the IP address to the other computer

⚠️  تتذكر | Remember:
    • التطبيق يجب أن يكون قيد التشغيل
    • All devices must be on the same network
    • جدار الحماية يجب أن يكون مفتوحاً

📖 للمزيد من المعلومات:
   اقرأ: NETWORK_SHARING_GUIDE.md

"@ -Color Success
}

# البرنامج الرئيسي
function Main {
    Show-Header
    
    if (-not $SkipFirewall) {
        if (-not (Enable-FirewallRules)) {
            Write-Colored "`n❌ فشل في تكوين جدار الحماية" -Color Error
            Write-Colored "❌ Failed to configure firewall" -Color Error
            return
        }
    }
    
    $ip = Show-NetworkInfo
    
    Test-Connectivity -IP $ip
    
    Show-Summary
    
    if (-not $Silent) {
        Write-Host "`nاضغط أي زر للمتابعة... | Press any key to continue..." -ForegroundColor Cyan
        $null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
    }
}

# تشغيل البرنامج
Main
