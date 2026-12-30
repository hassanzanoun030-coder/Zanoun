# 🔧 دليل استكشاف الأخطاء والصيانة

## جدول سريع للمشاكل

| المشكلة | الأعراض | الحل |
|--------|--------|------|
| عدم اكتشاف السيرفر | العميل يتحول للأحمر | تحقق من IP والشبكة |
| قاعدة البيانات معطوبة | السيرفر لا يبدأ | أعد تثبيت |
| التحديث فشل | الملفات قديمة | افتح المنفذ 3001 |
| الخدمة لا تبدأ | خطأ Windows Service | شغّل كـ Admin |

---

## المشاكل التفصيلية

### 1. العميل لا يجد السيرفر

#### الأعراض:
```
"جاري البحث عن السيرفر..."
↓
"تعذر الاتصال بالخادم"
```

#### التشخيص:

```powershell
# 1. تحقق من أن السيرفر يعمل
Test-NetConnection -ComputerName SERVER_IP -Port 3001

# 2. اختبر الاتصال المباشر
curl http://SERVER_IP:3001/api/health

# 3. تحقق من عنوان IP العميل
ipconfig

# 4. تحقق من أن الأجهزة على نفس الشبكة
# يجب أن يكون الجزء الأول من IP متطابق
# مثال: 192.168.1.100 و 192.168.1.101 ✓
# لكن 192.168.1.100 و 192.168.2.100 ✗
```

#### الحلول:

```powershell
# الحل 1: افتح جدار الناري على السيرفر
netsh advfirewall firewall add rule name="Zanoun Server" `
  dir=in action=allow protocol=tcp localport=3001

# الحل 2: تحقق من أن الخدمة تعمل
sc query ZanounServer

# الحل 3: أعد بدء الخدمة
net stop ZanounServer
net start ZanounServer

# الحل 4: تحقق من السجلات
Get-Content "C:\Program Files\Zanoun\main-errors.log" -Tail 20
```

---

### 2. قاعدة البيانات غير متصلة

#### الأعراض:
```
API تعيد خطأ 500
قاعدة البيانات تعرض "غير متصلة"
```

#### التشخيص:

```powershell
# 1. تحقق من حالة الخدمة
sc query ZanounServer

# 2. تحقق من ملف السجل
Get-Content "C:\Program Files\Zanoun\renderer-errors.log" -Tail 50

# 3. فحص عمليات البيانات
Get-Process node
```

#### الحلول:

```powershell
# الحل 1: أعد بدء الخدمة
Restart-Service ZanounServer -Force

# الحل 2: أعد بدء الجهاز
Restart-Computer

# الحل 3: إذا استمرت المشكلة، أعد التثبيت
# 1. احفظ البيانات
# 2. احذف الخدمة: sc delete ZanounServer
# 3. أعد تثبيت السيرفر
```

---

### 3. التحديثات التلقائية لا تعمل

#### الأعراض:
```
التطبيق يقول "أحدث إصدار"
لكن هناك نسخة جديدة متاحة
```

#### التشخيص:

```powershell
# 1. تحقق من فحص التحديثات
curl http://SERVER_IP:3001/api/updates/check

# 2. تحقق من وجود ملفات التحديث
Get-ChildItem "C:\Program Files\Zanoun\updates\"

# 3. تحقق من السجلات
Get-Content "C:\Users\USERNAME\AppData\Local\Zanoun\renderer-errors.log" -Tail 20
```

#### الحلول:

```powershell
# الحل 1: امسح الذاكرة المؤقتة
Remove-Item "C:\Users\USERNAME\AppData\Local\Zanoun\update-cache" -Force -Recurse

# الحل 2: تحقق من الاتصال بالإنترنت
Test-Connection 8.8.8.8

# الحل 3: فعّل التحديثات يدوياً
# في الواجهة: Settings → Auto Updates → Check Now
```

---

### 4. السيرفر يستهلك موارد كثيرة

#### الأعراض:
```
استخدام CPU: > 50%
استخدام RAM: > 80%
التطبيقات الأخرى بطيئة
```

#### التشخيص:

```powershell
# 1. فحص استخدام الموارد
Get-Process node | Select ProcessName, CPU, Memory

# 2. عدد الاتصالات المفتوحة
netstat -an | grep 3001 | Measure-Object

# 3. حجم قاعدة البيانات
(Get-Item "C:\Program Files\Zanoun\data\*").Length | Measure-Object -Sum
```

#### الحلول:

```powershell
# الحل 1: أعد بدء الخدمة (مؤقت)
net stop ZanounServer
net start ZanounServer

# الحل 2: اختبر قاعدة البيانات
curl http://localhost:3001/api/database/status

# الحل 3: نظف السجلات القديمة
Remove-Item "C:\Program Files\Zanoun\*-errors.log"

# الحل 4: إذا استمرت، قد تحتاج المزيد من RAM أو SSD
```

---

### 5. الخدمة تفشل عند بدء التشغيل

#### الأعراض:
```
Windows Service Error
ZanounServer failed to start
Event ID: 1000
```

#### التشخيص:

```powershell
# 1. تحقق من حالة الخدمة التفصيلية
Get-Service ZanounServer

# 2. اعرض آخر 100 سطر من السجل
wevtutil qe System /q:"Event[System[EventID=1000]]" /f:text | head -100

