# 📑 فهرس كامل - نظام Zanoun متعدد الآلات

## 📖 الملفات التوثيقية

### 🚀 البدء السريع
| الملف | الوصف |
|------|-------|
| [QUICK_START_SUMMARY.md](QUICK_START_SUMMARY.md) | ملخص سريع للنظام الجديد |
| [BUILD_AND_DEPLOYMENT_GUIDE.md](BUILD_AND_DEPLOYMENT_GUIDE.md) | دليل البناء والنشر الشامل |
| [MULTI_MACHINE_SETUP.md](MULTI_MACHINE_SETUP.md) | دليل إعداد النظام متعدد الآلات |

### 📚 الدعم والصيانة
| الملف | الوصف |
|------|-------|
| [TROUBLESHOOTING_GUIDE.md](TROUBLESHOOTING_GUIDE.md) | دليل استكشاف الأخطاء والصيانة |
| [API_DOCUMENTATION.md](API_DOCUMENTATION.md) | توثيق API الكامل |

---

## 📁 الملفات التقنية الجديدة

### نقاط الدخول
| الملف | الغرض |
|------|-------|
| `main-server.cjs` | نقطة دخول تطبيق السيرفر |
| `main-client.cjs` | نقطة دخول تطبيق العميل |

### الوحدات المشتركة (`src/shared/`)
| الملف | الوصف |
|------|-------|
| `serverDiscovery.ts` | اكتشاف السيرفر التلقائي على الشبكة |
| `autoUpdate.ts` | نظام التحديثات التلقائية |

### وحدات السيرفر (`src/server/`)
| الملف | الوصف |
|------|-------|
| `windowsServiceManager.ts` | إدارة خدمة Windows |
| `serverAPI.ts` | نقاط نهاية API للسيرفر |
| `ServerDashboard.tsx` | واجهة إدارة السيرفر |

### وحدات العميل (`src/client/`)
| الملف | الوصف |
|------|-------|
| `ClientConnectionManager.tsx` | إدارة الاتصال بالسيرفر |

### إعدادات البناء
| الملف | الوصف |
|------|-------|
| `electron-builder-server.json` | إعدادات بناء السيرفر |
| `electron-builder-client.json` | إعدادات بناء العميل |
| `scripts/build.js` | سكريبت البناء المتقدم |

---

## 🎯 حالات الاستخدام

### حالة 1: البناء الأول
```
1. اقرأ: QUICK_START_SUMMARY.md
2. ابني: npm run dist:all
3. نشّر: اتبع BUILD_AND_DEPLOYMENT_GUIDE.md
```

### حالة 2: تشخيص مشكلة
```
1. اقرأ: TROUBLESHOOTING_GUIDE.md
2. ابحث عن المشكلة في الجدول السريع
3. اتبع الخطوات المقترحة
```

### حالة 3: فهم API
```
1. اقرأ: API_DOCUMENTATION.md
2. انسخ الأمثلة المناسبة
3. اختبرها باستخدام cURL أو Postman
```

### حالة 4: إضافة ميزة جديدة
```
1. اقرأ: MULTI_MACHINE_SETUP.md (الفهم المعماري)
2. عدّل الملف المناسب من الملفات التقنية
3. اختبر باستخدام: npm run electron:dev:server/client
4. ابني من جديد: npm run dist:all
```

---

## 🔄 سير العمل

### للمطورين
```
Development Cycle:
├── عدّل الكود
├── شغّل: npm run electron:dev:server/client
├── اختبر التغييرات
├── كرّر حتى تنتهي
└── ابني: npm run dist:all
```

### للنشر
```
Deployment Cycle:
├── أنهِ التطوير والاختبار
├── ابني: npm run dist:all
├── اختبر الملفات الناتجة
├── ثبّت على جهاز اختبار
├── تحقق من الإعدادات
└── انشر على الإنتاج
```

### للصيانة
```
Maintenance Cycle:
├── راقب السجلات
├── فحص الأداء
├── تطبيق التحديثات
├── عمل نسخ احتياطية
└── اختبر الاسترجاع
```

---

## 📊 معلومات التطبيق

### السيرفر
- **الملف الناتج:** `Zanoun-Server-Setup-VERSION.exe`
- **الحجم:** 250-300 MB
- **الأماكن:** `C:\Program Files\Zanoun`
- **الخدمة:** `ZanounServer`
- **المنفذ:** 3001

### العميل
- **الملفات الناتجة:** 
  - `Zanoun-Setup-VERSION.exe` (مثبت)
  - `Zanoun-VERSION.exe` (محمول)
- **الحجم:** 200-250 MB
- **الموقع:** `C:\Program Files\Zanoun` (بعد التثبيت)

---

## 🛠️ الأوامر الشائعة

### البناء
```bash
npm run dist:all        # الكل
npm run dist:server     # السيرفر فقط
npm run dist:client     # العميل فقط
```

### التطوير
```bash
npm run electron:dev:server   # السيرفر
npm run electron:dev:client   # العميل
```

### الصيانة
```bash
npm run clean:dist      # تنظيف
npm run build:shared    # بناء المشترك
npm run lint            # فحص الأخطاء
```

---

## 📞 دليل الدعم السريع

