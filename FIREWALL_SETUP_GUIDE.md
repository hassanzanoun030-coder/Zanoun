# Zanoun Network Configuration Guide

## المشكلة
لا يمكن فتح جدار الحماية من VS Code Terminal لأنها بدون صلاحيات المدير الكاملة.

## الحل - اختر واحد من الخيارات التالية:

### ✅ الطريقة الأفضل - تشغيل الملف مباشرة كمسؤول:

1. **افتح File Explorer**
2. اذهب إلى أحد المسارات:
   - `C:\Program Files\Zanoun\resources\`  (التثبيت)
   - أو `e:\8-4-2026\zanoun 1.1.1\` (المشروع)
3. ابحث عن ملف `firewall-setup.bat`
4. **انقر بزر اليمين** عليه → اختر **"Run as Administrator"**
5. وافق على رسالة UAC
6. انتظر حتى ينتهي السكريبت

---

### ✅ الطريقة البديلة - استخدام PowerShell كمسؤول:

1. اضغط `Win + X`
2. اختر **"Windows PowerShell (Admin)"** أو **"Terminal (Admin)"**
3. انسخ والصق أحد الأوامر التالية:

**من Program Files:**
```powershell
C:\Program Files\Zanoun\resources\firewall-setup.bat
```

**أو من المشروع:**
```powershell
e:\8-4-2026\zanoun 1.1.1\firewall-setup.bat
```

---

## ✅ الطريقة اليدوية - إذا لم تنجح الطرق السابقة:

افتح PowerShell كمسؤول وشغّل الأوامر التالية:

```powershell
# حذف القواعس القديمة (اختياري)
netsh advfirewall firewall delete rule name="Zanoun Port 3000" 2>$null
netsh advfirewall firewall delete rule name="Zanoun Port 5173" 2>$null

# إضافة المنفذ 3000
netsh advfirewall firewall add rule name="Zanoun Port 3000" dir=in action=allow protocol=tcp localport=3000 profile=any description="Zanoun Electron App"

# إضافة المنفذ 5173
netsh advfirewall firewall add rule name="Zanoun Port 5173" dir=in action=allow protocol=tcp localport=5173 profile=any description="Zanoun Dev Server"
```

---

## ✅ التحقق من النجاح:

بعد تشغيل أحد الطرق أعلاه، افتح PowerShell وتحقق:

```powershell
netsh advfirewall firewall show rule name="Zanoun*"
```

يجب أن ترى:
- Zanoun Port 3000
- Zanoun Port 5173

---

## الخطوات التالية بعد فتح الجدار:

1. **الحصول على IP الخاص بك:**
   - في PowerShell: `ipconfig`
   - ابحث عن `IPv4 Address` تحت اتصالك

2. **الوصول من جهاز آخر:**
   - `http://YOUR_IP:3000`

3. **اختبار الاتصال:**
   - من جهاز آخر على الشبكة، حاول الوصول للتطبيق
