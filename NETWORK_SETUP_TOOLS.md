# 📡 Zanoun - مشاركة عبر الشبكة المحلية
# Network Sharing Setup & Tools

---

## 🎯 ملخص سريع | Quick Summary

تم تفعيل جميع الخيارات لمشاركة تطبيق Zanoun عبر الشبكة المحلية.

✅ السيرفر يستمع على جميع الواجهات: `0.0.0.0:3000`  
✅ CORS مفعل للطلبات من أي مصدر  
✅ أدوات تشخيص وإعداد شاملة جاهزة  

---

## 🛠️ الأدوات المتاحة | Available Tools

### 1. **Enable-Network-Sharing.ps1** (الأفضل)
تفعيل تلقائي لجدار الحماية والشبكة

```powershell
# تشغيل:
.\Enable-Network-Sharing.ps1

# مع خيارات:
.\Enable-Network-Sharing.ps1 -Silent        # بدون أسئلة
.\Enable-Network-Sharing.ps1 -SkipFirewall  # بدون جدار الحماية
```

**ماذا يفعل:**
- ✅ فتح المنفذ 3000 و 5173 في جدار الحماية
- ✅ السماح لـ Node.js بالوصول
- ✅ عرض IP عنوان الجهاز
- ✅ اختبار الاتصال

---

### 2. **Network-Diagnostics.ps1**
تشخيص مشاكل الشبكة والاتصال

```powershell
# تشغيل:
.\Network-Diagnostics.ps1

# مع تفاصيل أكثر:
.\Network-Diagnostics.ps1 -Detailed
```

**الفحوصات:**
- 🔍 حالة الشبكة المحلية
- 🔍 المنافذ المستخدمة
- 🔍 قواعس جدار الحماية
- 🔍 DNS والـ Hostname
- 🔍 العمليات الجارية
- 🔍 اختبار الاتصال

---

### 3. **allow-network-access.bat** (الطريقة اليدوية)
ملف Batch لفتح جدار الحماية

```bash
# تشغيل كمسؤول:
allow-network-access.bat
```

---

### 4. **npm run network-info**
عرض معلومات الشبكة من npm

```powershell
npm run network-info
```

**الناتج:**
```
📍 Network Interface Information:
   Interface: Ethernet
   Local IP: 192.168.1.100

🌐 Access URLs:
   Local Access:     http://localhost:3000
   Network Access:   http://192.168.1.100:3000
```

---

## 📋 خطوات الإعداد الكامل

### المرة الأولى فقط:

```powershell
# 1. فتح PowerShell كمسؤول
# (Windows Key + R → powershell → Ctrl+Shift+Enter)

# 2. الذهاب للمجلد:
cd e:\6

# 3. تفعيل جدار الحماية:
.\Enable-Network-Sharing.ps1

# 4. تشغيل التطبيق:
npm run start
```

### المرات القادمة:

```powershell
# فقط شغل التطبيق:
cd e:\6
npm run start
```

---

## 🌐 الوصول من الشبكة

### من جهاز آخر:

1. **احصل على IP:**
   ```powershell
   npm run network-info
   ```
   مثال: `192.168.1.100`

2. **افتح المتصفح:**
   ```
   http://192.168.1.100:3000
   ```

---

## 🧪 اختبار الاتصال

### من الجهاز الخادم:

```powershell
# اختبر الاتصال المحلي:
test-connection localhost -port 3000 -verbose

# أو:
telnet localhost 3000
```

### من جهاز آخر:

```powershell
# بدل IP بعنوان جهازك:
test-connection 192.168.1.100 -port 3000 -verbose

# أو:
ping 192.168.1.100
```

---

## ⚙️ التكوينات المتقدمة

### تغيير المنفذ:

```powershell
# تشغيل على منفذ مختلف:
set PORT=8080
npm run start

# أو:
npm run start -- --port 8080
```

### وضع الإنتاج:

```powershell
# تشغيل مع بناء الإنتاج:
npm run dist
```

### وضع التطوير:

```powershell
# تشغيل مع تحديث فوري (HMR):
npm run dev
```

---

## 📊 أوضاع التشغيل

| الأمر | الغرض | المنفذ |
|------|-------|--------|
| `npm run dev` | تطوير بـ HMR | 3000 |
| `npm run start` | إنتاج محلي | 3000 |
| `npm run dist` | بناء وحزم | - |
| `npm run network-info` | عرض IP | - |

---

## 🔐 الأمان | Security

**التطبيق الحالي:**
- ✅ مفتوح على جميع الواجهات
- ✅ CORS مفعل
- ⚠️ لا توجد مصادقة على المستوى الشبكي

**للبيئات الحساسة:**
- قيّد الوصول بـ جدار حماية إضافي
- استخدم VPN أو شبكة خاصة
- أضف مصادقة على التطبيق

---

## 🐛 حل المشاكل

### المشكلة: "Port already in use"

```powershell
# ابحث عن العملية:
netstat -ano | findstr :3000

# اقتل العملية (استبدل PID):
taskkill /PID 12345 /F

# أو استخدم منفذ مختلف:
set PORT=3001
npm run start
```

### المشكلة: "Cannot find module"

```powershell
# أعد تثبيت المتوافقات:
npm install

# ثم شغل مجدداً:
npm run start
```

### المشكلة: "Firewall blocks access"

```powershell
# شغل التشخيص:
.\Network-Diagnostics.ps1

# أعد تفعيل جدار الحماية:
.\Enable-Network-Sharing.ps1 -Force
```

---

## 📚 التوثيق الإضافية

- 📖 [NETWORK_SHARING_GUIDE.md](./NETWORK_SHARING_GUIDE.md) - دليل مفصل
- 📖 [QUICK_NETWORK_SETUP.md](./QUICK_NETWORK_SETUP.md) - البدء السريع

---

## 🎓 أمثلة عملية

### مثال 1: شبكة محلية صغيرة

```
جهاز 1 (الخادم):
  • IP: 192.168.1.100
  • npm run start

جهاز 2 (العميل):
  • متصفح: http://192.168.1.100:3000
  • ✅ يعمل!

جهاز 3 (عميل آخر):
  • متصفح: http://192.168.1.100:3000
  • ✅ يعمل!
```

### مثال 2: شبكة مؤسسية

```
متطلبات:
  • جميع الأجهزة على نفس subnet
  • جدار الحماية مفتوح
  • لا توجد VPN / Proxy تحظره

التكوين:
  • port: 3000 (افتراضي)
  • host: 0.0.0.0 (جميع الواجهات)
  • CORS: * (جميع المصادر)
```

---

## 📞 الدعم الفني

**قبل التواصل، تحقق من:**

1. ✅ تشغيل `Enable-Network-Sharing.ps1` كمسؤول
2. ✅ التطبيق يعمل (`npm run start`)
3. ✅ نتيجة `npm run network-info`
4. ✅ نتيجة `Network-Diagnostics.ps1`
5. ✅ اختبار من جهاز آخر

**معلومات يجب تجهيزها:**
- نتيجة التشخيص الكاملة
- رسالة الخطأ بالضبط
- خطوات إعادة الإنتاج
- إعدادات الشبكة

---

**آخر تحديث: 2026-06-05**  
**Zanoun v1.1.1 - Network Sharing Tools**
