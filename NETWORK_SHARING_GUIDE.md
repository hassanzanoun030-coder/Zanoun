# دليل مشاركة التطبيق عبر الشبكة المحلية
## Network Sharing Guide

---

## 🚀 البدء السريع | Quick Start

### الخطوة 1: فتح جدار الحماية (Windows Firewall)
**Step 1: Open Windows Firewall**

1. اذهب إلى مجلد التطبيق: `e:\6\`
2. ابحث عن ملف `allow-network-access.bat`
3. **اضغط عليه بزر الفأرة الأيمن** → اختر **"Run as Administrator"** (تشغيل كمسؤول)

```
الملف سيقوم بـ:
✓ فتح المنفذ 3000 لتطبيق Electron
✓ فتح المنفذ 5173 لخادم التطوير
✓ السماح لـ Node.js بالوصول
```

---

## 🌐 الوصول من الشبكة المحلية
## Accessing from Local Network

### الخطوة 2: معرفة IP عنوان جهازك
**Step 2: Get Your Computer's IP Address**

**الطريقة الأولى - استخدام الأمر:**
```powershell
# افتح PowerShell وشغل هذا الأمر:
npm run network-info
```

**الطريقة الثانية - استخدام ipconfig:**
```powershell
ipconfig
```
ابحث عن سطر يقول: **"IPv4 Address: 192.168.x.x"** (أو 10.0.x.x أو 172.x.x.x)

---

### الخطوة 3: تشغيل التطبيق
**Step 3: Start the Application**

**في وضع التطوير:**
```powershell
npm run dev
```

**أو بدء الخادم مباشرة:**
```powershell
npm run start
```

---

### الخطوة 4: الوصول من أجهزة أخرى
**Step 4: Access from Other Devices**

من أي جهاز كمبيوتر أو هاتف على نفس الشبكة المحلية:

```
افتح المتصفح وزر:
http://YOUR_IP:3000
```

**مثال:**
```
إذا كان IP جهازك: 192.168.1.100
ستزور: http://192.168.1.100:3000
```

---

## 🔧 التكوينات المتقدمة
## Advanced Configuration

### تغيير المنفذ (Port)
إذا كان المنفذ 3000 محتلاً، يمكنك تغييره:

```powershell
# تشغيل على المنفذ 8080 مثلاً
set PORT=8080
npm run start
```

### الوصول الآمن (HTTPS - اختياري)
إذا أردت اتصالاً آمناً:

```powershell
# قم بإعداد شهادة SSL
# ثم شغل:
npm run start:secure
```

---

## ⚠️ متطلبات مهمة | Important Requirements

### الشبكة:
- ✅ جميع الأجهزة يجب أن تكون على **نفس الشبكة المحلية**
- ✅ لا توجد جدران فاصلة بين الأجهزة
- ✅ الاتصال بـ WiFi أو LAN كبل

### جدار الحماية (Windows):
- ✅ يجب تشغيل `allow-network-access.bat` **كمسؤول**
- ✅ المنفذ 3000 يجب أن يكون **مفتوحاً**

### جهازك (السيرفر):
- ✅ التطبيق يجب أن يكون **قيد التشغيل**
- ✅ اتصال الإنترنت **نشط**

---

## 🧪 اختبار الاتصال
## Testing Connection

### من جهاز العميل (Client Device):

```powershell
# اختبر الاتصال:
ping YOUR_IP

# مثال:
ping 192.168.1.100
```

**النتيجة المتوقعة:**
```
Pinging 192.168.1.100 with 32 bytes of data:
Reply from 192.168.1.100: bytes=32 time=2ms TTL=64
```

### اختبار المتصفح:

```
1. افتح المتصفح على الجهاز الآخر
2. أدخل: http://YOUR_IP:3000
3. اضغط Enter
4. يجب أن تظهر صفحة Zanoun
```

---

## 🐛 استكشاف الأخطاء
## Troubleshooting

### المشكلة: "لا يمكن الوصول إلى الموقع"
**Solution:**

```powershell
# 1. تحقق من تشغيل الخادم
netstat -ano | findstr :3000

# 2. إعادة تشغيل جدار الحماية
# اشغل allow-network-access.bat مجدداً كمسؤول

# 3. جرب الوصول المحلي أولاً:
http://localhost:3000
```

### المشكلة: "استنزاف الموارد" أو "اتصالات بطيئة"
**Solution:**

```powershell
# تجنب استخدام أجهزة ضعيفة
# تأكد من سرعة الشبكة: WiFi 5G أفضل من 2.4G
# أغلق البرامج الأخرى على الخادم
```

### المشكلة: "خطأ CORS"
**Solution:**

التطبيق مُكَيَّف لدعم CORS بالفعل.
لكن إذا استمرت المشكلة:

```typescript
// في server.ts - الإعداد الحالي:
app.use(cors());
app.use(cors({
  origin: "*",
  methods: ["GET", "POST"]
}));
```

---

## 📋 قائمة التحقق | Checklist

- [ ] فتح جدار الحماية (allow-network-access.bat)
- [ ] معرفة IP عنوان جهازك (npm run network-info)
- [ ] التطبيق يعمل (npm run dev أو npm run start)
- [ ] الأجهزة على نفس الشبكة
- [ ] اختبار ping من جهاز آخر
- [ ] فتح http://YOUR_IP:3000 في المتصفح

---

## 📞 معلومات إضافية
## Additional Info

### تحديد IP تلقائياً:

```bash
# في مجلد المشروع:
node network-config.js
```

**سيظهر:**
```
📍 Network Interface Information:
   Interface: Ethernet
   Local IP: 192.168.1.100

🌐 Access URLs:
   Local Access:     http://localhost:3000
   Network Access:   http://192.168.1.100:3000
```

### Firewall Rules:

```powershell
# عرض القوانين المضافة:
netsh advfirewall firewall show rule name="Zanoun*"

# حذف القوانين إذا لزم الأمر:
netsh advfirewall firewall delete rule name="Zanoun App (Port 3000)"
netsh advfirewall firewall delete rule name="Zanoun Dev Server (Port 5173)"
```

---

## ✅ النتيجة المتوقعة | Expected Result

✓ جميع الأجهزة على الشبكة يمكنها الوصول للتطبيق  
✓ مشاركة البيانات بين الأجهزة  
✓ عرض التقارير المركزية  
✓ إدارة متعددة الأجهزة  

---

**آخر تحديث: 2026-06-05**  
**Zanoun v1.1.1 - Network Sharing**
