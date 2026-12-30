# دليل البناء والنشر الشامل لنظام Zanoun متعدد الآلات

## المتطلبات الأساسية

### البرامج المطلوبة:
- **Node.js** v18 أو أحدث
- **npm** v9 أو أحدث
- **Visual C++ Build Tools** (لبناء الملحقات الأصلية)
- **Python** 3.x (اختياري - لبعض الملحقات)

### التثبيت السريع:

```powershell
# تحقق من إصدار Node.js
node --version
npm --version

# أسطب المكتبات المطلوبة
npm install
```

---

## خطوات البناء

### 1. بناء النسخة الكاملة (سيرفر + عميل):

```bash
npm run dist:all
```

هذا الأمر سيقوم بـ:
- ✅ تنظيف مجلد `dist`
- ✅ تحويل الترجمات
- ✅ بناء خادم الواجهة الخلفية
- ✅ بناء الواجهة الأمامية
- ✅ بناء الملفات المشتركة
- ✅ حزم السيرفر → `Zanoun-Server-Setup-VERSION.exe`
- ✅ حزم العميل → `Zanoun-Setup-VERSION.exe` و `Zanoun-VERSION.exe`

**الوقت المتوقع:** 5-10 دقائق

### 2. بناء السيرفر فقط:

```bash
npm run dist:server
```

**الملف الناتج:** `release/Zanoun-Server-Setup-VERSION.exe`

### 3. بناء العميل فقط:

```bash
npm run dist:client
```

**الملفات الناتجة:**
- `release/Zanoun-Setup-VERSION.exe` (مثبت)
- `release/Zanoun-VERSION.exe` (محمول)

### 4. بناء مع معلومات تشخيصية:

```bash
npm run dist:server -- --diagnostic
npm run dist:client -- --diagnostic
```

---

## الملفات الناتجة

بعد البناء الناجح، ستجد الملفات في مجلد `release/`:

```
release/
├── Zanoun-Server-Setup-1.1.1.exe    # مثبت السيرفر
├── Zanoun-Setup-1.1.1.exe           # مثبت العميل
├── Zanoun-1.1.1.exe                 # نسخة محمولة للعميل
└── builder-effective-config.yaml    # إعدادات البناء
```

### أحجام الملفات المتوقعة:
- **السيرفر:** 250-300 MB
- **العميل:** 200-250 MB

---

## نشر النظام

### المرحلة 1: إعداد جهاز السيرفر

#### على جهاز السيرفر (جهاز واحد فقط):

1. **تشغيل المثبت:**
   ```
   مثبت السيرفر → Zanoun-Server-Setup-1.1.1.exe
   ```

2. **معالج التثبيت:**
   - اختر مسار التثبيت (الافتراضي: `C:\Program Files\Zanoun`)
   - انقر "التالي" وأكمل التثبيت
   - السيرفر سيبدأ تلقائياً

3. **التحقق من التشغيل:**
   - اذهب إلى `http://localhost:3001` في المتصفح
   - يجب أن ترى لوحة تحكم السيرفر
   - اعرض عنوان IP الخاص بك وسجله

4. **جدار الناري:**
   ```powershell
   # افتح المنفذ 3001 (قد يكون مفتوح تلقائياً)
   netsh advfirewall firewall add rule name="Zanoun Server" dir=in action=allow protocol=tcp localport=3001
   ```

---

### المرحلة 2: نشر على أجهزة العملاء

#### على كل جهاز عميل:

1. **اختيار نسخة التثبيت:**
   - **خيار 1 - مثبت عادي (موصى به):**
     ```
     Zanoun-Setup-1.1.1.exe
     ```
   - **خيار 2 - نسخة محمولة (بدون تثبيت):**
     ```
     Zanoun-1.1.1.exe
     ```

2. **تشغيل التطبيق:**
   - إذا اخترت المثبت: اتبع معالج التثبيت
   - إذا اخترت المحمول: شغّل الملف مباشرة
   - التطبيق سيبحث تلقائياً عن السيرفر

3. **انتظار الاتصال:**
   ```
   "جاري البحث عن السيرفر..." ← "متصل" ✓
   ```

4. **إذا حدث خطأ:**
   - تحقق من أن جهاز السيرفر يعمل
   - تأكد من أن الأجهزة على نفس الشبكة
   - ابدأ من جديد

---

## تثبيت النسخة الأولى (تلقائياً)

### نشر النسخة الأولى على الشبكة:

```powershell
# على جهاز السيرفر
$serverIP = "192.168.1.100"  # غيّر هذا إلى عنوان IP السيرفر الفعلي
$installerPath = "\\server\shared\Zanoun-Setup-1.1.1.exe"

# على كل جهاز عميل
$installerPath | & | Wait-Process
```

### أو استخدام Active Directory Group Policy (للمؤسسات):

1. ضع الملف على مشاركة الشبكة
2. أنشئ Group Policy لتوزيع المثبت
3. سيثبت تلقائياً على جميع الأجهزة

---

