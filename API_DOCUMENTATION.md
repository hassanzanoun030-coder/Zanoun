# 📚 توثيق API للنظام

## قائمة نقاط النهاية

### 1. صحة النظام

#### `/api/health` - فحص صحة الخادم
```
GET /api/health HTTP/1.1
Host: localhost:3001

Response (200 OK):
{
  "status": "healthy",
  "uptime": 3600,
  "timestamp": "2024-01-18T10:30:00Z"
}
```

**الاستخدام:** اكتشاف السيرفر التلقائي

---

### 2. معلومات السيرفر

#### `/api/server-info` - احصل على معلومات السيرفر
```
GET /api/server-info HTTP/1.1
Host: localhost:3001

Response (200 OK):
{
  "name": "Zanoun Server",
  "version": "1.1.1",
  "ip": "192.168.1.100",
  "port": 3001,
  "hostname": "SERVER-PC",
  "platform": "win32",
  "uptime": 3600,
  "memory": {
    "total": 8589934592,
    "free": 2147483648,
    "used": 6442450944
  },
  "cpu": {
    "cores": 4,
    "model": "Intel Core i7"
  },
  "database": {
    "connected": true,
    "status": "operational"
  },
  "features": {
    "backups": true,
    "autoUpdate": true,
    "licenseManagement": true,
    "backup": true
  },
  "timestamp": "2024-01-18T10:30:00Z"
}
```

**الاستخدام:** واجهة إدارة السيرفر، معلومات النظام

---

### 3. التحديثات

#### `/api/updates/check` - فحص التحديثات
```
GET /api/updates/check HTTP/1.1
Host: SERVER_IP:3001

Response (200 OK):
{
  "currentVersion": "1.1.1",
  "latestVersion": "1.2.0",
  "isUpdateAvailable": true,
  "updateInfo": {
    "version": "1.2.0",
    "releaseDate": "2024-01-15T00:00:00Z",
    "changelog": "- تحسينات الأداء\n- إصلاح الأخطاء",
    "downloadUrl": "http://SERVER_IP:3001/api/updates/download/1.2.0",
    "fileSize": 262144000,
    "checksum": "abc123def456"
  }
}
```

**الاستخدام:** التحديثات التلقائية

---

#### `/api/updates/download/:version` - حمّل التحديث
```
GET /api/updates/download/1.2.0 HTTP/1.1
Host: SERVER_IP:3001

Response (200 OK):
[Binary content - EXE file]

Headers:
Content-Type: application/octet-stream
Content-Length: 262144000
Content-Disposition: attachment; filename="Zanoun-1.2.0.exe"
```

**الاستخدام:** تحميل ملفات التحديث

---

### 4. قاعدة البيانات

#### `/api/database/status` - حالة قاعدة البيانات
```
GET /api/database/status HTTP/1.1
Host: localhost:3001

Response (200 OK):
{
  "connected": true,
  "status": "operational",
  "backupStatus": {
    "lastBackup": "2024-01-18T02:00:00Z",
    "nextBackup": "2024-01-19T02:00:00Z",
    "backupCount": 15
  }
}
```

**الاستخدام:** مراقبة قاعدة البيانات

---

### 5. إحصائيات النظام

#### `/api/system/stats` - احصل على إحصائيات النظام
```
GET /api/system/stats HTTP/1.1
Host: localhost:3001

Response (200 OK):
{
  "cpu": {
    "usage": 0.25
  },
  "memory": {
    "heapUsed": 1073741824,
    "heapTotal": 2147483648,
    "external": 536870912,
    "rss": 2684354560
  },
  "uptime": 3600,
  "connections": {
    "activeClients": 5
  }
}
```

**الاستخدام:** مراقبة الأداء

---

### 6. السجلات

#### `/api/logs` - احصل على السجلات
```
GET /api/logs HTTP/1.1
Host: localhost:3001

Response (200 OK):
{
  "main-errors.log": "[2024-01-18T10:00:00Z] Server started...",
  "renderer-errors.log": "[2024-01-18T10:05:00Z] Renderer initialized..."
}
```

**الاستخدام:** استكشاف الأخطاء

---

#### `/api/logs/reset` - أعد تعيين السجلات
```
POST /api/logs/reset HTTP/1.1
Host: localhost:3001
Content-Length: 0

Response (200 OK):
{
  "success": true,
  "message": "Logs reset successfully"
}
```

**الاستخدام:** تنظيف السجلات

---

### 7. الترخيص

#### `/api/license/info` - معلومات الترخيص
```
GET /api/license/info HTTP/1.1
Host: localhost:3001

Response (200 OK):
{
  "licensed": true,
  "licensee": "Zanoun Systems",
  "expirationDate": "2025-01-18T00:00:00Z",
  "features": [
    "Database Management",
    "API Access",
    "Backup Services",
    "Auto Updates",
    "Client Licensing"
  ]
}
```

**الاستخدام:** التحقق من الترخيص

---

### 8. العميل

#### `/api/client/ping` - اختبر الاتصال
```
POST /api/client/ping HTTP/1.1
Host: SERVER_IP:3001
Content-Type: application/json

Request Body:
{
  "clientId": "client-unique-id",
  "clientVersion": "1.1.1"
}

Response (200 OK):
{
  "success": true,
  "serverTime": "2024-01-18T10:30:00Z",
  "clientIP": "192.168.1.101"
}
```

