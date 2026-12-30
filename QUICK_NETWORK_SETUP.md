# 🚀 تفعيل مشاركة Zanoun عبر الشبكة المحلية
# Enable Network Sharing for Zanoun

---

## ⚡ الطريقة السريعة | Quick Start (2 دقيقة)

### 1️⃣ فتح جدار الحماية (Windows Firewall)

**الطريقة الأولى - الأفضل (سهلة):**

انسخ وشغل هذا الأمر في PowerShell **كمسؤول**:

```powershell
# اضغط: Windows + R، اكتب: powershell، اضغط: Ctrl+Shift+Enter
# Press: Windows + R, Type: powershell, Press: Ctrl+Shift+Enter

cd e:\6
.\Enable-Network-Sharing.ps1
```

**الطريقة الثانية - البسيطة:**

1. افتح المجلد: `e:\6\`
2. ابحث عن: `allow-network-access.bat`
3. اضغط عليه **بزر الفأرة الأيمن**
4. اختر: **"Run as Administrator"**

---

### 2️⃣ معرفة IP عنوان جهازك

شغل أحد الأوامر التالية:

```powershell
# الطريقة 1 - أسهل:
cd e:\6
npm run network-info

# الطريقة 2:
ipconfig
# ابحث عن: "IPv4 Address: 192.168.x.x"
```

**مثال: `192.168.1.100`**

---

### 3️⃣ تشغيل التطبيق

```powershell
cd e:\6
npm run start
```

أو في وضع التطوير:
```powershell
npm run dev
```

---

### 4️⃣ الوصول من جهاز آخر

من أي جهاز على نفس الشبكة:

```
افتح المتصفح وزر:
http://192.168.1.100:3000
```

**استبدل `192.168.1.100` بـ IP جهازك الفعلي**

---

## ✅ قائمة التحقق

- [ ] فتح جدار الحماية
- [ ] معرفة IP عنوان جهازك
- [ ] التطبيق يعمل
- [ ] جرب من جهاز آخر: `http://YOUR_IP:3000`

---

## 📖 المزيد من المعلومات

للمزيد من التفاصيل والخيارات المتقدمة:

👉 اقرأ: **[NETWORK_SHARING_GUIDE.md](./NETWORK_SHARING_GUIDE.md)**

---

## 🐛 مشاكل شائعة

| المشكلة | الحل |
|--------|------|
| "لا يمكن الوصول" | ✓ شغل التطبيق أولاً ✓ تشغيل allow-network-access.bat كمسؤول |
| "Connection refused" | ✓ تحقق من IP ✓ تأكد من جدار الحماية |
| "لا أعرف IP جهازي" | ✓ شغل: `npm run network-info` |

---

## 📞 الدعم

**قبل التواصل مع الدعم، تأكد من:**
1. ✅ تشغيل `Enable-Network-Sharing.ps1` كمسؤول
2. ✅ التطبيق يعمل (npm run start)
3. ✅ الأجهزة على نفس الشبكة
4. ✅ لا يوجد جدار حماية إضافي

---

**آخر تحديث: 2026-06-05**