## التحديثات التلقائية

### تحديث السيرفر:

```bash
# 1. بناء النسخة الجديدة
npm run dist:server

# 2. ضع الملف الجديد في مجلد التحديثات على السيرفر
# مسار التحديثات: C:\Program Files\Zanoun\updates\

# 3. العملاء سيكتشفون التحديث الجديد تلقائياً
```

### تحديث العملاء:

```bash
# 1. بناء النسخة الجديدة
npm run dist:client

# 2. ضع الملف الجديد على السيرفر
# المسار: http://SERVER_IP:3001/api/updates/latest

# 3. عند بدء العميل، سيفحص التحديثات ويثبتها تلقائياً
```

---

## استكشاف الأخطاء

### مشكلة: العميل لا يجد السيرفر

**الحل:**
```powershell
# 1. تحقق من أن السيرفر يعمل
http://192.168.1.100:3001

# 2. تحقق من الاتصال بالشبكة
ping 192.168.1.100

# 3. تحقق من جدار الناري
netsh advfirewall firewall show rule name="Zanoun Server"

# 4. تحقق من السجلات
type "C:\Program Files\Zanoun\main-errors.log"
```

### مشكلة: الخدمة لا تبدأ تلقائياً

```powershell
# تحقق من حالة الخدمة
sc query ZanounServer

# ابدأ الخدمة يدوياً
net start ZanounServer

# أعد بدء تشغيل الخدمة
net stop ZanounServer
net start ZanounServer
```

### مشكلة: قاعدة البيانات غير متصلة

```powershell
# فحص ملفات السجل
Get-Content "C:\Program Files\Zanoun\renderer-errors.log" -Tail 50

# أعد بدء الخدمة
Restart-Service ZanounServer -Force
```

---

## الأوامر المفيدة

### بناء:
```bash
npm run build              # بناء الواجهة الأمامية فقط
npm run build:server       # بناء الخادم فقط
npm run build:frontend     # بناء كامل (خادم + واجهة)
npm run dist:all           # بناء وحزم الكل
```

### التطوير:
```bash
npm run electron:dev:server   # تشغيل السيرفر (تطوير)
npm run electron:dev:client   # تشغيل العميل (تطوير)
npm run dev                    # تشغيل سيرفر الويب
```

### صيانة:
```bash
npm run lint               # فحص الأخطاء
npm run clean:dist         # تنظيف dist
npm run i18n:convert       # تحويل الترجمات
npm run network-info       # معلومات الشبكة
```

---

## إعادة التعيين والإلغاء

### إزالة التطبيق من جهاز السيرفر:

```powershell
# إيقاف الخدمة
net stop ZanounServer

# حذف الخدمة
sc delete ZanounServer

# احذف المجلد
Remove-Item "C:\Program Files\Zanoun" -Recurse -Force
```

### إزالة التطبيق من جهاز العميل:

```powershell
# عبر لوحة التحكم أو PowerShell:
Get-WmiObject Win32_Product -Filter "Name like '%Zanoun%'" | Remove-WmiObject
```

---

## الأداء والتحسينات

### تحسينات السيرفر:
- ✅ معالجة متعددة الخيوط
- ✅ تخزين مؤقت للبيانات (30 ثانية)
- ✅ ضغط الاستجابات

### تحسينات العميل:
- ✅ بحث متوازي عن السيرفر
- ✅ تخزين مؤقت لعنوان IP (30 ثانية)
- ✅ معاودة الاتصال التلقائية

---

## المراقبة

### مراقبة الحالة:

```bash
# على السيرفر:
curl http://localhost:3001/api/server-info

# على العميل:
curl http://SERVER_IP:3001/api/health
```

### عرض السجلات:

```bash
# السجلات الرئيسية:
tail -f C:\Program Files\Zanoun\main-errors.log

# سجلات الواجهة الأمامية:
tail -f C:\Program Files\Zanoun\renderer-errors.log
```

---

## الدعم

للمساعدة والإبلاغ عن المشاكل:
- 📧 البريد الإلكتروني: support@zanoun.systems
- 🌐 الموقع: www.zanoun.systems
- 📞 الدعم الهاتفي: المتاح خلال ساعات العمل

---

## الملاحظات المهمة

⚠️ **تنبيهات:**
1. استخدم حساب مسؤول عند تثبيت السيرفر
2. تأكد من توفر مساحة تخزين كافية (1 GB على الأقل)
3. لا تحذف مجلد `dist` أثناء التطوير
4. احفظ نسخة احتياطية من قاعدة البيانات بانتظام
5. حدّث التطبيق بانتظام للحصول على أحدث الميزات والإصلاحات

✅ **أفضل الممارسات:**
1. اختبر على أجهزة تطوير قبل النشر
2. استخدم نسخة محمول للعملاء المتنقلين
3. راقب السجلات بانتظام
4. احتفظ بنسخة احتياطية من الإعدادات
5. وثّق أي تخصيصات تقوم بها

---

**آخر تحديث:** 18/07/2026