### المشاكل الشائعة
| المشكلة | الحل السريع |
|--------|-----------|
| عدم اكتشاف السيرفر | اقرأ: TROUBLESHOOTING_GUIDE.md § 1 |
| قاعدة بيانات معطوبة | اقرأ: TROUBLESHOOTING_GUIDE.md § 2 |
| خطأ API | اقرأ: API_DOCUMENTATION.md |
| مشاكل الخدمة | اقرأ: TROUBLESHOOTING_GUIDE.md § 4 |

### الاتصال بالدعم
- 📧 support@zanoun.systems
- 🌐 www.zanoun.systems
- ⏰ السبت - الخميس، 9 ص - 5 م

---

## 📈 خارطة الطريق

### تم ✅
- ✅ الهيكل المعماري الأساسي
- ✅ نقاط الدخول المنفصلة
- ✅ اكتشاف السيرفر التلقائي
- ✅ التحديثات التلقائية
- ✅ خدمة Windows
- ✅ API الأساسية
- ✅ الوثائق الشاملة

### قادم 📋
- [ ] تحسين واجهة إدارة السيرفر
- [ ] نظام المستخدمين والأدوار
- [ ] لوحة تحكم متقدمة
- [ ] تقارير وإحصائيات
- [ ] تطبيق جوال
- [ ] دعم PostgreSQL
- [ ] التوافق مع Linux

---

## 📚 الموارد الإضافية

### توثيق خارجية
- [Electron Documentation](https://www.electronjs.org/docs)
- [React Documentation](https://react.dev)
- [TypeScript Handbook](https://www.typescriptlang.org/docs)
- [Express.js Guide](https://expressjs.com)

### أدوات مفيدة
- **Postman** - اختبار API
- **Visual Studio Code** - التطوير
- **Process Explorer** - مراقبة الأداء
- **Event Viewer** - سجلات Windows

---

## ⚙️ الإعدادات الافتراضية

```json
{
  "server": {
    "port": 3001,
    "hostname": "0.0.0.0",
    "environment": "production"
  },
  "database": {
    "type": "sqlite",
    "path": "C:\\Program Files\\Zanoun\\data"
  },
  "client": {
    "updateCheckInterval": 3600000,
    "serverDiscoveryTimeout": 5000,
    "cacheTimeout": 30000
  },
  "updates": {
    "channel": "stable",
    "autoInstall": true
  }
}
```

---

## 🔐 الأمان

### نقاط مهمة
1. ✅ استخدم HTTPS في الإنتاج
2. ✅ أضف المصادقة
3. ✅ حدّد الأذونات
4. ✅ فعّل جدار الناري
5. ✅ انسخ البيانات احتياطياً

---

## 📝 ملاحظات المطورين

### عند إضافة ميزة جديدة:
1. أضفها على السيرفر أولاً (`src/server/`)
2. ثم أضفها على العميل (`src/client/`)
3. اختبرها في وضع التطوير
4. احدّث الوثائق ذات الصلة
5. احدّث الإصدار في `package.json`

### عند إصلاح خطأ:
1. اعرض السجلات أولاً
2. عيّن المشكلة
3. أنشئ اختبار يعيد الخطأ
4. أصلح الخطأ
5. تحقق من الاختبار
6. احدّث السجل

---

## 🎓 أمثلة سريعة

### مثال 1: بناء وتثبيت
```bash
# بناء الكل
npm run dist:all

# انتقل إلى مجلد الإصدار
cd release

# ثبّت السيرفر على جهاز
.\Zanoun-Server-Setup-1.1.1.exe

# ثبّت العميل على جهاز آخر
.\Zanoun-Setup-1.1.1.exe
```

### مثال 2: استكشاف خطأ
```bash
# تحقق من صحة السيرفر
curl http://localhost:3001/api/health

# احصل على معلومات النظام
curl http://localhost:3001/api/system/stats

# اعرض السجلات
curl http://localhost:3001/api/logs
```

### مثال 3: تطوير ميزة جديدة
```bash
# شغّل السيرفر في وضع التطوير
npm run electron:dev:server

# في نافذة أخرى، شغّل العميل
npm run electron:dev:client

# الآن يمكنك تعديل الكود والتحقق من التغييرات فوراً
```

---

## 📞 الأسئلة الشائعة

**س: كم عدد الأجهزة التي يمكن استخدام العميل فيها؟**
ج: بدون حد! يمكنك تثبيت العميل على أي عدد من الأجهزة.

**س: هل يحتاج العميل إلى Node.js؟**
ج: لا، الملف المجمع يحتوي على كل ما يحتاجه.

**س: كم مرة يجب تثبيت السيرفر؟**
ج: مرة واحدة فقط على جهاز واحد.

**س: هل الاكتشاف التلقائي يعمل عبر الإنترنت؟**
ج: لا، يعمل فقط على الشبكة المحلية. للإنترنت، تحتاج عنوان IP ثابت.

**س: كيف أعطّل التحديثات التلقائية؟**
ج: اذهب إلى الإعدادات وأوقف "التحديثات التلقائية"

---

## 🚀 البدء الآن

1. اقرأ: [QUICK_START_SUMMARY.md](QUICK_START_SUMMARY.md)
2. ابني: `npm run dist:all`
3. اتبع: [BUILD_AND_DEPLOYMENT_GUIDE.md](BUILD_AND_DEPLOYMENT_GUIDE.md)
4. استكشف: [TROUBLESHOOTING_GUIDE.md](TROUBLESHOOTING_GUIDE.md) (إذا لزم)

---

**آخر تحديث:** 18/07/2026
**الإصدار:** 1.1.1
**الحالة:** ✅ جاهز للإنتاج