**الاستخدام:** اختبار الاتصال

---

## رموز حالة HTTP

| الكود | المعنى | الإجراء |
|------|--------|--------|
| 200 | نجح | متابعة العملية |
| 400 | طلب سيء | تحقق من المعاملات |
| 401 | غير مصرح | التحقق من المفتاح |
| 404 | غير موجود | تحقق من المسار |
| 500 | خطأ الخادم | تحقق من السجلات |
| 503 | الخدمة غير متاحة | أعد بدء الخادم |

---

## أمثلة استخدام

### استخدام cURL:

```bash
# فحص الصحة
curl http://localhost:3001/api/health

# احصل على معلومات السيرفر
curl http://localhost:3001/api/server-info

# فحص التحديثات
curl http://192.168.1.100:3001/api/updates/check

# احصل على حالة قاعدة البيانات
curl http://localhost:3001/api/database/status

# حمّل السجلات
curl http://localhost:3001/api/logs

# أعد تعيين السجلات
curl -X POST http://localhost:3001/api/logs/reset
```

### استخدام Python:

```python
import requests

# فحص الصحة
response = requests.get('http://localhost:3001/api/health')
print(response.json())

# احصل على معلومات السيرفر
response = requests.get('http://localhost:3001/api/server-info')
server_info = response.json()
print(f"Server IP: {server_info['ip']}")
print(f"Version: {server_info['version']}")

# فحص التحديثات
response = requests.get('http://192.168.1.100:3001/api/updates/check')
updates = response.json()
if updates['isUpdateAvailable']:
    print(f"Update available: {updates['latestVersion']}")
```

### استخدام JavaScript:

```javascript
// فحص الصحة
fetch('http://localhost:3001/api/health')
  .then(r => r.json())
  .then(data => console.log(data))
  .catch(err => console.error(err));

// احصل على معلومات السيرفر
async function getServerInfo() {
  const response = await fetch('http://localhost:3001/api/server-info');
  const info = await response.json();
  console.log(`Server: ${info.ip}:${info.port}`);
  return info;
}

// فحص التحديثات
async function checkUpdates() {
  const response = await fetch('http://192.168.1.100:3001/api/updates/check');
  const data = await response.json();
  if (data.isUpdateAvailable) {
    console.log(`Update available: ${data.latestVersion}`);
  }
}
```

### استخدام PowerShell:

```powershell
# فحص الصحة
$response = Invoke-RestMethod -Uri "http://localhost:3001/api/health"
$response | Format-Table

# احصل على معلومات السيرفر
$response = Invoke-RestMethod -Uri "http://localhost:3001/api/server-info"
Write-Host "Server IP: $($response.ip)"
Write-Host "Version: $($response.version)"

# فحص التحديثات
$response = Invoke-RestMethod -Uri "http://192.168.1.100:3001/api/updates/check"
if ($response.isUpdateAvailable) {
    Write-Host "Update available: $($response.latestVersion)"
}

# احصل على السجلات
$response = Invoke-RestMethod -Uri "http://localhost:3001/api/logs"
$response | Out-String
```

---

## رؤوس HTTP الموصى بها

```
Host: SERVER_IP:3001
Content-Type: application/json
Accept: application/json
User-Agent: Zanoun-Client/1.1.1
X-Client-Version: 1.1.1
X-Request-ID: unique-request-id
```

---

## معاملات الاستعلام (Query Parameters)

### مثال: الحصول على آخر N سطر من السجلات

```
GET /api/logs?lines=50
```

### مثال: فحص تحديثات قناة معينة

```
GET /api/updates/check?channel=stable
```

---

## معدلات الحد

| النقطة | الحد الأقصى | الفاصل الزمني |
|---------|-----------|----------|
| `/api/health` | 100 | دقيقة |
| `/api/server-info` | 50 | دقيقة |
| `/api/updates/check` | 10 | ساعة |
| `/api/logs` | 20 | ساعة |

---

## نصائح الأمان

1. ✅ استخدم HTTPS في الإنتاج
2. ✅ أضف المصادقة للعمليات الحساسة
3. ✅ حدّ من معدل الطلبات
4. ✅ فعّل جدار الناري
5. ✅ لا تشارك بيانات حساسة في السجلات

---

## استكشاف الأخطاء

### إذا كانت الاستجابة بطيئة:
```
1. تحقق من CPU والذاكرة: /api/system/stats
2. افحص الاتصالات: netstat -an
3. أعد بدء الخدمة: net stop ZanounServer && net start ZanounServer
```

### إذا حصل على خطأ 500:
```
1. اعرض السجلات: /api/logs
2. تحقق من قاعدة البيانات: /api/database/status
3. أعد بدء الخدمة
```

### إذا لم تتصل:
```
1. تحقق من الشبكة: ping SERVER_IP
2. تحقق من المنفذ: Test-NetConnection -ComputerName SERVER_IP -Port 3001
3. تحقق من جدار الناري
```

---

**آخر تحديث:** 18/07/2026