# 3. تحقق من صلاحيات المجلد
icacls "C:\Program Files\Zanoun"
```

#### الحلول:

```powershell
# الحل 1: شغّل PowerShell كـ Admin وأعد التثبيت
net stop ZanounServer
sc delete ZanounServer
# ثم أعد تشغيل الـ Setup

# الحل 2: تحقق من جدار الناري
netsh advfirewall firewall show rule name="Zanoun Server"

# الحل 3: أعد بدء Windows
Restart-Computer -Force
```

---

### 6. شاشة التحميل معلقة على العميل

#### الأعراض:
```
"جاري البحث عن السيرفر..."
(لا يتغير لمدة أكثر من 10 ثوان)
```

#### التشخيص:

```powershell
# 1. تحقق من الاتصال بالشبكة
ipconfig /all

# 2. فحص البث على المنفذ
netstat -an | findstr 3001

# 3. اختبر من جهاز آخر
Test-NetConnection -ComputerName SERVER_IP -Port 3001
```

#### الحلول:

```powershell
# الحل 1: تحقق من جدار الناري على العميل
netsh advfirewall firewall show rule name="all" | grep "Zanoun"

# الحل 2: أعد تشغيل Network Adapter
ipconfig /release
ipconfig /renew

# الحل 3: جرّب تشغيل كـ Administrator
# انقر بيمين على Zanoun → Run as Administrator
```

---

## الأوامر المفيدة

### معلومات النظام:

```powershell
# معلومات السيرفر
curl http://localhost:3001/api/server-info

# حالة قاعدة البيانات
curl http://localhost:3001/api/database/status

# إحصائيات النظام
curl http://localhost:3001/api/system/stats

# السجلات
curl http://localhost:3001/api/logs
```

### إدارة الخدمات:

```powershell
# ابدأ الخدمة
net start ZanounServer

# أوقف الخدمة
net stop ZanounServer

# أعد بدء الخدمة
net stop ZanounServer && net start ZanounServer

# حذف الخدمة
sc delete ZanounServer

# فحص حالة الخدمة
sc query ZanounServer
```

### تنظيف النظام:

```powershell
# امسح السجلات
Remove-Item "C:\Program Files\Zanoun\*-errors.log" -Force

# امسح الذاكرة المؤقتة
Remove-Item "C:\Users\USERNAME\AppData\Local\Zanoun\*" -Recurse -Force

# امسح ملفات التحديث المؤقتة
Remove-Item "C:\Users\USERNAME\AppData\Local\Temp\zanoun-updates\*" -Force
```

---

## نصائح للأداء الأفضل

### على السيرفر:
1. ✅ استخدم SSD بدلاً من HDD
2. ✅ تأكد من توفر 4 GB RAM على الأقل
3. ✅ عيّن أولويات الخدمة إلى "عالية"
4. ✅ افتح المنفذ 3001 فقط على الشبكة الداخلية
5. ✅ استخدم UPS لحماية من انقطاع التيار

### على العميل:
1. ✅ استخدم نسخة محمول على الأجهزة المتنقلة
2. ✅ حدّث التطبيق بانتظام
3. ✅ نظف السجلات شهرياً
4. ✅ استخدم نسخة x64 على الأنظمة الحديثة
5. ✅ تجنب تشغيل نسخ متعددة من التطبيق

---

## النسخ الاحتياطية

### النسخ الاحتياطي التلقائي:

```
السيرفر ينسخ قاعدة البيانات تلقائياً كل:
- يومياً في الساعة 2 صباحاً
- أسبوعياً يوم الأحد الساعة 3 صباحاً
- شهرياً في اليوم الأول الساعة 4 صباحاً
```

### النسخ الاحتياطي اليدوي:

```powershell
# 1. قف الخدمة
net stop ZanounServer

# 2. انسخ مجلد البيانات
Copy-Item "C:\Program Files\Zanoun\data" `
  -Destination "D:\Backups\Zanoun-$(Get-Date -Format 'yyyy-MM-dd')" `
  -Recurse

# 3. ابدأ الخدمة
net start ZanounServer
```

---

## استرجاع من النسخة الاحتياطية

```powershell
# 1. قف الخدمة
net stop ZanounServer

# 2. احذف البيانات الحالية
Remove-Item "C:\Program Files\Zanoun\data" -Recurse -Force

# 3. انسخ من النسخة الاحتياطية
Copy-Item "D:\Backups\Zanoun-2024-01-15\data" `
  -Destination "C:\Program Files\Zanoun\" `
  -Recurse

# 4. ابدأ الخدمة
net start ZanounServer

# 5. تحقق من السجلات
Get-Content "C:\Program Files\Zanoun\renderer-errors.log" -Tail 20
```

---

## الاتصال بالدعم

عند الاتصال بالدعم، أرسل:

1. **ملف السجل:**
   - `main-errors.log`
   - `renderer-errors.log`

2. **معلومات النظام:**
   ```powershell
   systeminfo > system-info.txt
   ipconfig /all > network-info.txt
   ```

3. **قائمة بالمشاكل:**
   - متى بدأت المشكلة؟
   - ماذا حاولت؟
   - ما هو الخطأ بالضبط؟

4. **الاتصال:**
   - 📧 support@zanoun.systems
   - 🌐 www.zanoun.systems
   - ⏰ ساعات العمل: السبت - الخميس، 9 ص - 5 م

---

**آخر تحديث:** 18/07/2026
